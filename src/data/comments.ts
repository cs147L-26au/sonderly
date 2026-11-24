import { randomUUID } from "expo-crypto";

import { supabase } from "../lib/supabase";

// Replies to a story, voice or written. Posting one notifies the story's
// author automatically (a database trigger), except on your own story.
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
  created_at: string;
};

/** Longest written reply the database accepts. */
export const MAX_COMMENT_LENGTH = 1000;

export type NewComment =
  | { storyId: string; authorId: string; kind: "text"; body: string }
  | {
      storyId: string;
      authorId: string;
      kind: "voice";
      /** Local file of the recording (from expo-audio). */
      audioUri: string;
      durationSeconds?: number;
    };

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
      .insert({ story_id: input.storyId, author_id: input.authorId, kind: "text", body })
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
