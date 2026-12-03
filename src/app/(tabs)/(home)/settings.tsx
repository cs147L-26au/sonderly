import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, View } from "react-native";

import { Breadcrumbs } from "../../../components/Breadcrumbs";
import { useDialog, type Dialogs } from "../../../components/Dialog";
import { IconButton } from "../../../components/IconButton";
import { BackIcon, ForwardIcon } from "../../../components/icons";
import { ScreenHeader } from "../../../components/ScreenHeader";
import { SkyBackground } from "../../../components/SkyBackground";
import { colors } from "../../../constants/colors";
import { languageName } from "../../../constants/languages";
import { iconSize, minTouchTarget, radius, spacing } from "../../../constants/spacing";
import { fonts, typography } from "../../../constants/typography";
import { logOut } from "../../../data/auth";
import { getMyProfile } from "../../../data/profiles";
import { getUserPreferences } from "../../../data/userPreferences";
import { useUserId } from "../../../lib/auth";
import { useTour, type TourName } from "../../../lib/tour";

function SettingsRow({ label, value, onPress, action = false, busy = false }: {
  label: string;
  value?: string;
  onPress?: () => void;
  action?: boolean;
  busy?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      disabled={!onPress || busy}
      accessibilityState={{ disabled: !onPress || busy, busy }}
      accessibilityLabel={value ? `${label}, ${value}` : label}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.xs,
        minHeight: minTouchTarget,
        backgroundColor: colors.card,
        borderRadius: radius.md,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.sm,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Text style={[typography.bodySmall, { fontFamily: fonts.medium, flex: 1, color: action && onPress ? colors.blush : typography.bodySmall.color }]}>{label}</Text>
      {busy || value === "Loading…" ? (
        <ActivityIndicator size="small" color={colors.daffodil} />
      ) : value ? (
        <Text numberOfLines={2} style={[typography.caption, { color: colors.mutedText, maxWidth: "40%", textAlign: "right" }]}>
          {value}
        </Text>
      ) : null}
      {!action && <ForwardIcon size={iconSize.sm} color={colors.mutedText} accessibilityElementsHidden importantForAccessibility="no" />}
    </Pressable>
  );
}

export default function SettingsScreen() {
  const router = useRouter();
  const userId = useUserId();
  const { startTour } = useTour();
  const dialog = useDialog();
  const [loggingOut, setLoggingOut] = useState(false);
  const logoutPending = useRef(false);

  const confirmLogout = () => {
    if (logoutPending.current) return;
    Alert.alert("Log out of Sonderly?", undefined, [
      { text: "Cancel", style: "cancel" },
      { text: "Log out", style: "destructive", onPress: async () => {
        if (logoutPending.current) return;
        logoutPending.current = true;
        setLoggingOut(true);
        try {
          await logOut();
        } catch {
          Alert.alert("Couldn't log out", "Please try again.");
        } finally {
          logoutPending.current = false;
          setLoggingOut(false);
        }
      } },
    ]);
  };

  const [username, setUsername] = useState("Loading…");
  const [understood, setUnderstood] = useState("Loading…");
  const [transcript, setTranscript] = useState("Loading…");

  useFocusEffect(
    useCallback(() => {
      let active = true;

      getMyProfile(userId)
        .then((profile) => {
          if (active) setUsername(profile ? `@${profile.username}` : "Not set");
        })
        .catch(() => { if (active) setUsername("Unavailable"); });

      getUserPreferences(userId)
        .then(({ languages_understood, preferred_transcript_language }) => {
          if (!active) return;
          const tags = [...new Set(languages_understood)];
          const names = tags.slice(0, 2).map(languageName).join(", ");
          setUnderstood(tags.length > 2 ? `${names} +${tags.length - 2}` : names || "Not set");
          setTranscript(preferred_transcript_language ? languageName(preferred_transcript_language) : "Not set");
        })
        .catch(() => {
          if (active) {
            setUnderstood("Unavailable");
            setTranscript("Unavailable");
          }
        });

      return () => { active = false; };
    }, [userId]),
  );

  const heading = [typography.caption, { fontFamily: fonts.semiBold, color: colors.blush }];

  return (
    <View style={{ flex: 1, backgroundColor: colors.plum }}>
      <SkyBackground />
      <ScreenHeader
        title="Settings"
        left={<IconButton icon={BackIcon} label="Back" onPress={() => router.back()} />}
      />
      <Breadcrumbs />
      <ScrollView contentContainerStyle={{ padding: spacing.md, paddingBottom: spacing.xxl, gap: spacing.lg }}>
        <View style={{ gap: spacing.xs }}>
          <Text accessibilityRole="header" style={heading}>ACCOUNT</Text>
          <SettingsRow label="Username" value={username} onPress={() => router.push("/(tabs)/(home)/username")} />
        </View>
        <View style={{ gap: spacing.xs }}>
          <Text accessibilityRole="header" style={heading}>LANGUAGE &amp; TRANSCRIPTS</Text>
          <SettingsRow label="Languages you understand" value={understood} onPress={() => router.push("/languages-understood")} />
          <SettingsRow label="Transcript language" value={transcript} onPress={() => router.push("/transcript-language")} />
        </View>
        <View style={{ gap: spacing.xs }}>
          <Text accessibilityRole="header" style={heading}>EXPERIENCE</Text>
          <SettingsRow label="Replay tour" onPress={() => chooseTour(dialog.choose, (choice) => {
            router.dismissAll();
            if (choice.startAt) router.navigate(choice.startAt);
            startTour(choice.tour);
          })} />
        </View>
        <View style={{ gap: spacing.xs }}>
          <Text accessibilityRole="header" style={heading}>ABOUT</Text>
          <SettingsRow label="About Sonderly" onPress={() => router.push("/about-sonderly")} />
          <SettingsRow label="Community Guidelines" onPress={() => router.push("/community-guidelines")} />
          <SettingsRow label="Privacy Policy" onPress={() => router.push("/privacy-policy")} />
        </View>
        <View style={{ gap: spacing.xs }}>
          <Text accessibilityRole="header" style={heading}>ACCOUNT ACTIONS</Text>
          <SettingsRow label={loggingOut ? "Logging out…" : "Log out"} action busy={loggingOut} onPress={confirmLogout} />
          {/* Account deletion requires a server-side Supabase Auth deletion flow. */}
          <View style={{ marginTop: spacing.sm }}>
            <SettingsRow label="Delete account" value="Unavailable" action />
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

type TourChoice = { label: string; tour: TourName; startAt?: "/share" };

const TOUR_CHOICES: TourChoice[] = [
  { label: "Part 1: Getting around", tour: "basics" },
  { label: "Part 2: Sharing a story", tour: "recording", startAt: "/share" },
  { label: "Part 3: Replies", tour: "replies" },
];

/** Asks which part of the tour to replay, then hands the choice to `start` (Part 2 starts on the Share tab). */
async function chooseTour(choose: Dialogs["choose"], start: (choice: TourChoice) => void) {
  const i = await choose({ title: "Replay tour", options: TOUR_CHOICES.map((c) => c.label) });
  const choice = i === null ? undefined : TOUR_CHOICES[i];
  if (choice) start(choice);
}
