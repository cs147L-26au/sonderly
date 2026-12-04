import { randomUUID } from "expo-crypto";

import { supabase } from "../lib/supabase";

// Replies to a story, voice or written. Posting one notifies the story's
// author automatically (a database trigger), except on your own story.
//
// A comment can answer another comment on the same story (`replyToId`): it's
// still a comment in the story's one thread, shown with a quote of the one
// it answers, and that comment's author is notified too (the database
// checks it's on the same story; see ..._quote_in_story_thread.sql).
//
// Notes written on the reply screen are NOT stored: they stay on the phone,
// only the person replying sees them, and they're gone when they leave.

export type CommentKind = "voice" | "text";

/** A row in the `comments` table. */
export type Comment = {
  id: string;
  story_id: string;
  author_id: string;
  kind: CommentKind;
  audio_path: string | null;
  duration_seconds: number | null;
  body: string | null;
  /** For a reply, the comment whose conversation it's in. Null for a comment on the story itself. */
  parent_id: string | null;
  /** For a reply, the message in its conversation it answers (quoted above it), if any. */
  reply_to_id: string | null;
  created_at: string;
};

/** Longest written reply the database accepts. */
export const MAX_COMMENT_LENGTH = 1000;

/** Who's replying, to which story, and (optionally) which comment they're answering. */
type NewCommentTarget = {
  storyId: string;
  authorId: string;
  /**
   * Older per-comment conversations only (no longer created by the app):
   * the comment whose conversation this goes in.
   */
  parentId?: string;
  /** A comment on the same story this answers, shown as a quote above it. */
  replyToId?: string;
};

export type NewComment =
  | (NewCommentTarget & { kind: "text"; body: string })
  | (NewCommentTarget & {
      kind: "voice";
      /** Local file of the recording (from expo-audio). */
      audioUri: string;
      durationSeconds?: number;
    });

const AUDIO_BUCKET = "comment-audio";

/**
 * Posts a reply. A voice reply uploads its recording first; if saving the
 * reply then fails, the recording is removed again.
 */
export async function postComment(input: NewComment): Promise<Comment> {
  if (input.kind === "text") {
    const body = input.body.trim();
    if (!body) throw new Error("Write something before sending.");
    if (body.length > MAX_COMMENT_LENGTH) {
      throw new Error(`Replies can be at most ${MAX_COMMENT_LENGTH} characters.`);
    }
    const { data, error } = await supabase
      .from("comments")
      .insert({ story_id: input.storyId, author_id: input.authorId, parent_id: input.parentId ?? null,
        reply_to_id: input.replyToId ?? null,
        kind: "text",
        body,
      })
      .select()
      .single();
    if (error) throw new Error(`Couldn't send your reply: ${error.message}`);
    return data as Comment;
  }

  const audioPath = `${input.authorId}/${randomUUID()}.m4a`;
  const file = await fetch(input.audioUri).then((res) => res.arrayBuffer());
  const upload = await supabase.storage.from(AUDIO_BUCKET).upload(audioPath, file, { contentType: "audio/mp4" });
  if (upload.error) throw new Error(`Couldn't upload your recording: ${upload.error.message}`);

  const { data, error } = await supabase
    .from("comments")
    .insert({
      story_id: input.storyId,
      author_id: input.authorId,
      parent_id: input.parentId ?? null,
      reply_to_id: input.replyToId ?? null,
      kind: "voice",
      audio_path: audioPath,
      duration_seconds: input.durationSeconds != null ? Math.round(input.durationSeconds) : null,
    })
    .select()
    .single();
  if (error) {
    await supabase.storage.from(AUDIO_BUCKET).remove([audioPath]).catch(() => {});
    throw new Error(`Couldn't send your reply: ${error.message}`);
  }
  return data as Comment;
}


/**
 * Saves your fixed transcript for one of your voice comments or voice
 * replies. The database marks it edited, so it's never transcribed over.
 */
export async function updateCommentTranscript(commentId: string, transcript: string): Promise<string> {
  const text = transcript.trim();
  if (!text) throw new Error("A transcript can't be empty.");
  const { data, error } = await supabase
    .from("comments")
    .update({ transcript: text })
    .eq("id", commentId)
    .select("transcript")
    .maybeSingle();
  if (error) throw new Error(`Couldn't save the transcript: ${error.message}`);
  // Nothing updated: not yours, not a voice message, or gone.
  if (!data) throw new Error("You can only fix the transcripts of your own voice messages.");
  return data.transcript as string;
}

/**
 * Onboarding Part 3: asks @sonderly to leave a friendly first comment on
 * your newest story ("Wow, that's interesting! Can you tell me more?"), so
 * you can see how replies work. Only happens once per person, and does
 * nothing until the @sonderly account exists
 * (supabase/migrations/20261201130000_welcome_reply.sql).
 */
export async function requestWelcomeReply(): Promise<string | null> {
  const { data, error } = await supabase.rpc("welcome_reply");
  if (error) throw new Error(`Couldn't get your first reply: ${error.message}`);
  // The comment's id, or null if @sonderly isn't set up (or you have no story).
  return (data as string | null) ?? null;
}

/**
 * Deletes one of your own comments for good, with its notification. For a
 * voice comment, its recording is removed from storage too. Messages that
 * quoted it stay, without the quote. (Replies made under it in the older
 * one-conversation-per-comment style are removed with it.)
 */
export async function deleteComment(commentId: string): Promise<void> {
  // Find the recording first: once the row is gone, so is its path.
  const { data: row, error: findError } = await supabase
    .from("comments")
    .select("audio_path")
    .eq("id", commentId)
    .maybeSingle();
  if (findError) throw new Error(`Couldn't delete this comment: ${findError.message}`);

  const { error } = await supabase.from("comments").delete().eq("id", commentId);
  if (error) throw new Error(`Couldn't delete this comment: ${error.message}`);

  // The comment is already gone for everyone; a leftover file is only a warning.
  const audioPath = (row as { audio_path: string | null } | null)?.audio_path;
  if (audioPath) {
    const { error: fileError } = await supabase.storage.from(AUDIO_BUCKET).remove([audioPath]);
    if (fileError) console.warn(`Comment ${commentId} deleted, but its recording wasn't:`, fileError.message);
  }
}
