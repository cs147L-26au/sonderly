import type { Theme } from "../constants/themes";
import { supabase } from "../lib/supabase";
import { getSkyStories, type SkyStory } from "./stories";

/** A row in the `profiles` table. Public info only: no email or password. */
export type Profile = {
  id: string;
  username: string;
  bio: string | null;
  galaxy_name: string | null;
  galaxy_description: string | null;
  /** When they finished or skipped the onboarding tour. Null = not seen yet. */
  onboarded_at: string | null;
  created_at: string;
};

/**
 * Longest new username. 12 average letters fit the 32pt page title at full
 * size on every common iPhone (even the SE and mini), so names don't end in
 * "...". Unusually wide names (lots of m's and w's) shrink slightly to fit
 * instead (see ScreenHeader). Accounts made before this rule keep their
 * longer names (up to 20).
 */
export const MAX_USERNAME_LENGTH = 12;

/** Same rule as the database for new usernames: 3–12 lowercase letters, numbers, _ or . */
export const USERNAME_PATTERN = new RegExp(`^[a-z0-9_.]{3,${MAX_USERNAME_LENGTH}}$`);

/** Returns a message explaining what's wrong with a username, or null if it's fine. */
export function usernameProblem(username: string): string | null {
  if (/\s/.test(username)) return "Remove the space. Usernames can't have spaces.";
  const bad = [...username].find((ch) => !/[a-z0-9_.]/.test(ch));
  if (bad) {
    return /[A-Z]/.test(bad)
      ? "Use lowercase letters only."
      : `"${bad}" isn't allowed. Use letters, numbers, _ and . only.`;
  }
  if (username.length < 3) {
    const needed = 3 - username.length;
    return `Add ${needed} more ${needed === 1 ? "character" : "characters"} (usernames need at least 3).`;
  }
  if (username.length > MAX_USERNAME_LENGTH) {
    const extra = username.length - MAX_USERNAME_LENGTH;
    return `Remove ${extra} ${extra === 1 ? "character" : "characters"} (usernames can have at most ${MAX_USERNAME_LENGTH}).`;
  }
  return null;
}

/** Loads a user's profile, or null if they don't have one. */
export async function getMyProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", userId)
    .maybeSingle();
  if (error) throw new Error(`Couldn't load your profile: ${error.message}`);
  return data;
}

/** Records that this user finished or skipped the onboarding tour, so it doesn't show again. */
export async function markOnboarded(userId: string): Promise<void> {
  const { error } = await supabase
    .from("profiles")
    .update({ onboarded_at: new Date().toISOString() })
    .eq("id", userId);
  if (error) throw new Error(`Couldn't save that you finished the tour: ${error.message}`);
}

/** True if nobody has this username yet. Works before signing in (used by sign-up). */
export async function isUsernameAvailable(username: string): Promise<boolean> {
  const { data, error } = await supabase.rpc("is_username_available", { username });
  if (error) throw new Error(`Couldn't check that username: ${error.message}`);
  return data === true;
}
/** Changes the signed-in user's username after validating that it is available. */
export async function updateUsername(userId: string, value: string): Promise<Profile> {
  const username = value.trim().toLowerCase();

  const problem = usernameProblem(username);
  if (problem) throw new Error(problem);

  const current = await getMyProfile(userId);
  if (current?.username === username) return current;

  if (!(await isUsernameAvailable(username))) {
    throw new UsernameTakenError(username);
  }

  const { data, error } = await supabase
    .from("profiles")
    .update({ username })
    .eq("id", userId)
    .select("*")
    .single();

  if (error?.code === "23505") throw new UsernameTakenError(username);
  if (error) throw new Error(`Couldn't update your username: ${error.message}`);

  return data;
}

export class UsernameTakenError extends Error {
  constructor(username: string) {
    super(`@${username} is taken. Try another username.`);
  }
}

/** One person's galaxy on the Explore screen. */
export type ExploreGalaxy = {
  id: string;
  username: string;
  galaxy_name: string | null;
  storyCount: number;
  /** How many of their stories are in each topic (topics with none are left out). */
  themeCounts: Partial<Record<Theme, number>>;
};

/**
 * Everyone except you who has posted at least one story, with how many
 * stories they have, in total and per topic (for the topic filter). Each
 * one is a galaxy on the Explore screen.
 */
export async function getExploreGalaxies(myId: string): Promise<ExploreGalaxy[]> {
  const { data, error } = await supabase
    .from("profiles")
    .select("id, username, galaxy_name, stories!author_id(prompt:prompts(theme))")
    .neq("id", myId);
  if (error) throw new Error(`Couldn't load galaxies: ${error.message}`);
  return (data ?? [])
    .map((row) => {
      const stories = (row.stories as unknown as { prompt: { theme: Theme } | null }[] | null) ?? [];
      const themeCounts: Partial<Record<Theme, number>> = {};
      for (const s of stories) {
        if (s.prompt) themeCounts[s.prompt.theme] = (themeCounts[s.prompt.theme] ?? 0) + 1;
      }
      return {
        id: row.id as string,
        username: row.username as string,
        galaxy_name: (row.galaxy_name as string | null) ?? null,
        storyCount: stories.length,
        themeCounts,
      };
    })
    .filter((g) => g.storyCount > 0);
}

/** The galaxy's name if they've set one, otherwise their username. */
export function galaxyDisplayName(p: { username: string; galaxy_name: string | null }) {
  return p.galaxy_name?.trim() || `@${p.username}`;
}

/** A person's Galaxy: their profile plus their stories as stars. */
export type Galaxy = { profile: Profile; stories: SkyStory[] };

/** Loads someone's Galaxy, or null if they don't exist. */
export async function getGalaxy(userId: string): Promise<Galaxy | null> {
  const [{ data: profile, error }, stories] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", userId).maybeSingle(),
    getSkyStories(userId),
  ]);
  if (error) throw new Error(`Couldn't load this galaxy: ${error.message}`);
  return profile ? { profile, stories } : null;
}
