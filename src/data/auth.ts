import { supabase } from "../lib/supabase";
import { isUsernameAvailable, UsernameTakenError, usernameProblem } from "./profiles";

/**
 * Sign up, log in and log out with email and password (Supabase Auth).
 * Email and password are stored by Supabase Auth, never in our tables.
 * The username is the only name other users see; it lives in `profiles`.
 */

export const MIN_PASSWORD_LENGTH = 8;

/**
 * Explains what's wrong with an email, or returns null if it looks right
 * (name@domain.ending). Supabase does the full check when signing up.
 */
export function emailProblem(rawEmail: string): string | null {
  const email = rawEmail.trim();
  if (email.length === 0) return "Enter your email.";
  if (/\s/.test(email)) return "Remove the space. Emails can't have spaces.";
  const atCount = (email.match(/@/g) ?? []).length;
  if (atCount === 0) return "Add an @, like name@example.com.";
  if (atCount > 1) return "Use only one @.";

  const [name, domain] = email.split("@");
  if (name.length === 0) return "Add your name before the @, like name@example.com.";
  if (domain.length === 0) return "Add the part after the @, like gmail.com.";
  if (!domain.includes(".")) return "Add a dot and ending after the @ part, like gmail.com.";
  if (domain.startsWith(".")) return "Add the domain name between the @ and the dot, like gmail.com.";
  if (domain.endsWith(".")) return "Add the ending after the dot, like .com or .edu.";
  if (domain.includes("..")) return "Remove the extra dot. Two dots can't be next to each other.";
  const ending = domain.split(".").pop() ?? "";
  if (ending.length < 2) return "Finish the ending after the dot, like .com or .edu.";
  return null;
}

export function isValidEmail(email: string): boolean {
  return emailProblem(email) === null;
}

/** Explains what's missing from a password, or returns null if it's long enough. */
export function passwordProblem(password: string): string | null {
  if (password.length >= MIN_PASSWORD_LENGTH) return null;
  const needed = MIN_PASSWORD_LENGTH - password.length;
  return `Add ${needed} more ${needed === 1 ? "character" : "characters"} (${password.length} of ${MIN_PASSWORD_LENGTH}).`;
}

export type SignUpResult =
  | { status: "signedIn" } // email confirmation is off: logged in right away
  | { status: "confirmEmail" }; // email confirmation is on: check inbox first

/**
 * Creates an account and its profile in one step. The database creates the
 * profile from the username (see migrations/…_signup_creates_profile.sql).
 */
export async function signUp(input: {
  email: string;
  password: string;
  username: string;
}): Promise<SignUpResult> {
  const email = input.email.trim();
  const username = input.username.trim().toLowerCase();

  const problem = usernameProblem(username);
  if (problem) throw new Error(problem);
  const emailIssue = emailProblem(email);
  if (emailIssue) throw new Error(emailIssue);
  const passwordIssue = passwordProblem(input.password);
  if (passwordIssue) throw new Error(passwordIssue);
  if (!(await isUsernameAvailable(username))) throw new UsernameTakenError(username);

  const { data, error } = await supabase.auth.signUp({
    email,
    password: input.password,
    options: { data: { username } },
  });
  if (error) {
    // The profile couldn't be created, almost always because someone took the
    // username in the moment between the check above and signing up.
    if (error.message.toLowerCase().includes("database error")) {
      throw new UsernameTakenError(username);
    }
    throw new Error(friendlyAuthError(error.message));
  }
  return data.session ? { status: "signedIn" } : { status: "confirmEmail" };
}

/** Logs in with email and password. The app switches to the tabs automatically. */
export async function logIn(email: string, password: string): Promise<void> {
  const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
  if (error) throw new Error(friendlyAuthError(error.message));
}

/** Logs out on this phone. The app switches back to the login screen automatically. */
export async function logOut(): Promise<void> {
  const { error } = await supabase.auth.signOut();
  if (error) throw new Error(`Couldn't log out: ${error.message}`);
}

/** Turns Supabase's error messages into ones people understand. */
function friendlyAuthError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes("invalid login credentials")) return "That email or password is incorrect.";
  if (m.includes("already registered") || m.includes("already been registered")) {
    return "An account with this email already exists. Log in instead.";
  }
  if (m.includes("email not confirmed")) return "Confirm your email first, then log in.";
  if (m.includes("invalid") && m.includes("email")) return "Enter a valid email address.";
  if (m.includes("password")) return message; // e.g. password too short or too weak
  if (m.includes("rate limit") || m.includes("too many")) {
    return "Too many attempts. Wait a minute and try again.";
  }
  if (m.includes("network")) return "Couldn't reach the server. Check your internet connection.";
  return message;
}
