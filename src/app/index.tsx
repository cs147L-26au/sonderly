import { Redirect } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";

import { colors } from "../constants/colors";
import { spacing } from "../constants/spacing";
import { typography } from "../constants/typography";
import { getMyProfile, type Profile } from "../data/profiles";
import { ensureSignedIn } from "../lib/supabase";

type State =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "needsUsername" }
  | { status: "ready"; profile: Profile };

// Temporary home screen: signs in, then sends new users to pick a username.
export default function HomeScreen() {
  const [state, setState] = useState<State>({ status: "loading" });

  useEffect(() => {
    (async () => {
      try {
        const userId = await ensureSignedIn();
        console.log("Signed in to Supabase as", userId);
        const profile = await getMyProfile(userId);
        setState(profile ? { status: "ready", profile } : { status: "needsUsername" });
      } catch (e) {
        const message = e instanceof Error ? e.message : String(e);
        console.warn(message);
        setState({ status: "error", message });
      }
    })();
  }, []);

  if (state.status === "needsUsername") return <Redirect href="/username" />;

  return (
    <View
      style={{
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        gap: spacing.xs,
        padding: spacing.md,
        backgroundColor: colors.plum,
      }}
    >
      {state.status === "loading" && <ActivityIndicator color={colors.daffodil} />}
      {state.status === "error" && (
        <>
          <Text style={typography.h3}>Not connected</Text>
          <Text style={[typography.body, { textAlign: "center", color: colors.blush }]}>
            {state.message}
          </Text>
        </>
      )}
      {state.status === "ready" && (
        <>
          <Text style={typography.h2}>Welcome, @{state.profile.username}</Text>
          <Text style={[typography.body, { textAlign: "center", color: colors.blush }]}>
            You're signed in. Story screens come next.
          </Text>
        </>
      )}
    </View>
  );
}
