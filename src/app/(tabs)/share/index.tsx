import { useNavigation, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { RefreshIcon } from "../../../components/icons";
import { PrimaryButton } from "../../../components/PrimaryButton";
import { SkyBackground } from "../../../components/SkyBackground";
import { colors } from "../../../constants/colors";
import { iconSize, minTouchTarget, radius, spacing } from "../../../constants/spacing";
import { OTHER_THEME, THEMES, type Theme } from "../../../constants/themes";
import { typography } from "../../../constants/typography";
import { getRandomPrompt, type Prompt } from "../../../data/prompts";
import { MAX_PROMPT_LENGTH, MIN_PROMPT_LENGTH } from "../../../data/stories";
import { TourTarget } from "../../../lib/tour";

const COLUMNS = 3;
const REFRESH_SIZE = 36;

/**
 * Share a story (Journey B), first page: pick a topic and get a prompt.
 * The title and card styling match "Hear a story about..."
 * (src/screens/HearStoryScreen.tsx).
 *
 * "Write my own prompt" under the prompt card turns the card into a text box
 * for your own question (5 to 200 characters). Then the topic is optional:
 * tap the picked topic again to unpick it, and with none the story is filed
 * under Other. "Use a suggested prompt" goes back to ours. Your prompt is
 * saved only when you share the story, and others can answer it too.
 */
export default function ShareScreen() {
  const insets = useSafeAreaInsets();
  const [theme, setTheme] = useState<Theme | null>(null);
  // undefined = loading, null = the theme has no prompts
  const [prompt, setPrompt] = useState<Prompt | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  /** Writing their own prompt instead of using one of ours. */
  const [writing, setWriting] = useState(false);
  const [ownQuestion, setOwnQuestion] = useState("");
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
      setWriting(false);
      setOwnQuestion("");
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
    if (writing) {
      // The topic is optional for your own prompt: tap it again to unpick it.
      // A suggested prompt loads when they switch back.
      request.current++;
      setPrompt(undefined);
      setError(null);
      setTheme(next === theme ? null : next);
      return;
    }
    if (next === theme) return;
    setTheme(next);
    loadPrompt(next);
  };

  const toggleWriting = () => {
    if (writing && theme && prompt === undefined) loadPrompt(theme);
    setWriting(!writing);
  };

  // Spaces tidied the same way they're saved, so the length check matches.
  const ownText = ownQuestion.trim().replace(/\s+/g, " ");
  const ownLength = ownText.length;
  const canContinueOwn = ownLength >= MIN_PROMPT_LENGTH;

  // A different prompt for the same topic.
  const refresh = () => theme && loadPrompt(theme, prompt?.id);
  const canRefresh = theme !== null && prompt !== undefined;

  const rows = [THEMES.slice(0, COLUMNS), THEMES.slice(COLUMNS)];

  return (
    <View style={{ flex: 1, backgroundColor: colors.plum }}>
      <SkyBackground />

      <ScrollView
        keyboardShouldPersistTaps="handled"
        // Keeps the text box and Continue above the keyboard (iOS).
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={{
          paddingTop: insets.top + minTouchTarget + spacing.xs,
          paddingHorizontal: spacing.lg,
          paddingBottom: spacing.xl,
        }}
      >
        <Text style={[typography.header, { textAlign: "center" }]} accessibilityRole="header">
          Share your story
        </Text>

        <Text style={[typography.body, { marginTop: spacing.lg }]}>
          Pick a topic{writing ? " (optional)" : ""}
        </Text>
        {writing && (
          <Text style={[typography.caption, { marginTop: spacing.xxs }]}>
            Leave it blank to file your story under {OTHER_THEME.label}.
          </Text>
        )}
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

        <Text style={[typography.body, { marginTop: spacing.lg }]}>{writing ? "Your own prompt:" : "Your prompt is:"}</Text>
        <TourTarget id="share-prompt" style={{ marginTop: spacing.sm }}>
        {writing ? (
          <View
            style={{
              minHeight: 120,
              backgroundColor: colors.card,
              borderRadius: radius.md,
              paddingHorizontal: spacing.md,
              paddingTop: spacing.md,
              paddingBottom: spacing.sm,
            }}
          >
            <TextInput
              value={ownQuestion}
              onChangeText={setOwnQuestion}
              placeholder="What do you want to talk about?"
              placeholderTextColor={colors.mutedText}
              accessibilityLabel="Your own prompt"
              accessibilityHint={`At least ${MIN_PROMPT_LENGTH} characters`}
              multiline
              autoFocus
              maxLength={MAX_PROMPT_LENGTH}
              style={[typography.body, { minHeight: 72, paddingTop: 0, textAlignVertical: "top" }]}
            />
            <Text style={[typography.caption, { alignSelf: "flex-end" }]} accessibilityElementsHidden>
              {ownQuestion.length}/{MAX_PROMPT_LENGTH}
            </Text>
          </View>
        ) : (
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
        )}
        </TourTarget>

        <Pressable
          onPress={toggleWriting}
          accessibilityRole="button"
          hitSlop={spacing.sm}
          style={({ pressed }) => ({ alignSelf: "flex-start", marginTop: spacing.sm, opacity: pressed ? 0.7 : 1 })}
        >
          <Text style={[typography.button, { color: colors.blush }]}>
            {writing ? "Use a suggested prompt" : "Write my own prompt"}
          </Text>
        </Pressable>

        {writing && (
          <TourTarget id="share-continue" style={{ marginTop: spacing.lg }}>
            <PrimaryButton
              label="Continue"
              color={colors.blush}
              textColor={colors.white}
              disabled={!canContinueOwn}
              onPress={() =>
                router.push({
                  pathname: "/share/record",
                  // No promptId: it's saved when the story is shared.
                  params: { theme: theme ?? OTHER_THEME.id, question: ownText },
                })
              }
            />
          </TourTarget>
        )}
        {writing && ownLength > 0 && !canContinueOwn && (
          <Text style={[typography.caption, { marginTop: spacing.xs, textAlign: "center" }]}>
            Add {MIN_PROMPT_LENGTH - ownLength} more {MIN_PROMPT_LENGTH - ownLength === 1 ? "character" : "characters"}.
          </Text>
        )}

        {/* Only once there's a prompt to answer. */}
        {!writing && prompt && !error && (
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
