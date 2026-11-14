import { supabase } from "../lib/supabase";

/** A row in the `profiles` table. Public info only: no email or password. */
export type Profile = {
  id: string;
  username: string;
  bio: string | null;
  galaxy_name: string | null;
  galaxy_description: string | null;
  created_at: string;
};

/** Same rule as the database: 3–20 lowercase letters, numbers, _ or . */
export const USERNAME_PATTERN = /^[a-z0-9_.]{3,20}$/;

/** Returns a message explaining what's wrong with a username, or null if it's fine. */
export function usernameProblem(username: string): string | null {
  if (username.length < 3) return "Use at least 3 characters.";
  if (username.length > 20) return "Use 20 characters or fewer.";
  if (!USERNAME_PATTERN.test(username)) {
    return "Use only lowercase letters, numbers, underscores and periods.";
  }
  return null;
}

/** Loads the signed-in user's profile, or null if they haven't picked a username yet. */
export async function getMyProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", userId)
    .maybeSingle();
  if (error) throw new Error(`Couldn't load your profile: ${error.message}`);
  return data;
}

/** True if nobody has this username yet. */
export async function isUsernameAvailable(username: string): Promise<boolean> {
  const { count, error } = await supabase
    .from("profiles")
    .select("id", { count: "exact", head: true })
    .eq("username", username);
  if (error) throw new Error(`Couldn't check that username: ${error.message}`);
  return count === 0;
}

export class UsernameTakenError extends Error {
  constructor(username: string) {
    super(`@${username} is taken. Try another username.`);
  }
}

/**
 * Creates the signed-in user's profile with the username they picked.
 * Throws UsernameTakenError if someone else got it first.
 */
export async function createProfile(userId: string, username: string): Promise<Profile> {
  const { data, error } = await supabase
    .from("profiles")
    .insert({ id: userId, username })
    .select()
    .single();
  if (error) {
    // 23505 = unique constraint broken: another user has this username.
    if (error.code === "23505") throw new UsernameTakenError(username);
    throw new Error(`Couldn't save your username: ${error.message}`);
  }
  return data;
}

// ---------------------------------------------------------------------------
// For the auth teammate: turning an anonymous account into a real one.
//
// Email and password are stored by Supabase Auth (in auth.users, password
// hashed), never in `profiles`. The user keeps the same id, so their profile,
// stories and everything else stay linked.
//
// Supabase requires two steps for an anonymous account:
//   1. addEmail(email): Supabase emails a confirmation link.
//   2. After they confirm, setPassword(password).
// Once both are done, the user can sign in on another phone with
// supabase.auth.signInWithPassword(), and reset a forgotten password with
// supabase.auth.resetPasswordForEmail().
// ---------------------------------------------------------------------------

/** Step 1: attach an email to the current account. Sends a confirmation email. */
export async function addEmail(email: string): Promise<void> {
  const { error } = await supabase.auth.updateUser({ email });
  if (error) throw new Error(`Couldn't add that email: ${error.message}`);
}

/** Step 2 (after the email is confirmed): set the account's password. */
export async function setPassword(password: string): Promise<void> {
  const { error } = await supabase.auth.updateUser({ password });
  if (error) throw new Error(`Couldn't set your password: ${error.message}`);
}
