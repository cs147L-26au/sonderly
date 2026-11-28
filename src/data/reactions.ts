import type { Theme } from "../constants/themes";
import { supabase } from "../lib/supabase";

// Hearts and bookmarks on other people's stories.
// The database allows one reaction per person per story (heart, smile or
// sparkles); the app only offers the heart for now.

/** Hearts or un-hearts a story as the signed-in user. */
export async function setHeart(storyId: string, userId: string, hearted: boolean): Promise<void> {
  const { error } = hearted
    ? await supabase
        .from("reactions")
        .upsert({ story_id: storyId, user_id: userId, type: "heart" }, { onConflict: "story_id,user_id" })
    : await supabase.from("reactions").delete().eq("story_id", storyId).eq("user_id", userId);
  if (error) throw new Error(`Couldn't update your heart: ${error.message}`);
}

/** Saves or unsaves a story for the signed-in user. Saved stories are private. */
export async function setSaved(storyId: string, userId: string, saved: boolean): Promise<void> {
  const { error } = saved
    ? await supabase
        .from("saved_stories")
        .upsert({ story_id: storyId, user_id: userId }, { onConflict: "user_id,story_id", ignoreDuplicates: true })
    : await supabase.from("saved_stories").delete().eq("story_id", storyId).eq("user_id", userId);
  if (error) throw new Error(`Couldn't update your saved stories: ${error.message}`);
}

/** One story in your Saved Stories list. */
export type SavedStory = {
  storyId: string;
  authorUsername: string;
  theme: Theme;
  question: string;
  savedAt: string;
};

/** Your saved stories, most recently saved first. Stories that were deleted are left out. */
export async function getMySavedStories(userId: string): Promise<SavedStory[]> {
  const { data, error } = await supabase
    .from("saved_stories")
    .select("created_at, story:stories(id, author:profiles!author_id(username), prompt:prompts(theme, question))")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(`Couldn't load your saved stories: ${error.message}`);

  const rows = (data ?? []) as unknown as {
    created_at: string;
    story: { id: string; author: { username: string } | null; prompt: { theme: Theme; question: string } | null } | null;
  }[];
  return rows.flatMap((r) =>
    r.story && r.story.prompt
      ? [
          {
            storyId: r.story.id,
            authorUsername: r.story.author?.username ?? "someone",
            theme: r.story.prompt.theme,
            question: r.story.prompt.question,
            savedAt: r.created_at,
          },
        ]
      : [],
  );
}
