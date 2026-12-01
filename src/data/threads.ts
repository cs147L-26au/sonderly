import { supabase } from "../lib/supabase";
import type { CommentKind } from "./comments";
import type { TranscriptStatus } from "./stories";
import { voiceLinks } from "./notifications";

// A story's comments as one thread, oldest first. Posting a comment (or a
// reply quoting one) is postComment in ./comments.ts.

/** One comment in a story's thread. */
export type ThreadMessage = {
  id: string;
  authorId: string;
  authorUsername: string;
  kind: CommentKind;
  body: string | null;
  /** Voice only: a temporary link to the recording, or null if it's missing. */
  audioUrl: string | null;
  durationSeconds: number | null;
  /** Voice only: what was said, once transcribed (see transcriptStatus). */
  transcript: string | null;
  /** Voice only: "pending" until transcribed. Null for written messages. */
  transcriptStatus: TranscriptStatus | null;
  /** The comment on the same story it answers (shown as a quote), if any. */
  replyToId: string | null;
  createdAt: string;
};

type MessageRow = {
  id: string;
  author_id: string;
  kind: CommentKind;
  body: string | null;
  audio_path: string | null;
  duration_seconds: number | null;
  transcript: string | null;
  transcript_status: TranscriptStatus | null;
  reply_to_id: string | null;
  created_at: string;
  author: { username: string } | null;
};

const MESSAGE_COLUMNS =
  "id, author_id, kind, body, audio_path, duration_seconds, transcript, transcript_status, reply_to_id, created_at," +
  " author:profiles!author_id(username)";

/** Everything said about one story, in one thread. */
export type StoryThread = {
  storyId: string;
  storyQuestion: string;
  storyAuthorId: string;
  storyAuthorUsername: string;
  /** Every comment on the story (and any older replies under them), oldest first. */
  messages: ThreadMessage[];
};

/**
 * A story's comments as one thread: everyone's, oldest first, like a group
 * chat. Older replies made under a single comment (before stories had one
 * thread) are in it too, in time order. Null if the story is gone.
 */
export async function getStoryThread(storyId: string): Promise<StoryThread | null> {
  const [storyRes, messagesRes] = await Promise.all([
    supabase
      .from("stories")
      .select("id, author_id, author:profiles!author_id(username), prompt:prompts(question)")
      .eq("id", storyId)
      .maybeSingle(),
    supabase.from("comments").select(MESSAGE_COLUMNS).eq("story_id", storyId).order("created_at", { ascending: true }),
  ]);
  const failed = [storyRes, messagesRes].find((r) => r.error);
  if (failed?.error) throw new Error(`Couldn't load the comments: ${failed.error.message}`);

  const story = storyRes.data as unknown as {
    id: string;
    author_id: string;
    author: { username: string } | null;
    prompt: { question: string } | null;
  } | null;
  if (!story) return null;

  const rows = (messagesRes.data ?? []) as unknown as MessageRow[];
  const linkFor = await voiceLinks(rows.map((r) => r.audio_path));
  return {
    storyId: story.id,
    storyQuestion: story.prompt?.question ?? "",
    storyAuthorId: story.author_id,
    storyAuthorUsername: story.author?.username ?? "someone",
    messages: rows.map((m) => ({
      id: m.id,
      authorId: m.author_id,
      authorUsername: m.author?.username ?? "someone",
      kind: m.kind,
      body: m.body,
      audioUrl: m.audio_path ? (linkFor.get(m.audio_path) ?? null) : null,
      durationSeconds: m.duration_seconds,
      transcript: m.transcript,
      transcriptStatus: m.transcript_status,
      replyToId: m.reply_to_id,
      createdAt: m.created_at,
    })),
  };
}

/** Marks your notifications about this story's comments read (you've seen its thread). */
export async function markStoryThreadRead(storyId: string, myId: string): Promise<void> {
  const { error } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("recipient_id", myId)
    .eq("story_id", storyId)
    .is("read_at", null);
  if (error) throw new Error(`Couldn't mark the comments as read: ${error.message}`);
}

/**
 * One comment on a story, to answer it. Null if it's gone or isn't on that
 * story.
 */
export async function getThreadMessage(messageId: string, storyId: string): Promise<ThreadMessage | null> {
  const { data, error } = await supabase
    .from("comments")
    .select(MESSAGE_COLUMNS)
    .eq("id", messageId)
    .eq("story_id", storyId)
    .maybeSingle();
  if (error) throw new Error(`Couldn't load the comment: ${error.message}`);
  const m = data as unknown as MessageRow | null;
  if (!m) return null;
  const linkFor = await voiceLinks([m.audio_path]);
  return {
    id: m.id,
    authorId: m.author_id,
    authorUsername: m.author?.username ?? "someone",
    kind: m.kind,
    body: m.body,
    audioUrl: m.audio_path ? (linkFor.get(m.audio_path) ?? null) : null,
    durationSeconds: m.duration_seconds,
    transcript: m.transcript,
    transcriptStatus: m.transcript_status,
    replyToId: m.reply_to_id,
    createdAt: m.created_at,
  };
}
