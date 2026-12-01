import { supabase } from "../lib/supabase";
import type { CommentKind } from "./comments";

// Comments on your stories, replies to you, and whether you've seen them.
//
// A database trigger creates a notification for the story's author whenever
// someone else comments (type 'comment'), and for the author of a comment
// whenever someone answers it in the story's thread (type 'reply'; see
// supabase/migrations/..._quote_in_story_thread.sql). Older replies inside
// per-comment conversations are type 'reply' too. A comment or reply is
// "unread" while its notification's read_at is empty. Comments you leave on
// your own story make no notification, so they always count as read.

const COMMENT_AUDIO_BUCKET = "comment-audio";
const LINK_SECONDS = 60 * 60;
/** Notifications about comments and replies (all of them, for now). */
const COMMENT_TYPES = ["comment", "reply"];

/**
 * How many unread comments and replies each story has, by story id. Stories
 * with none are left out. Includes replies to you on other people's stories,
 * so the bell lights up for those too.
 */
export async function getUnreadCommentCounts(myId: string): Promise<Record<string, number>> {
  const { data, error } = await supabase
    .from("notifications")
    .select("story_id")
    .eq("recipient_id", myId)
    .in("type", COMMENT_TYPES)
    .is("read_at", null);
  if (error) throw new Error(`Couldn't load your notifications: ${error.message}`);

  const counts: Record<string, number> = {};
  for (const row of data ?? []) {
    const id = row.story_id as string;
    counts[id] = (counts[id] ?? 0) + 1;
  }
  return counts;
}

/** One comment on a story (or a reply to you), as the notifications pages show it. */
export type StoryComment = {
  id: string;
  storyId: string;
  /** The story's prompt, shown under each row on the all-stories Notifications page. */
  storyQuestion: string;
  authorUsername: string;
  kind: CommentKind;
  /** Written comments only. */
  body: string | null;
  /** Voice comments only: a temporary link to the recording, or null if it's missing. */
  audioUrl: string | null;
  durationSeconds: number | null;
  createdAt: string;
  /** Whether you haven't opened it yet. */
  unread: boolean;
  /** Your notification for it, used to mark it read. Null for your own comments. */
  notificationId: string | null;
  /**
   * For a reply to you (all-stories Notifications page only): the comment
   * whose conversation it's in. Null for a comment on the story itself.
   */
  replyTo: string | null;
  /** How many replies are in the conversation under this comment. */
  replyCount: number;
  /** How many of those replies you haven't read yet. */
  newReplies: number;
};

/**
 * Every comment on any of your stories, and every reply to you, newest first,
 * with which ones you haven't read. For the Notifications page the bell
 * opens. Shows the newest `limit`.
 */
export async function getMyCommentNotifications(myId: string, limit = 100): Promise<StoryComment[]> {
  const { data, error } = await supabase
    .from("notifications")
    .select(
      "id, type, read_at, story_id," +
        " comment:comments(id, parent_id, reply_to_id, kind, body, audio_path, duration_seconds, created_at, author:profiles!author_id(username))," +
        " story:stories(prompt:prompts(question))",
    )
    .eq("recipient_id", myId)
    .in("type", COMMENT_TYPES)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`Couldn't load your notifications: ${error.message}`);

  const rows = (data ?? []) as unknown as {
    id: string;
    type: "comment" | "reply";
    read_at: string | null;
    story_id: string;
    comment: {
      id: string;
      parent_id: string | null;
      reply_to_id: string | null;
      kind: CommentKind;
      body: string | null;
      audio_path: string | null;
      duration_seconds: number | null;
      created_at: string;
      author: { username: string } | null;
    } | null;
    story: { prompt: { question: string } | null } | null;
  }[];
  // A notification whose comment was deleted has nothing to show.
  const withComments = rows.filter((n) => n.comment);
  const [linkFor, replyCount] = await Promise.all([
    voiceLinks(withComments.map((n) => n.comment!.audio_path)),
    countReplies(withComments.filter((n) => !n.comment!.parent_id).map((n) => n.comment!.id)),
  ]);

  return withComments.map((n) => {
    const c = n.comment!;
    return {
      id: c.id,
      storyId: n.story_id,
      storyQuestion: n.story?.prompt?.question ?? "",
      authorUsername: c.author?.username ?? "someone",
      kind: c.kind,
      body: c.body,
      audioUrl: c.audio_path ? (linkFor.get(c.audio_path) ?? null) : null,
      durationSeconds: c.duration_seconds,
      createdAt: c.created_at,
      unread: n.read_at === null,
      notificationId: n.id,
      // A reply to you: in an older conversation (parent_id), or answering
      // your comment in the story's thread (reply_to_id).
      replyTo: n.type === "reply" ? (c.parent_id ?? c.reply_to_id ?? c.id) : c.parent_id,
      replyCount: replyCount.get(c.id) ?? 0,
      // Replies to you show as their own rows on this page.
      newReplies: 0,
    };
  });
}

/** How many replies are under each of these comments, by comment id. */
async function countReplies(commentIds: string[]): Promise<Map<string, number>> {
  const counts = new Map<string, number>();
  if (commentIds.length === 0) return counts;
  const { data, error } = await supabase.from("comments").select("parent_id").in("parent_id", commentIds);
  if (error) {
    console.warn("Couldn't count replies:", error.message);
    return counts;
  }
  for (const r of data as { parent_id: string }[]) counts.set(r.parent_id, (counts.get(r.parent_id) ?? 0) + 1);
  return counts;
}

/** Temporary links for voice comments' recordings, in one request, by storage path. Missing ones are left out. */
export async function voiceLinks(paths: (string | null)[]): Promise<Map<string, string>> {
  const wanted = paths.filter((p): p is string => !!p);
  if (wanted.length === 0) return new Map();
  const { data, error } = await supabase.storage.from(COMMENT_AUDIO_BUCKET).createSignedUrls(wanted, LINK_SECONDS);
  if (error) console.warn("Some voice comments are missing:", error.message);
  return new Map((data ?? []).flatMap((l) => (l.path && l.signedUrl ? [[l.path, l.signedUrl] as const] : [])));
}

/** Marks one of your notifications read (e.g. when you open its comment). */
export async function markNotificationRead(notificationId: string): Promise<void> {
  const { error } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("id", notificationId)
    .is("read_at", null);
  if (error) throw new Error(`Couldn't mark the comment as read: ${error.message}`);
}
