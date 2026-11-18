/**
 * The story page, used by both story routes (Your Stories and Explore).
 *
 * Tommy's "Hear a story about..." layout, based on the mock in
 * docs/hear-story-mock.png: prompt card, glowing star, Comment / Transcript /
 * Save row, progress bar with elapsed and remaining time, and a pink Play
 * with skip back / forward 10 seconds.
 *
 * Transcript opens a sheet with the story's transcript.
 *
 * Not wired up yet: saving to the database, hearts, photos. The Comment
 * button does nothing yet, and Save only toggles on screen. The earlier story
 * page, src/screens/StoryScreen.tsx, has these and is kept for reference
 * while they are ported.
 */
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from "expo-audio";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Modal, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { IconButton } from "../components/IconButton";
import {
  BackIcon,
  CloseIcon,
  CommentIcon,
  PauseIcon,
  PlayIcon,
  SaveIcon,
  SkipBackIcon,
  SkipForwardIcon,
  StarIcon,
  TranscriptIcon,
  type LucideIcon,
} from "../components/icons";
import { SkyBackground } from "../components/SkyBackground";
import { colors } from "../constants/colors";
import { iconSize, minTouchTarget, radius, spacing } from "../constants/spacing";
import { fonts, typography } from "../constants/typography";
import { getStoryDetail, type StoryDetail } from "../data/stories";
import { useUserId } from "../lib/auth";

const SKIP_SECONDS = 10;

// Translucent dusk for the prompt card and the secondary buttons.
const CARD = "rgba(117, 80, 111, 0.75)";
const TRACK = "rgba(255, 255, 255, 0.25)";

const PLAY_SIZE = 80;
const ACTION_SIZE = 52;
const THUMB_SIZE = 14;

function formatTime(seconds: number) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

/** "Hear a story about..." (S1-18): opened by tapping a star in any sky. */
export default function HearStoryScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const userId = useUserId();
  const { id } = useLocalSearchParams<{ id: string }>();
  // undefined = loading, null = the story was deleted
  const [story, setStory] = useState<StoryDetail | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setStory(undefined);
    setError(null);
    getStoryDetail(id, userId)
      .then(setStory)
      .catch((e: Error) => setError(e.message));
  }, [id, userId]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.plum }}>
      <SkyBackground />

      {story ? (
        <Player story={story} />
      ) : (
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: spacing.xxl }}>
          {error || story === null ? (
            <Text style={[typography.body, { textAlign: "center" }]}>{error ?? "This story isn't here anymore."}</Text>
          ) : (
            <ActivityIndicator color={colors.daffodil} />
          )}
        </View>
      )}

      <View style={{ position: "absolute", top: insets.top + spacing.xxs, left: spacing.xs }}>
        <IconButton icon={BackIcon} label="Back" onPress={() => router.back()} />
      </View>
    </View>
  );
}

function Player({ story }: { story: StoryDetail }) {
  const insets = useSafeAreaInsets();
  const player = useAudioPlayer(story.audioUrl ? { uri: story.audioUrl } : null);
  const status = useAudioPlayerStatus(player);
  const [saved, setSaved] = useState(false);
  const [showTranscript, setShowTranscript] = useState(false);
  const [trackWidth, setTrackWidth] = useState(0);

  // Play even when the iPhone's silent switch is on.
  useEffect(() => {
    setAudioModeAsync({ playsInSilentMode: true }).catch(() => {});
  }, []);

  // Leaving the page (back, or opening another screen on top) stops the audio.
  useFocusEffect(useCallback(() => () => player.pause(), [player]));

  // At the end, rewind so Play starts the story over.
  useEffect(() => {
    if (status.didJustFinish) {
      player.pause();
      player.seekTo(0);
    }
  }, [status.didJustFinish, player]);

  // Until the file loads, show the length saved with the story.
  const duration = status.duration > 0 ? status.duration : (story.durationSeconds ?? 0);
  const elapsed = Math.min(status.currentTime, duration);
  const progress = duration > 0 ? elapsed / duration : 0;

  const seek = (seconds: number) => player.seekTo(Math.max(0, Math.min(duration, seconds)));
  const togglePlay = () => (status.playing ? player.pause() : player.play());

  return (
    <View
      style={{
        flex: 1,
        paddingTop: insets.top + minTouchTarget + spacing.xs,
        paddingHorizontal: spacing.lg,
        paddingBottom: spacing.xl,
      }}
    >
      <Text style={[typography.header, { textAlign: "center" }]} accessibilityRole="header">
        Hear a story about...
      </Text>

      <View
        style={{
          marginTop: spacing.lg,
          gap: spacing.xs,
          backgroundColor: CARD,
          borderRadius: radius.md,
          paddingHorizontal: spacing.md,
          paddingVertical: spacing.lg,
        }}
      >
        <Text style={typography.body}>{story.question}</Text>
        <Text style={{ fontFamily: fonts.medium, fontSize: 14, lineHeight: 18, color: colors.white, opacity: 0.8 }}>
          From @{story.authorUsername}
        </Text>
      </View>

      <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
        <StarIcon size={160} glow accessibilityElementsHidden importantForAccessibility="no" />
      </View>

      {/* Comment and save at the edges, transcript in the middle */}
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: spacing.lg,
        }}
      >
        <RoundButton icon={CommentIcon} label="Comment" onPress={() => {}} />
        <Pressable
          onPress={() => setShowTranscript(true)}
          accessibilityRole="button"
          accessibilityLabel="Transcript"
          style={({ pressed }) => ({
            height: ACTION_SIZE,
            flexDirection: "row",
            alignItems: "center",
            gap: spacing.xs,
            paddingHorizontal: spacing.lg,
            borderRadius: radius.full,
            backgroundColor: CARD,
            opacity: pressed ? 0.7 : 1,
          })}
        >
          <TranscriptIcon size={iconSize.md} color={colors.white} />
          <Text style={[typography.button, { color: colors.white }]}>Transcript</Text>
        </Pressable>
        <RoundButton
          icon={SaveIcon}
          label={saved ? "Remove from saved stories" : "Save story"}
          selected={saved}
          color={saved ? colors.blush : colors.white}
          fill={saved ? colors.blush : "none"}
          onPress={() => setSaved((v) => !v)}
        />
      </View>

      {/* Progress bar: tap anywhere on it to jump there */}
      <Pressable
        onLayout={(e) => setTrackWidth(e.nativeEvent.layout.width)}
        onPress={(e) => trackWidth > 0 && seek((e.nativeEvent.locationX / trackWidth) * duration)}
        accessibilityRole="adjustable"
        accessibilityLabel="Story progress"
        accessibilityValue={{ text: `${formatTime(elapsed)} of ${formatTime(duration)}` }}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={(e) =>
          seek(elapsed + (e.nativeEvent.actionName === "increment" ? SKIP_SECONDS : -SKIP_SECONDS))
        }
        hitSlop={{ top: 12, bottom: 12 }}
        style={{ height: THUMB_SIZE, justifyContent: "center" }}
      >
        <View style={{ height: 4, borderRadius: 2, backgroundColor: TRACK }}>
          <View style={{ width: `${progress * 100}%`, height: 4, borderRadius: 2, backgroundColor: colors.white }} />
        </View>
        <View
          style={{
            position: "absolute",
            left: progress * trackWidth - THUMB_SIZE / 2,
            width: THUMB_SIZE,
            height: THUMB_SIZE,
            borderRadius: THUMB_SIZE / 2,
            backgroundColor: colors.white,
          }}
        />
      </Pressable>
      <View
        style={{ flexDirection: "row", justifyContent: "space-between", marginTop: spacing.xs }}
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
      >
        <Text style={timeText}>{formatTime(elapsed)}</Text>
        <Text style={timeText}>-{formatTime(duration - elapsed)}</Text>
      </View>

      {!story.audioUrl && (
        <Text style={[timeText, { textAlign: "center", marginTop: spacing.xs }]}>
          This recording isn't available right now.
        </Text>
      )}

      {/* Transport: play in the middle, skips on either side */}
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: spacing.xl,
          marginTop: spacing.md,
        }}
      >
        <SkipButton
          icon={SkipBackIcon}
          label={`Back ${SKIP_SECONDS} seconds`}
          onPress={() => seek(elapsed - SKIP_SECONDS)}
        />

        <Pressable
          onPress={togglePlay}
          disabled={!status.isLoaded}
          accessibilityRole="button"
          accessibilityLabel={status.playing ? "Pause story" : "Play story"}
          accessibilityState={{ disabled: !status.isLoaded }}
          style={({ pressed }) => ({
            width: PLAY_SIZE,
            height: PLAY_SIZE,
            borderRadius: radius.full,
            backgroundColor: colors.blush,
            alignItems: "center",
            justifyContent: "center",
            opacity: !status.isLoaded ? 0.5 : pressed ? 0.8 : 1,
          })}
        >
          {status.playing ? (
            <PauseIcon size={36} color={colors.white} fill={colors.white} />
          ) : (
            <PlayIcon size={36} color={colors.white} fill={colors.white} style={{ marginLeft: 4 }} />
          )}
        </Pressable>

        <SkipButton
          icon={SkipForwardIcon}
          label={`Forward ${SKIP_SECONDS} seconds`}
          onPress={() => seek(elapsed + SKIP_SECONDS)}
        />
      </View>

      <TranscriptSheet story={story} visible={showTranscript} onClose={() => setShowTranscript(false)} />
    </View>
  );
}

/** The transcript, slid up over the page. The audio keeps playing behind it. */
function TranscriptSheet({ story, visible, onClose }: { story: StoryDetail; visible: boolean; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const text =
    story.transcriptStatus === "ready" && story.transcript
      ? story.transcript
      : story.transcriptStatus === "failed"
        ? "A transcript isn't available for this story."
        : "Transcript coming soon.";

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable
        style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.5)" }}
        onPress={onClose}
        accessibilityLabel="Close transcript"
      />
      <View
        style={{
          maxHeight: "70%",
          backgroundColor: colors.plum,
          borderTopLeftRadius: radius.md * 2,
          borderTopRightRadius: radius.md * 2,
          paddingHorizontal: spacing.lg,
          paddingTop: spacing.sm,
          paddingBottom: insets.bottom + spacing.md,
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center" }}>
          <Text style={[typography.button, { color: colors.white, flex: 1 }]} accessibilityRole="header">
            Transcript
          </Text>
          <IconButton icon={CloseIcon} label="Close transcript" onPress={onClose} />
        </View>
        <ScrollView contentContainerStyle={{ paddingBottom: spacing.md }}>
          <Text style={[typography.body, { fontSize: 18, lineHeight: 28 }]}>{text}</Text>
        </ScrollView>
      </View>
    </Modal>
  );
}

const timeText = {
  fontFamily: fonts.medium,
  fontSize: 14,
  lineHeight: 18,
  color: colors.white,
  opacity: 0.8,
  fontVariant: ["tabular-nums" as const],
};

type RoundButtonProps = {
  icon: LucideIcon;
  label: string;
  onPress: () => void;
  selected?: boolean;
  color?: string;
  fill?: string;
};

/** Icon-only circle for save / comment. */
function RoundButton({ icon: Icon, label, onPress, selected, color = colors.white, fill = "none" }: RoundButtonProps) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={selected === undefined ? undefined : { selected }}
      style={({ pressed }) => ({
        width: ACTION_SIZE,
        height: ACTION_SIZE,
        borderRadius: radius.full,
        backgroundColor: CARD,
        alignItems: "center",
        justifyContent: "center",
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Icon size={iconSize.md} color={color} fill={fill} />
    </Pressable>
  );
}

/** Circular-arrow skip button with the seconds printed in the middle. */
function SkipButton({ icon: Icon, label, onPress }: { icon: LucideIcon; label: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => ({
        width: minTouchTarget + 4,
        height: minTouchTarget + 4,
        alignItems: "center",
        justifyContent: "center",
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <Icon size={iconSize.lg + 4} color={colors.white} strokeWidth={1.75} />
      <Text style={{ position: "absolute", fontFamily: fonts.semiBold, fontSize: 10, color: colors.white }}>
        {SKIP_SECONDS}
      </Text>
    </Pressable>
  );
}
