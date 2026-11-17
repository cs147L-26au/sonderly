import { randomUUID } from "expo-crypto";

import type { Theme } from "../constants/themes";
import { supabase } from "../lib/supabase";

// Notes written before or during recording are NOT stored here: they stay on
// the phone, only the person recording sees them, and they're discarded
// after posting.

export type TranscriptStatus = "pending" | "ready" | "failed";

/** A row in the `stories` table: a user's recorded answer to one prompt. */
export type Story = {
  id: string;
  author_id: string;
  prompt_id: string; // the story's theme comes from its prompt
  audio_path: string;
  duration_seconds: number | null;
  transcript: string | null; // filled in by the transcription function
  transcript_status: TranscriptStatus;
  /** Where its star sits in the author's sky. Set by the database, never changes. */
  sky_slot: number;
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

export type NewStory = {
  authorId: string;
  promptId: string;
  /** Local file of the recording (from expo-audio). */
  audioUri: string;
  durationSeconds?: number;
  /** 0 to 3 photos, in the order they should appear. */
  photos?: NewPhoto[];
};

const AUDIO_BUCKET = "story-audio";
const PICTURES_BUCKET = "story-pictures";

/**
 * Posts a story: uploads the recording, saves the story, then uploads and
 * saves any photos. If something fails partway, everything already uploaded
 * is removed so no half-posted story is left behind.
 */
export async function postStory(input: NewStory): Promise<Story> {
  const photos = input.photos ?? [];
  if (photos.length > MAX_PHOTOS) {
    throw new Error(`A story can have at most ${MAX_PHOTOS} photos.`);
  }

  const uploaded: { bucket: string; path: string }[] = [];
  let storyId: string | null = null;

  try {
    // 1. Upload the recording into the author's folder.
    const audioPath = `${input.authorId}/${randomUUID()}.m4a`;
    await uploadFile(AUDIO_BUCKET, audioPath, input.audioUri, "audio/mp4");
    uploaded.push({ bucket: AUDIO_BUCKET, path: audioPath });

    // 2. Save the story. Transcript fields are set by the database.
    const { data: story, error } = await supabase
      .from("stories")
      .insert({
        author_id: input.authorId,
        prompt_id: input.promptId,
        audio_path: audioPath,
        duration_seconds:
          input.durationSeconds != null ? Math.round(input.durationSeconds) : null,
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

    await uploadFile(
      PICTURES_BUCKET,
      path,
      photo.uri,
      contentType
    );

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

  const { error: picturesError } =
    await supabase.from("pictures").insert(rows);

  if (picturesError) {
    throw new Error(
      `Couldn't save your photos: ${picturesError.message}`
    );
  }
}

// 4. Request transcription.
// Transcription failure should NOT prevent the story from posting.
try {
  const { error: transcriptionError } =
    await supabase.functions.invoke("transcribe-story", {
      body: {
        story_id: story.id,
      },
    });

  if (transcriptionError) {
    console.warn(
      "Couldn't transcribe story:",
      transcriptionError.message
    );
  }
} catch (transcriptionError) {
  console.warn(
    "Couldn't transcribe story:",
    transcriptionError
  );
}

return story as Story;
  } catch (e) {
    await cleanUp(storyId, uploaded);
    throw e instanceof Error ? e : new Error(String(e));
  }
}

/** Uploads a local file (file:// uri) to Supabase Storage. */
async function uploadFile(bucket: string, path: string, uri: string, contentType: string) {
  const body = await fetch(uri).then((res) => res.arrayBuffer());
  const { error } = await supabase.storage.from(bucket).upload(path, body, { contentType });
  if (error) throw new Error(`Couldn't upload a file: ${error.message}`);
}

/** Best-effort removal of a story and its files after a failed post. */
async function cleanUp(storyId: string | null, uploaded: { bucket: string; path: string }[]) {
  try {
    if (storyId) await supabase.from("stories").delete().eq("id", storyId); // also removes its pictures rows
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
  created_at: string;
};

/** A person's stories as stars (newest first). Used by Your Stories and Galaxy. */
export async function getSkyStories(authorId: string): Promise<SkyStory[]> {
  const { data, error } = await supabase
    .from("stories")
    .select("id, sky_slot, created_at, prompt:prompts(theme)")
    .eq("author_id", authorId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(`Couldn't load stories: ${error.message}`);
  return (data ?? []).map((row) => ({
    id: row.id as string,
    sky_slot: row.sky_slot as number,
    created_at: row.created_at as string,
    theme: (row.prompt as unknown as { theme: Theme }).theme,
  }));
}
