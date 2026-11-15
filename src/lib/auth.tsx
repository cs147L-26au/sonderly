import type { Session } from "@supabase/supabase-js";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

import { supabase } from "./supabase";

type AuthState = {
  /** The signed-in user's session, or null when logged out. */
  session: Session | null;
  /** True until the saved session (if any) has been read from the phone. */
  isLoading: boolean;
};

const AuthContext = createContext<AuthState>({ session: null, isLoading: true });

/**
 * Keeps track of who is signed in, for the whole app.
 *
 * - On launch, reads the session saved on the phone (instant, no network),
 *   so returning users go straight to the tabs.
 * - Supabase then checks and refreshes that session in the background. If
 *   it's no longer valid (expired, account deleted), `session` becomes null
 *   and the app switches back to the login screen.
 * - Logging in, signing up and logging out update `session` automatically.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ session: null, isLoading: true });

  useEffect(() => {
    let mounted = true;

    supabase.auth.getSession().then(({ data }) => {
      if (mounted) setState({ session: data.session, isLoading: false });
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (mounted) setState({ session, isLoading: false });
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  return <AuthContext.Provider value={state}>{children}</AuthContext.Provider>;
}

/** The current session. `session.user.id` is the signed-in user's id. */
export function useAuth(): AuthState {
  return useContext(AuthContext);
}

/** The signed-in user's id. Only use inside screens that require being logged in. */
export function useUserId(): string {
  const { session } = useAuth();
  if (!session) throw new Error("useUserId() was used on a screen that doesn't require login.");
  return session.user.id;
}
