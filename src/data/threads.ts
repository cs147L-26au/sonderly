import { supabase } from "../lib/supabase";
import type { CommentKind } from "./comments";
import type { TranscriptStatus } from "./stories";
import { voiceLinks } from "./notifications";

// The conversation under one comment: the comment, then the replies between
// the story's author and the person who left it, oldest first. Posting a
// reply is postComment in ./comments.ts, with `parentId`.

/** The comment that starts a conversation, or one reply in it. */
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
  /** For a reply: the message in this conversation it answers (shown as a quote), if any. */
  replyToId: string | null;
  createdAt: string;
};

export type Thread = {
  storyId: string;
  storyQuestion: string;
  storyAuthorId: string;
  storyAuthorUsername: string;
  /** The comment the conversation is under. */
  comment: ThreadMessage;
  /** Oldest first. */
  replies: ThreadMessage[];
  /** Only the story's author and the person who left the comment can reply. */
  canReply: boolean;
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

/** The conversation under a comment. Null if the comment (or its story) is gone. */
export async function getThread(commentId: string, myId: string): Promise<Thread | null> {
  const [commentRes, repliesRes] = await Promise.all([
    supabase
      .from("comments")
      .select(
        `${MESSAGE_COLUMNS}, story_id,` +
          " story:stories(author_id, author:profiles!author_id(username), prompt:prompts(question))",
      )
      .eq("id", commentId)
      .maybeSingle(),
    supabase
      .from("comments")
      .select(MESSAGE_COLUMNS)
      .eq("parent_id", commentId)
      .order("created_at", { ascending: true }),
  ]);
  const failed = [commentRes, repliesRes].find((r) => r.error);
  if (failed?.error) throw new Error(`Couldn't load the conversation: ${failed.error.message}`);

  const row = commentRes.data as unknown as
    | (MessageRow & {
        story_id: string;
        story: { author_id: string; author: { username: string } | null; prompt: { question: string } | null } | null;
      })
    | null;
  if (!row?.story) return null;

  const replyRows = (repliesRes.data ?? []) as unknown as MessageRow[];
  const linkFor = await voiceLinks([row.audio_path, ...replyRows.map((r) => r.audio_path)]);
  const toMessage = (m: MessageRow): ThreadMessage => ({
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
  });

  return {
    storyId: row.story_id,
    storyQuestion: row.story.prompt?.question ?? "",
    storyAuthorId: row.story.author_id,
    storyAuthorUsername: row.story.author?.username ?? "someone",
    comment: toMessage(row),
    replies: replyRows.map(toMessage),
    canReply: myId === row.author_id || myId === row.story.author_id,
  };
}

/** Marks your notifications for everything in this conversation read. */
export async function markThreadRead(thread: Thread, myId: string): Promise<void> {
  const ids = [thread.comment.id, ...thread.replies.map((r) => r.id)];
  const { error } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("recipient_id", myId)
    .in("comment_id", ids)
    .is("read_at", null);
  if (error) throw new Error(`Couldn't mark the conversation as read: ${error.message}`);
}
