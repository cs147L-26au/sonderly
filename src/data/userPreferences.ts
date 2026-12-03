import { supabase } from "../lib/supabase";

type UserPreferences = {
  languages_understood: string[];
  preferred_transcript_language: string | null;
};

export async function getUserPreferences(userId: string): Promise<UserPreferences> {
  const { data, error } = await supabase
    .from("user_preferences")
    .select("languages_understood, preferred_transcript_language")
    .eq("user_id", userId)
    .maybeSingle();

  if (error) throw new Error("Couldn't load your language preferences.");
  return data ?? { languages_understood: [], preferred_transcript_language: null };
}

export async function updateUserPreferences(
  userId: string,
  preference: Pick<UserPreferences, "languages_understood"> | Pick<UserPreferences, "preferred_transcript_language">,
): Promise<void> {
  const { error } = await supabase
    .from("user_preferences")
    .upsert({ user_id: userId, ...preference }, { onConflict: "user_id", defaultToNull: false });

  if (error) throw new Error("Couldn't save your language preference. Please try again.");
}
