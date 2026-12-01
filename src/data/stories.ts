import { randomUUID } from "expo-crypto";

import type { Theme } from "../constants/themes";
import { supabase } from "../lib/supabase";

// Notes written before or during recording are NOT stored here: they stay on
// the phone, only the person recording sees them, and they're discarded
// after posting.

export type TranscriptStatus = "pending" | "ready" | "failed";

/**
 * Whether others can see a story. A story with a brand-new prompt someone
 * wrote starts "pending": only its author sees it until an AI safety check
 * (or a person on the team) approves it. "flagged" is still waiting, for a
 * person. See supabase/migrations/..._story_review.sql.
 */
export type ReviewStatus = "pending" | "approved" | "flagged" | "rejected";

/** Waiting for review (the AI or a person): "In review" to its author. */
export function isInReview(status: ReviewStatus) {
  return status === "pending" || status === "flagged";
}

/**
 * One spoken phrase in a transcript, with when it's said (seconds from the
 * start of the recording). Saved by the transcribe-story function.
 */
export type TranscriptSegment = { start: number; end: number; text: string };

/** A row in the `stories` table: a user's recorded answer to one prompt. */
export type Story = {
  id: string;
  author_id: string;
  prompt_id: string; // the story's theme comes from its prompt
  audio_path: string;
  duration_seconds: number | null;
  transcript: string | null; // filled in by the transcription function
  transcript_segments: TranscriptSegment[] | null; // same, with timings; null for older stories
  transcript_status: TranscriptStatus;
  /** Where its star sits in the author's sky. Set by the database, never changes. */
  sky_slot: number;
  /** Set by the database; only "approved" stories are visible to others. */
  review_status: ReviewStatus;
  created_at: string;
};

/** A row in the `pictures` table: a photo in a story. */
export type Picture = {
  id: string;
  story_id: string;
  storage_path: string;
  caption: string | null;
  position: number; // 1, 2 or 3: order within the story
  width: number | null;
  height: number | null;
  created_at: string;
};

/** Photos are optional, up to this many per story (the database enforces it too). */
export const MAX_PHOTOS = 3;

/** A photo picked on the phone, not uploaded yet. */
export type NewPhoto = {
  uri: string;
  width?: number;
  height?: number;
  mimeType?: string;
};

/**
 * The prompt a new story answers: one that already exists (ours, or someone's
 * from "Answer this prompt"), or one the author just wrote. A written one is
 * saved only when the story is shared.
 */
export type NewStoryPrompt = { id: string } | { theme: Theme; question: string };

/** Shortest and longest prompt someone can write (the database checks it too). */
export const MIN_PROMPT_LENGTH = 5;
export const MAX_PROMPT_LENGTH = 200;

export type NewStory = {
  authorId: string;
  prompt: NewStoryPrompt;
  /** Local file of the recording (from expo-audio). */
  audioUri: string;
  durationSeconds?: number;
  /** 0 to 3 photos, in the order they should appear. */
  photos?: NewPhoto[];
};

const AUDIO_BUCKET = "story-audio";
const PICTURES_BUCKET = "story-pictures";

/**
 * Posts a story: saves the author's own prompt if they wrote one, uploads
 * the recording, saves the story, then uploads and saves any photos. If
 * something fails partway, everything already saved or uploaded is removed
 * so no half-posted story (or unused prompt) is left behind.
 */
export async function postStory(input: NewStory): Promise<Story> {
  const photos = input.photos ?? [];
  if (photos.length > MAX_PHOTOS) {
    throw new Error(`A story can have at most ${MAX_PHOTOS} photos.`);
  }

  const uploaded: { bucket: string; path: string }[] = [];
  let storyId: string | null = null;
  let newPromptId: string | null = null;

  try {
    // 0. A prompt they wrote themselves becomes a prompt of its own, so
    // others can answer it too.
    let promptId: string;
    if ("id" in input.prompt) {
      promptId = input.prompt.id;
    } else {
      const question = input.prompt.question.trim().replace(/\s+/g, " ");
      if (question.length < MIN_PROMPT_LENGTH || question.length > MAX_PROMPT_LENGTH) {
        throw new Error(`Your prompt needs ${MIN_PROMPT_LENGTH} to ${MAX_PROMPT_LENGTH} characters.`);
      }
      const { data: prompt, error } = await supabase
        .from("prompts")
        .insert({ theme: input.prompt.theme, question, created_by: input.authorId })
        .select("id")
        .single();
      if (error) throw new Error(`Couldn't save your prompt: ${error.message}`);
      promptId = prompt.id as string;
      newPromptId = promptId;
    }

    // 1. Upload the recording into the author's folder.
    const audioPath = `${input.authorId}/${randomUUID()}.m4a`;
    await uploadFile(AUDIO_BUCKET, audioPath, input.audioUri, "audio/mp4");
    uploaded.push({ bucket: AUDIO_BUCKET, path: audioPath });

    // 2. Save the story. Saving it asks for a transcript (a database trigger
    // calls the transcribe-story function), so the app doesn't need to.
    const { data: story, error } = await supabase
      .from("stories")
      .insert({
        author_id: input.authorId,
        prompt_id: promptId,
        audio_path: audioPath,
        duration_seconds: input.durationSeconds != null ? Math.round(input.durationSeconds) : null,
      })
      .select()
      .single();
    if (error) throw new Error(`Couldn't save your story: ${error.message}`);
    storyId = story.id;

    // 3. Upload photos (if any), then save them in order.

    if (photos.length > 0) {
      const rows = [];

      for (const [i, photo] of photos.entries()) {
        const { contentType, extension } = imageType(photo.mimeType);
        const path = `${input.authorId}/${story.id}/${randomUUID()}.${extension}`;

        await uploadFile(PICTURES_BUCKET, path, photo.uri, contentType);

        uploaded.push({
          bucket: PICTURES_BUCKET,
          path,
        });

        rows.push({
          story_id: story.id,
          storage_path: path,
          position: i + 1,
          width: photo.width ?? null,
          height: photo.height ?? null,
        });
      }

      const { error: picturesError } = await supabase.from("pictures").insert(rows);

      if (picturesError) {
        throw new Error(`Couldn't save your photos: ${picturesError.message}`);
      }
    }

    return story as Story;
  } catch (e) {
    await cleanUp(storyId, newPromptId, uploaded);
    throw e instanceof Error ? e : new Error(String(e));
  }
}

/** Uploads a local file (file:// uri) to Supabase Storage. */
async function uploadFile(bucket: string, path: string, uri: string, contentType: string) {
  const body = await fetch(uri).then((res) => res.arrayBuffer());
  const { error } = await supabase.storage.from(bucket).upload(path, body, { contentType });
  if (error) throw new Error(`Couldn't upload a file: ${error.message}`);
}

/** Best-effort removal of a story, its files and its new prompt after a failed post. */
async function cleanUp(
  storyId: string | null,
  promptId: string | null,
  uploaded: { bucket: string; path: string }[],
) {
  try {
    if (storyId) await supabase.from("stories").delete().eq("id", storyId); // also removes its pictures rows
    // After the story, since a prompt a story uses can't be removed.
    if (promptId) await supabase.from("prompts").delete().eq("id", promptId);
    for (const bucket of [AUDIO_BUCKET, PICTURES_BUCKET]) {
      const paths = uploaded.filter((f) => f.bucket === bucket).map((f) => f.path);
      if (paths.length > 0) await supabase.storage.from(bucket).remove(paths);
    }
  } catch (e) {
    console.warn("Couldn't fully clean up after a failed post:", e);
  }
}

function imageType(mimeType?: string): { contentType: string; extension: string } {
  switch (mimeType) {
    case "image/png":
      return { contentType: "image/png", extension: "png" };
    case "image/heic":
      return { contentType: "image/heic", extension: "heic" };
    case "image/webp":
      return { contentType: "image/webp", extension: "webp" };
    default:
      return { contentType: "image/jpeg", extension: "jpg" };
  }
}

/** What a star needs: one of a person's stories, with its theme. */
export type SkyStory = {
  id: string;
  sky_slot: number;
  theme: Theme;
  /** Others only ever get approved ones; your own sky can show the rest. */
  review_status: ReviewStatus;
  created_at: string;
  /** How long the recording is; sets the star's size (src/lib/starSize.ts). */
  duration_seconds: number | null;
};

/** A person's stories as stars (newest first). Used by Your Stories and Galaxy. */
export async function getSkyStories(authorId: string): Promise<SkyStory[]> {
  const { data, error } = await supabase
    .from("stories")
    .select("id, sky_slot, review_status, created_at, duration_seconds, prompt:prompts(theme)")
    .eq("author_id", authorId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(`Couldn't load stories: ${error.message}`);
  return (data ?? []).map((row) => ({
    id: row.id as string,
    sky_slot: row.sky_slot as number,
    review_status: row.review_status as ReviewStatus,
    created_at: row.created_at as string,
    duration_seconds: row.duration_seconds as number | null,
    theme: (row.prompt as unknown as { theme: Theme }).theme,
  }));
}

/** A photo in a story, with a temporary link to show it. */
export type StoryPhoto = {
  id: string;
  url: string;
  caption: string | null;
  width: number | null;
  height: number | null;
  /** Where the file is in Storage. Set on photos loaded from a posted story (used when editing). */
  storagePath?: string;
};

/** Everything the story page needs, from the listener's point of view. */
export type StoryDetail = {
  id: string;
  authorId: string;
  authorUsername: string;
  theme: Theme;
  question: string;
  /** The prompt it answers, so others can answer it too. */
  promptId: string;
  /** Whether that prompt still takes new stories (retired ones don't). */
  promptActive: boolean;
  /** Who wrote the prompt, if a person did (not our team): their @username, or null. */
  promptWriter: { id: string; username: string } | null;
  createdAt: string;
  durationSeconds: number | null;
  /** Temporary link to the recording (valid for an hour), or null if the file is missing. */
  audioUrl: string | null;
  photos: StoryPhoto[];
  transcript: string | null;
  /** The transcript as timed phrases, or null if it has none (older stories). */
  transcriptSegments: TranscriptSegment[] | null;
  transcriptStatus: TranscriptStatus;
  /** Only "approved" stories are visible to others. */
  reviewStatus: ReviewStatus;
  heartCount: number;
  /** Whether the person viewing has hearted / saved it. */
  heartedByMe: boolean;
  savedByMe: boolean;
};

const LINK_SECONDS = 60 * 60;

/** Loads one story for the story page, or null if it no longer exists. */
export async function getStoryDetail(storyId: string, myId: string): Promise<StoryDetail | null> {
  const { data: row, error } = await supabase
    .from("stories")
    .select(
      "id, author_id, audio_path, duration_seconds, transcript, transcript_segments, transcript_status, review_status, created_at," +
        " prompt:prompts(id, theme, question, is_active, writer:profiles!created_by(id, username))," +
        " author:profiles!author_id(username)," +
        " pictures(id, storage_path, caption, position, width, height)",
    )
    .eq("id", storyId)
    .maybeSingle();
  if (error) throw new Error(`Couldn't load this story: ${error.message}`);
  if (!row) return null;
  const story = row as unknown as {
    id: string;
    author_id: string;
    audio_path: string;
    duration_seconds: number | null;
    transcript: string | null;
    transcript_segments: unknown;
    transcript_status: TranscriptStatus;
    review_status: ReviewStatus;
    created_at: string;
    prompt: {
      id: string;
      theme: Theme;
      question: string;
      is_active: boolean;
      writer: { id: string; username: string } | null;
    };
    author: { username: string };
    pictures: Omit<Picture, "story_id" | "created_at">[];
  };

  const pictures = [...story.pictures].sort((a, b) => a.position - b.position);

  const [audio, photoLinks, hearts, myHeart, mySave] = await Promise.all([
    supabase.storage.from(AUDIO_BUCKET).createSignedUrl(story.audio_path, LINK_SECONDS),
    pictures.length > 0
      ? supabase.storage.from(PICTURES_BUCKET).createSignedUrls(
          pictures.map((p) => p.storage_path),
          LINK_SECONDS,
        )
      : Promise.resolve({ data: [], error: null }),
    supabase.from("story_reaction_counts").select("count").eq("story_id", storyId).eq("type", "heart").maybeSingle(),
    supabase.from("reactions").select("type").eq("story_id", storyId).eq("user_id", myId).maybeSingle(),
    supabase.from("saved_stories").select("story_id").eq("story_id", storyId).eq("user_id", myId).maybeSingle(),
  ]);
  // A missing file (audio or photo) shouldn't hide the rest of the story.
  const failed = [hearts, myHeart, mySave].find((r) => r.error);
  if (failed?.error) throw new Error(`Couldn't load this story: ${failed.error.message}`);
  if (audio.error) console.warn(`Recording missing for story ${story.id} (${story.audio_path}):`, audio.error.message);
  if (photoLinks.error) console.warn(`Photos missing for story ${story.id}:`, photoLinks.error.message);

  return {
    id: story.id,
    authorId: story.author_id,
    authorUsername: story.author.username,
    theme: story.prompt.theme,
    question: story.prompt.question,
    promptId: story.prompt.id,
    promptActive: story.prompt.is_active,
    promptWriter: story.prompt.writer ?? null,
    createdAt: story.created_at,
    durationSeconds: story.duration_seconds,
    audioUrl: audio.data?.signedUrl ?? null,
    photos: pictures.flatMap((p, i) => {
      const url = photoLinks.data?.[i]?.signedUrl;
      return url
        ? [{ id: p.id, url, caption: p.caption, width: p.width, height: p.height, storagePath: p.storage_path }]
        : [];
    }),
    transcript: story.transcript,
    transcriptSegments: parseSegments(story.transcript_segments),
    transcriptStatus: story.transcript_status,
    reviewStatus: story.review_status,
    heartCount: hearts.data?.count ?? 0,
    heartedByMe: myHeart.data?.type === "heart",
    savedByMe: mySave.data !== null,
  };
}

/** Keeps only well-formed segments, in time order. Anything unexpected counts as "no segments". */
function parseSegments(value: unknown): TranscriptSegment[] | null {
  if (!Array.isArray(value)) return null;
  const segments = value
    .filter(
      (v): v is TranscriptSegment =>
        typeof v === "object" &&
        v !== null &&
        typeof v.start === "number" &&
        typeof v.end === "number" &&
        typeof v.text === "string" &&
        v.text.trim().length > 0,
    )
    .map((v) => ({ start: v.start, end: v.end, text: v.text.trim() }))
    .sort((a, b) => a.start - b.start);
  return segments.length > 0 ? segments : null;
}

/** Longest transcript the database accepts. */
export const MAX_TRANSCRIPT_LENGTH = 20000;

/**
 * Saves your fixed transcript for one of your stories. With timed lines, pass
 * them with their timings unchanged (only the words), so the lyrics-style
 * highlighting keeps working; `transcript` is then the lines joined up. The
 * database marks it edited, so it's never transcribed over again.
 */
export async function updateStoryTranscript(
  storyId: string,
  transcript: string,
  segments: TranscriptSegment[] | null,
): Promise<{ transcript: string; segments: TranscriptSegment[] | null }> {
  const text = transcript.trim();
  if (!text) throw new Error("A transcript can't be empty.");
  const { data, error } = await supabase
    .from("stories")
    .update({ transcript: text, transcript_segments: segments && segments.length > 0 ? segments : null })
    .eq("id", storyId)
    .select("transcript, transcript_segments")
    .maybeSingle();
  if (error) throw new Error(`Couldn't save the transcript: ${error.message}`);
  // Nothing updated: not your story, or it's gone.
  if (!data) throw new Error("You can only fix the transcripts of your own stories.");
  return { transcript: data.transcript as string, segments: parseSegments(data.transcript_segments) };
}

/**
 * Deletes one of your stories for good. Its photos, comments, reactions,
 * saves and notifications go with it (the database removes them). Then its
 * recording and photo files are removed from storage.
 *
 * Voice comments other people left stay in their own storage folders: only
 * they can delete those files. Nothing links to them anymore.
 */
export async function deleteStory(storyId: string): Promise<void> {
  // Find the files first: once the story row is gone, so is the list.
  const { data: files, error: filesError } = await supabase
    .from("stories")
    .select("audio_path, pictures(storage_path)")
    .eq("id", storyId)
    .maybeSingle();
  if (filesError) throw new Error(`Couldn't delete this story: ${filesError.message}`);

  const { error } = await supabase.from("stories").delete().eq("id", storyId);
  if (error) throw new Error(`Couldn't delete this story: ${error.message}`);

  // The story is already gone for everyone; leftover files are only a warning.
  const row = files as unknown as { audio_path: string; pictures: { storage_path: string }[] } | null;
  if (!row) return;
  const results = await Promise.all([
    supabase.storage.from(AUDIO_BUCKET).remove([row.audio_path]),
    row.pictures.length > 0
      ? supabase.storage.from(PICTURES_BUCKET).remove(row.pictures.map((p) => p.storage_path))
      : Promise.resolve({ error: null }),
  ]);
  for (const r of results) if (r.error) console.warn(`Story ${storyId} deleted, but a file wasn't:`, r.error.message);
}

/** One photo in the edited list: one already on the story, or a new one picked on the phone. */
export type EditedPhoto = { kind: "existing"; photo: StoryPhoto } | { kind: "new"; photo: NewPhoto };

/**
 * Replaces a story's photos with `photos`, in that order (0 to 3). Existing
 * photos left out are deleted, new ones are uploaded. If something fails
 * partway, the story keeps its old photos.
 */
export async function updateStoryPhotos(
  storyId: string,
  authorId: string,
  before: StoryPhoto[],
  photos: EditedPhoto[],
): Promise<void> {
  if (photos.length > MAX_PHOTOS) throw new Error(`A story can have at most ${MAX_PHOTOS} photos.`);

  // 1. Upload the new photos first, so nothing changes if an upload fails.
  const uploaded: string[] = [];
  const rows: {
    story_id: string;
    storage_path: string;
    caption: string | null;
    position: number;
    width: number | null;
    height: number | null;
  }[] = [];
  try {
    for (const [i, item] of photos.entries()) {
      if (item.kind === "existing") {
        if (!item.photo.storagePath) throw new Error("This photo can't be kept. Try reopening the story.");
        rows.push({
          story_id: storyId,
          storage_path: item.photo.storagePath,
          caption: item.photo.caption,
          position: i + 1,
          width: item.photo.width,
          height: item.photo.height,
        });
      } else {
        const { contentType, extension } = imageType(item.photo.mimeType);
        const path = `${authorId}/${storyId}/${randomUUID()}.${extension}`;
        await uploadFile(PICTURES_BUCKET, path, item.photo.uri, contentType);
        uploaded.push(path);
        rows.push({
          story_id: storyId,
          storage_path: path,
          caption: null,
          position: i + 1,
          width: item.photo.width ?? null,
          height: item.photo.height ?? null,
        });
      }
    }
  } catch (e) {
    if (uploaded.length > 0) await supabase.storage.from(PICTURES_BUCKET).remove(uploaded);
    throw e instanceof Error ? e : new Error(String(e));
  }

  // 2. Swap the rows: positions must be unique, so clear them and add the new list.
  const { error: deleteError } = await supabase.from("pictures").delete().eq("story_id", storyId);
  if (deleteError) {
    if (uploaded.length > 0) await supabase.storage.from(PICTURES_BUCKET).remove(uploaded);
    throw new Error(`Couldn't update your photos: ${deleteError.message}`);
  }
  if (rows.length > 0) {
    const { error: insertError } = await supabase.from("pictures").insert(rows);
    if (insertError) {
      // Put the old photos back so the story isn't left without them.
      const old = before.flatMap((p, i) =>
        p.storagePath
          ? [{ story_id: storyId, storage_path: p.storagePath, caption: p.caption, position: i + 1, width: p.width, height: p.height }]
          : [],
      );
      if (old.length > 0) await supabase.from("pictures").insert(old);
      if (uploaded.length > 0) await supabase.storage.from(PICTURES_BUCKET).remove(uploaded);
      throw new Error(`Couldn't update your photos: ${insertError.message}`);
    }
  }

  // 3. Remove the files of photos that were taken off. Leftovers are only a warning.
  const kept = new Set(rows.map((r) => r.storage_path));
  const removed = before.flatMap((p) => (p.storagePath && !kept.has(p.storagePath) ? [p.storagePath] : []));
  if (removed.length > 0) {
    const { error } = await supabase.storage.from(PICTURES_BUCKET).remove(removed);
    if (error) console.warn(`Photos removed from story ${storyId}, but a file wasn't:`, error.message);
  }
}
