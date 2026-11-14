import { Redirect } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";

import { colors } from "../constants/colors";
import { radius, spacing } from "../constants/spacing";
import { THEMES, type Theme } from "../constants/themes";
import { typography } from "../constants/typography";
import { getMyProfile, type Profile } from "../data/profiles";
import { getRandomPrompt, type Prompt } from "../data/prompts";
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
            Pick a theme to get a prompt.
          </Text>
          <PromptCheck />
        </>
      )}
    </View>
  );
}

// Temporary check for Chunk 2: fetch a random prompt for the chosen theme.
function PromptCheck() {
  const [theme, setTheme] = useState<Theme | null>(null);
  const [prompt, setPrompt] = useState<Prompt | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function load(next: Theme) {
    const excludeId = next === theme ? prompt?.id : undefined;
    setTheme(next);
    setMessage(null);
    try {
      const p = await getRandomPrompt(next, excludeId);
      setPrompt(p);
      if (!p) setMessage("No prompts for this theme yet.");
    } catch (e) {
      setPrompt(null);
      setMessage(e instanceof Error ? e.message : String(e));
    }
  }

  return (
    <View style={{ gap: spacing.md, alignSelf: "stretch", marginTop: spacing.lg }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: spacing.xs }}>
        {THEMES.map((t) => {
          const selected = t.id === theme;
          return (
            <Pressable
              key={t.id}
              onPress={() => load(t.id)}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              style={{
                paddingVertical: spacing.xs,
                paddingHorizontal: spacing.md,
                borderRadius: radius.full,
                backgroundColor: selected ? colors.daffodil : colors.dusk,
              }}
            >
              <Text style={[typography.button, { color: selected ? colors.plum : colors.white }]}>
                {t.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {(prompt || message) && (
        <View style={{ backgroundColor: colors.white, borderRadius: radius.md, padding: spacing.md, gap: spacing.xs }}>
          <Text style={[typography.h3, { color: colors.plum }]}>{prompt?.question ?? message}</Text>
          {prompt && (
            <Text style={[typography.body, { color: colors.dusk }]}>
              Tap the theme again for another question.
            </Text>
          )}
        </View>
      )}
    </View>
  );
}
