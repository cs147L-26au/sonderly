// Earlier story page, kept for reference. No route uses it; both story routes
// now use HearStoryScreen. Its saving, hearts and photos are still to be
// ported over (the transcript sheet already has been).
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from "expo-audio";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { IconButton } from "../components/IconButton";
import {
  BackIcon,
  CloseIcon,
  LikeIcon,
  PauseIcon,
  PlayIcon,
  SaveIcon,
  TranscriptIcon,
} from "../components/icons";
import { OrbitingPhotos } from "../components/OrbitingPhotos";
import { ScreenHeader } from "../components/ScreenHeader";
import { SkyBackground } from "../components/SkyBackground";
import { colors } from "../constants/colors";
import { iconSize, minTouchTarget, radius, spacing } from "../constants/spacing";
import { themeLabel } from "../constants/themes";
import { fonts, typography } from "../constants/typography";
import { setHeart, setSaved } from "../data/reactions";
import { getStoryDetail, type StoryDetail } from "../data/stories";
import { useUserId } from "../lib/auth";
import { shortDate } from "../lib/dates";
import { useDialog } from "../components/Dialog";

/**
 * The story page, opened by tapping a star (on Your Stories or in a Galaxy).
 * Opens paused. The star sits in the middle with the photos orbiting it.
 *
 * Your own story and someone else's share this page:
 * - someone else's: heart and bookmark buttons
 * - your own: how many hearts it has (no bookmark)
 */
export default function StoryScreen() {
  const router = useRouter();
  const userId = useUserId();
  const { id } = useLocalSearchParams<{ id: string }>();
  // undefined = loading, null = this story doesn't exist anymore
  const [story, setStory] = useState<StoryDetail | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setStory(undefined);
    setError(null);
    getStoryDetail(id, userId)
      .then(setStory)
      .catch((e: Error) => setError(e.message));
  }, [id, userId]);

  if (!story) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.plum }}>
        {/* First, so the sky also runs under the top bar. */}
        <SkyBackground />
        <ScreenHeader
          title="Story"
          left={<IconButton icon={BackIcon} label="Back" onPress={() => router.back()} />}
        />
        <View style={styles.message}>
          {error ? (
            <Text style={[typography.body, { textAlign: "center" }]}>{error}</Text>
          ) : story === null ? (
            <Text style={[typography.body, { textAlign: "center" }]}>This story doesn't exist anymore.</Text>
          ) : (
            <ActivityIndicator color={colors.daffodil} />
          )}
        </View>
      </View>
    );
  }

  return <StoryView story={story} isMine={story.authorId === userId} userId={userId} />;
}

function StoryView({ story, isMine, userId }: { story: StoryDetail; isMine: boolean; userId: string }) {
  const dialog = useDialog();
  const router = useRouter();
  const player = useAudioPlayer(story.audioUrl);
  const status = useAudioPlayerStatus(player);
  const [hearted, setHearted] = useState(story.heartedByMe);
  const [saved, setSavedState] = useState(story.savedByMe);
  const [showTranscript, setShowTranscript] = useState(false);

  // Play even when the phone's silent switch is on.
  useEffect(() => {
    setAudioModeAsync({ playsInSilentMode: true }).catch(() => {});
  }, []);

  // Leaving the page (back, or opening another screen on top) stops the audio.
  useFocusEffect(useCallback(() => () => player.pause(), [player]));

  // When it ends, rewind so Play starts from the beginning.
  useEffect(() => {
    if (status.didJustFinish) player.seekTo(0);
  }, [status.didJustFinish, player]);

  const duration = status.duration > 0 ? status.duration : (story.durationSeconds ?? 0);

  const togglePlay = () => {
    if (status.playing) {
      player.pause();
    } else {
      if (duration > 0 && status.currentTime >= duration - 0.25) player.seekTo(0);
      player.play();
    }
  };

  // Hearts and bookmarks update right away, and undo themselves if saving fails.
  const toggleHeart = () => {
    const next = !hearted;
    setHearted(next);
    setHeart(story.id, userId, next).catch((e: Error) => {
      setHearted(!next);
      dialog.notify("Something went wrong", e.message);
    });
  };
  const toggleSaved = () => {
    const next = !saved;
    setSavedState(next);
    setSaved(story.id, userId, next).catch((e: Error) => {
      setSavedState(!next);
      dialog.notify("Something went wrong", e.message);
    });
  };

  // Your own heart never counts toward your story (you can't heart it).
  const heartCount = story.heartCount - (story.heartedByMe ? 1 : 0) + (hearted ? 1 : 0);

  return (
    <View style={{ flex: 1, backgroundColor: colors.plum }}>
      {/* First, so the sky also runs under the top bar. */}
      <SkyBackground />
      <ScreenHeader
        title={themeLabel(story.theme)}
        left={<IconButton icon={BackIcon} label="Back" onPress={() => router.back()} />}
        right={
          isMine ? undefined : (
            <Pressable
              onPress={toggleSaved}
              accessibilityRole="button"
              accessibilityLabel={saved ? "Remove from saved stories" : "Save story"}
              accessibilityState={{ selected: saved }}
              style={({ pressed }) => [styles.iconButton, { opacity: pressed ? 0.6 : 1 }]}
            >
              <SaveIcon size={iconSize.md} color={colors.white} fill={saved ? colors.white : "none"} />
            </Pressable>
          )
        }
      />

      <View style={{ flex: 1, paddingBottom: spacing.md }}>

        <View style={styles.intro}>
          <Text style={styles.byline}>
            {isMine ? "Your story" : `@${story.authorUsername}`} · {shortDate(story.createdAt)}
          </Text>
          <Text style={[typography.body, { textAlign: "center" }]}>{story.question}</Text>
        </View>

        <OrbitingPhotos photos={story.photos} playing={status.playing} />

        <View style={styles.controls}>
          {story.audioUrl === null && (
            <Text style={[styles.time, { textAlign: "center", fontSize: 14 }]}>
              This story's recording isn't available.
            </Text>
          )}
          <Scrubber
            current={status.currentTime}
            duration={duration}
            onSeek={(seconds) => player.seekTo(seconds)}
          />

          <View style={styles.buttonRow}>
            <Pressable
              onPress={() => setShowTranscript(true)}
              accessibilityRole="button"
              accessibilityLabel="Transcript"
              style={({ pressed }) => [styles.pill, { opacity: pressed ? 0.7 : 1 }]}
            >
              <TranscriptIcon size={iconSize.sm} color={colors.white} />
              <Text style={[typography.button, { color: colors.white }]}>Transcript</Text>
            </Pressable>

            <Pressable
              onPress={togglePlay}
              disabled={!status.isLoaded}
              accessibilityRole="button"
              accessibilityLabel={status.playing ? "Pause" : "Play"}
              accessibilityState={{ disabled: !status.isLoaded }}
              style={({ pressed }) => [styles.playButton, { opacity: !status.isLoaded ? 0.5 : pressed ? 0.8 : 1 }]}
            >
              {!status.isLoaded && story.audioUrl !== null ? (
                <ActivityIndicator color={colors.plum} />
              ) : status.playing ? (
                <PauseIcon size={iconSize.lg} color={colors.plum} fill={colors.plum} />
              ) : (
                <PlayIcon size={iconSize.lg} color={colors.plum} fill={colors.plum} style={{ marginLeft: 3 }} />
              )}
            </Pressable>

            {isMine ? (
              <View
                accessible
                accessibilityLabel={`${heartCount} ${heartCount === 1 ? "heart" : "hearts"}`}
                style={[styles.pill, styles.heartCount]}
              >
                <LikeIcon size={iconSize.sm} color={colors.blush} fill={colors.blush} />
                <Text style={[typography.button, { color: colors.white }]}>{heartCount}</Text>
              </View>
            ) : (
              <View style={styles.pillSlot}>
                <Pressable
                  onPress={toggleHeart}
                  accessibilityRole="button"
                  accessibilityLabel={hearted ? "Remove heart" : "Heart this story"}
                  accessibilityState={{ selected: hearted }}
                  style={({ pressed }) => [styles.iconButton, { opacity: pressed ? 0.6 : 1 }]}
                >
                  <LikeIcon
                    size={iconSize.lg}
                    color={hearted ? colors.blush : colors.white}
                    fill={hearted ? colors.blush : "none"}
                  />
                </Pressable>
              </View>
            )}
          </View>
        </View>
      </View>

      <TranscriptSheet story={story} visible={showTranscript} onClose={() => setShowTranscript(false)} />
    </View>
  );
}

/** Progress bar with times. Tap anywhere on it to jump there. */
function Scrubber({ current, duration, onSeek }: { current: number; duration: number; onSeek: (s: number) => void }) {
  const [width, setWidth] = useState(0);
  const progress = duration > 0 ? Math.min(current / duration, 1) : 0;

  return (
    <View style={{ gap: spacing.xxs }}>
      <Pressable
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        onPress={(e) => width > 0 && duration > 0 && onSeek((e.nativeEvent.locationX / width) * duration)}
        accessibilityRole="adjustable"
        accessibilityLabel="Playback position"
        accessibilityValue={{ text: `${clock(current)} of ${clock(duration)}` }}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={(e) =>
          onSeek(Math.max(0, Math.min(duration, current + (e.nativeEvent.actionName === "increment" ? 10 : -10))))
        }
        hitSlop={{ top: 12, bottom: 12 }}
        style={styles.track}
      >
        <View style={[styles.trackFill, { width: `${progress * 100}%` }]} />
      </Pressable>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <Text style={styles.time}>{clock(current)}</Text>
        <Text style={styles.time}>{clock(duration)}</Text>
      </View>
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
      <Pressable style={styles.sheetBackdrop} onPress={onClose} accessibilityLabel="Close transcript" />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + spacing.md }]}>
        <View style={styles.sheetHeader}>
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

/** 75 -> "1:15" */
function clock(seconds: number) {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

const PLAY_SIZE = 72;

const styles = StyleSheet.create({
  message: { flex: 1, alignItems: "center", justifyContent: "center", padding: spacing.xxl },
  intro: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, gap: spacing.xs, alignItems: "center" },
  byline: { fontFamily: fonts.semiBold, fontSize: 14, color: colors.blush },
  controls: { paddingHorizontal: spacing.lg, gap: spacing.md },
  buttonRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  playButton: {
    width: PLAY_SIZE,
    height: PLAY_SIZE,
    borderRadius: radius.full,
    backgroundColor: colors.daffodil,
    alignItems: "center",
    justifyContent: "center",
  },
  pill: {
    minHeight: minTouchTarget,
    minWidth: 120,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    borderRadius: radius.full,
    backgroundColor: "rgba(255,255,255,0.12)",
  },
  // The heart side matches the transcript pill's width, so Play stays centered.
  pillSlot: { minWidth: 120, alignItems: "center" },
  heartCount: { backgroundColor: "transparent" },
  iconButton: { width: minTouchTarget, height: minTouchTarget, alignItems: "center", justifyContent: "center" },
  track: { height: 4, borderRadius: radius.full, backgroundColor: "rgba(255,255,255,0.25)", overflow: "hidden" },
  trackFill: { height: "100%", backgroundColor: colors.daffodil },
  time: { fontFamily: fonts.medium, fontSize: 12, color: colors.white, opacity: 0.75 },
  sheetBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)" },
  sheet: {
    maxHeight: "70%",
    backgroundColor: colors.plum,
    borderTopLeftRadius: radius.md * 2,
    borderTopRightRadius: radius.md * 2,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
  },
  sheetHeader: { flexDirection: "row", alignItems: "center" },
});
