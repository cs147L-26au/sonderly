import { useNavigation, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { RefreshIcon } from "../../../components/icons";
import { PrimaryButton } from "../../../components/PrimaryButton";
import { SkyBackground } from "../../../components/SkyBackground";
import { colors } from "../../../constants/colors";
import { iconSize, minTouchTarget, radius, spacing } from "../../../constants/spacing";
import { THEMES, type Theme } from "../../../constants/themes";
import { typography } from "../../../constants/typography";
import { getRandomPrompt, type Prompt } from "../../../data/prompts";
import { TourTarget } from "../../../lib/tour";

const COLUMNS = 3;
const REFRESH_SIZE = 36;

/**
 * Share a story (Journey B), first page: pick a topic and get a prompt.
 * The title and card styling match "Hear a story about..."
 * (src/screens/HearStoryScreen.tsx).
 */
export default function ShareScreen() {
  const insets = useSafeAreaInsets();
  const [theme, setTheme] = useState<Theme | null>(null);
  // undefined = loading, null = the theme has no prompts
  const [prompt, setPrompt] = useState<Prompt | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  // Ignore answers from earlier taps if the user taps again quickly.
  const request = useRef(0);

  const router = useRouter();
  const navigation = useNavigation();

  // Leaving the tab starts the page over, so coming back shows a fresh page.
  // Only the tab: going on to the record page and coming Back keeps your
  // topic and prompt.
  useEffect(() => {
    const tab = navigation.getParent();
    if (!tab) return;
    return tab.addListener("blur", () => {
      request.current++; // drop any prompt still loading
      setTheme(null);
      setPrompt(undefined);
      setError(null);
    });
  }, [navigation]);

  const loadPrompt = (t: Theme, excludeId?: string) => {
    const id = ++request.current;
    setPrompt(undefined);
    setError(null);
    getRandomPrompt(t, excludeId)
      .then((p) => id === request.current && setPrompt(p))
      .catch((e: Error) => id === request.current && setError(e.message));
  };

  const pickTheme = (next: Theme) => {
    if (next === theme) return;
    setTheme(next);
    loadPrompt(next);
  };

  // A different prompt for the same topic.
  const refresh = () => theme && loadPrompt(theme, prompt?.id);
  const canRefresh = theme !== null && prompt !== undefined;

  const rows = [THEMES.slice(0, COLUMNS), THEMES.slice(COLUMNS)];

  return (
    <View style={{ flex: 1, backgroundColor: colors.plum }}>
      <SkyBackground />

      <ScrollView
        contentContainerStyle={{
          paddingTop: insets.top + minTouchTarget + spacing.xs,
          paddingHorizontal: spacing.lg,
          paddingBottom: spacing.xl,
        }}
      >
        <Text style={[typography.header, { textAlign: "center" }]} accessibilityRole="header">
          Share your story
        </Text>

        <Text style={[typography.body, { marginTop: spacing.lg }]}>Pick a topic</Text>
        <TourTarget id="share-topics" style={{ marginTop: spacing.sm }}>
        <View style={{ gap: spacing.sm }} accessibilityRole="radiogroup">
          {rows.map((row, i) => (
            <View key={i} style={{ flexDirection: "row", gap: spacing.sm }}>
              {row.map((t) => (
                <TopicTile key={t.id} label={t.label} selected={t.id === theme} onPress={() => pickTheme(t.id)} />
              ))}
            </View>
          ))}
        </View>
        </TourTarget>

        <Text style={[typography.body, { marginTop: spacing.lg }]}>Your prompt is:</Text>
        <TourTarget id="share-prompt" style={{ marginTop: spacing.sm }}>
        <View
          style={{
            minHeight: 120,
            justifyContent: "center",
            backgroundColor: colors.card,
            borderRadius: radius.md,
            paddingHorizontal: spacing.md,
            paddingTop: spacing.lg,
            // Room for the refresh button so long prompts don't run under it.
            paddingBottom: REFRESH_SIZE + spacing.sm,
          }}
        >
          {theme === null ? (
            <Text style={[typography.body, { opacity: 0.8 }]}>Pick a topic to get a prompt.</Text>
          ) : error ? (
            <Text style={typography.body}>{error}</Text>
          ) : prompt === undefined ? (
            <ActivityIndicator color={colors.daffodil} />
          ) : prompt === null ? (
            <Text style={typography.body}>There aren't any prompts for this topic yet.</Text>
          ) : (
            <Text style={typography.body} accessibilityLiveRegion="polite">
              {prompt.question}
            </Text>
          )}

          <Pressable
            onPress={refresh}
            disabled={!canRefresh}
            accessibilityRole="button"
            accessibilityLabel="Get a different prompt"
            accessibilityState={{ disabled: !canRefresh }}
            hitSlop={(minTouchTarget - REFRESH_SIZE) / 2}
            style={({ pressed }) => ({
              position: "absolute",
              right: spacing.sm,
              bottom: spacing.sm,
              width: REFRESH_SIZE,
              height: REFRESH_SIZE,
              borderRadius: radius.full,
              backgroundColor: colors.blush,
              alignItems: "center",
              justifyContent: "center",
              opacity: !canRefresh ? 0.5 : pressed ? 0.7 : 1,
            })}
          >
            <RefreshIcon size={iconSize.sm} color={colors.white} />
          </Pressable>
        </View>
        </TourTarget>

        {/* Only once there's a prompt to answer. */}
        {prompt && !error && (
          <TourTarget id="share-continue" style={{ marginTop: spacing.lg }}>
            <PrimaryButton
              label="Continue"
              color={colors.blush}
              textColor={colors.white}
              onPress={() =>
                router.push({
                  pathname: "/share/record",
                  params: { promptId: prompt.id, theme: prompt.theme, question: prompt.question },
                })
              }
            />
          </TourTarget>
        )}
      </ScrollView>
    </View>
  );
}

/** A square topic button. The selected one is inverted: white with plum text. */
function TopicTile({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      style={({ pressed }) => ({
        flex: 1,
        aspectRatio: 1,
        alignItems: "center",
        justifyContent: "center",
        padding: spacing.xxs,
        backgroundColor: selected ? colors.white : colors.card,
        borderRadius: radius.md,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Text
        style={[typography.button, { color: selected ? colors.plum : colors.white }]}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {label}
      </Text>
    </Pressable>
  );
}
