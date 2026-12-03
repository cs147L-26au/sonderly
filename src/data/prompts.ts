import type { Theme } from "../constants/themes";
import { supabase } from "../lib/supabase";

/** A row in the `prompts` table: a question our team wrote for a theme. */
export type Prompt = {
  id: string;
  theme: Theme;
  question: string;
  is_active: boolean;
  /** Who wrote it, for prompts people write themselves. Null for ours. */
  created_by: string | null;
  created_at: string;
};

/** All of our (the team's) active prompts for a theme, oldest first. People's own prompts are left out. */
export async function getPromptsForTheme(theme: Theme): Promise<Prompt[]> {
  const { data, error } = await supabase
    .from("prompts")
    .select("*")
    .eq("theme", theme)
    .eq("is_active", true)
    .is("created_by", null)
    .order("created_at");
  if (error) throw new Error(`Couldn't load prompts: ${error.message}`);
  return data;
}

/**
 * A random active prompt for a theme. Pass the current prompt's id as
 * `excludeId` to get a different one ("Give me another question").
 * Returns null if the theme has no active prompts.
 */
export async function getRandomPrompt(theme: Theme, excludeId?: string): Promise<Prompt | null> {
  const prompts = await getPromptsForTheme(theme);
  const choices = prompts.length > 1 ? prompts.filter((p) => p.id !== excludeId) : prompts;
  if (choices.length === 0) return null;
  return choices[Math.floor(Math.random() * choices.length)];
}
