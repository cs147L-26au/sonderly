import { supabase } from "../lib/supabase";
import type { CommentKind } from "./comments";

// Comments on your stories, and whether you've seen them.
//
// A database trigger creates a notification for the story's author whenever
// someone else comments (see supabase/migrations/..._comments_notifications.sql).
// A comment is "unread" while its notification's read_at is empty. Comments
// you leave on your own story make no notification, so they always count as
// read.

const COMMENT_AUDIO_BUCKET = "comment-audio";
const LINK_SECONDS = 60 * 60;

/** How many unread comments each of your stories has, by story id. Stories with none are left out. */
export async function getUnreadCommentCounts(myId: string): Promise<Record<string, number>> {
  const { data, error } = await supabase
    .from("notifications")
    .select("story_id")
    .eq("recipient_id", myId)
    .eq("type", "comment")
    .is("read_at", null);
  if (error) throw new Error(`Couldn't load your notifications: ${error.message}`);

  const counts: Record<string, number> = {};
  for (const row of data ?? []) {
    const id = row.story_id as string;
    counts[id] = (counts[id] ?? 0) + 1;
  }
  return counts;
}

/** One comment on a story, as the notifications pages show it. */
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
};

export type StoryComments = {
  storyId: string;
  question: string;
  /** Newest first. */
  comments: StoryComment[];
};

/** A story's prompt and its comments, newest first, with which ones you haven't read. Null if the story is gone. */
export async function getStoryComments(storyId: string, myId: string): Promise<StoryComments | null> {
  const [storyRes, commentsRes, notificationsRes] = await Promise.all([
    supabase.from("stories").select("id, prompt:prompts(question)").eq("id", storyId).maybeSingle(),
    supabase
      .from("comments")
      .select("id, kind, body, audio_path, duration_seconds, created_at, author:profiles!author_id(username)")
      .eq("story_id", storyId)
      .order("created_at", { ascending: false }),
    supabase
      .from("notifications")
      .select("id, comment_id, read_at")
      .eq("recipient_id", myId)
      .eq("story_id", storyId)
      .eq("type", "comment"),
  ]);
  const failed = [storyRes, commentsRes, notificationsRes].find((r) => r.error);
  if (failed?.error) throw new Error(`Couldn't load the comments: ${failed.error.message}`);
  if (!storyRes.data) return null;

  const rows = (commentsRes.data ?? []) as unknown as {
    id: string;
    kind: CommentKind;
    body: string | null;
    audio_path: string | null;
    duration_seconds: number | null;
    created_at: string;
    author: { username: string } | null;
  }[];
  const notificationFor = new Map(
    (notificationsRes.data ?? []).map((n) => [n.comment_id as string, n as { id: string; read_at: string | null }]),
  );

  const linkFor = await voiceLinks(rows.map((c) => c.audio_path));

  const question = (storyRes.data.prompt as unknown as { question: string }).question;
  return {
    storyId,
    question,
    comments: rows.map((c) => {
      const notification = notificationFor.get(c.id);
      return {
        id: c.id,
        storyId,
        storyQuestion: question,
        authorUsername: c.author?.username ?? "someone",
        kind: c.kind,
        body: c.body,
        audioUrl: c.audio_path ? (linkFor.get(c.audio_path) ?? null) : null,
        durationSeconds: c.duration_seconds,
        createdAt: c.created_at,
        unread: notification ? notification.read_at === null : false,
        notificationId: notification?.id ?? null,
      };
    }),
  };
}

/**
 * Every comment on any of your stories, newest first, with which ones you
 * haven't read. For the Notifications page the bell opens. Shows the newest
 * `limit`.
 */
export async function getMyCommentNotifications(myId: string, limit = 100): Promise<StoryComment[]> {
  const { data, error } = await supabase
    .from("notifications")
    .select(
      "id, read_at, story_id," +
        " comment:comments(id, kind, body, audio_path, duration_seconds, created_at, author:profiles!author_id(username))," +
        " story:stories(prompt:prompts(question))",
    )
    .eq("recipient_id", myId)
    .eq("type", "comment")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`Couldn't load your notifications: ${error.message}`);

  const rows = (data ?? []) as unknown as {
    id: string;
    read_at: string | null;
    story_id: string;
    comment: {
      id: string;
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
  const linkFor = await voiceLinks(withComments.map((n) => n.comment!.audio_path));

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
    };
  });
}

/** Temporary links for voice comments' recordings, in one request, by storage path. Missing ones are left out. */
async function voiceLinks(paths: (string | null)[]): Promise<Map<string, string>> {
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
