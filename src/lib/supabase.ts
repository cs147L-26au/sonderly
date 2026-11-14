import "react-native-url-polyfill/auto";

import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient } from "@supabase/supabase-js";
import { AppState } from "react-native";

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_KEY;

if (!url || !key) {
  throw new Error(
    "Missing Supabase settings. Copy .env.example to .env, fill in the URL and " +
      "publishable key, then restart Expo with `npx expo start --clear`.",
  );
}

/** The one Supabase client for the whole app. */
export const supabase = createClient(url, key, {
  auth: {
    storage: AsyncStorage, // keep the user signed in between app launches
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

// Only refresh the sign-in token while the app is open, as Supabase recommends
// for React Native.
AppState.addEventListener("change", (state) => {
  if (state === "active") supabase.auth.startAutoRefresh();
  else supabase.auth.stopAutoRefresh();
});

/**
 * Makes sure this phone has a user account. The first launch quietly creates
 * an anonymous account (no email or password); later launches reuse it.
 * Returns the user's id.
 */
export async function ensureSignedIn(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  if (data.session) return data.session.user.id;

  const { data: signIn, error } = await supabase.auth.signInAnonymously();
  if (error || !signIn.user) {
    throw new Error(
      `Couldn't sign in: ${error?.message ?? "no user returned"}. ` +
        "Check that anonymous sign-ins are turned on in Supabase " +
        "(Authentication -> Sign In / Providers).",
    );
  }
  return signIn.user.id;
}
