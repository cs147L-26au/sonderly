/**
 * The story page, used by both story routes (Your Stories and Explore).
 *
 * Based on Tommy's "Hear a story about..." mock in docs/hear-story-mock.png,
 * with the poster's @username as the header title instead of "Hear a story
 * about...": prompt card, glowing star, Comment / Transcript /
 * Save row, progress bar with elapsed and remaining time, and a pink Play
 * with skip back / forward 10 seconds.
 *
 * Transcript opens a rounded box over the star with the story's transcript.
 * The expand button in its top right grows it to cover everything below the
 * header, play controls included.
 *
 * Photos orbit the star when the story has any; tapping one shows it large.
 *
 * Not wired up yet: saving to the database, hearts. The Comment
 * button does nothing yet, and Save only toggles on screen. The earlier story
 * page, src/screens/StoryScreen.tsx, has these and is kept for reference
 * while they are ported.
 */
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from "expo-audio";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Animated, LayoutAnimation, Pressable, ScrollView, Text, View } from "react-native";

import { IconButton } from "../components/IconButton";
import { OrbitingPhotos } from "../components/OrbitingPhotos";
import { ScreenHeader } from "../components/ScreenHeader";
import {
  BackIcon,
  CloseIcon,
  CollapseIcon,
  CommentIcon,
  ExpandIcon,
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

const CARD = colors.card;
const TRACK = "rgba(255, 255, 255, 0.25)";

const PLAY_SIZE = 64;
const ACTION_SIZE = 52;
const THUMB_SIZE = 14;
/** Space above and below the elapsed / remaining times under the progress bar. */
const TIME_GAP = spacing.xxs;
const PAGE_PADDING_TOP = spacing.md;
const PAGE_PADDING_BOTTOM = spacing.md;
const SCROLLBAR_WIDTH = 4;
const SCROLLBAR_MIN_THUMB = 32;

function formatTime(seconds: number) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

/** "Hear a story about..." (S1-18): opened by tapping a star in any sky. */
export default function HearStoryScreen() {
  const router = useRouter();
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
      {/* Same header as Your Stories, with the poster's username as the title */}
      <ScreenHeader
        title={story ? `@${story.authorUsername}` : ""}
        left={<IconButton icon={BackIcon} label="Back" onPress={() => router.back()} />}
      />

      <View style={{ flex: 1 }}>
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
      </View>
    </View>
  );
}

function Player({ story }: { story: StoryDetail }) {
  const player = useAudioPlayer(story.audioUrl ? { uri: story.audioUrl } : null);
  const status = useAudioPlayerStatus(player);
  const [saved, setSaved] = useState(false);
  const [showTranscript, setShowTranscript] = useState(false);
  const [transcriptExpanded, setTranscriptExpanded] = useState(false);
  // Where the star sits inside the top area, so the transcript box can cover it.
  const [starArea, setStarArea] = useState<{ y: number; height: number } | null>(null);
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

  const openTranscript = (open: boolean) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setShowTranscript(open);
    if (!open) setTranscriptExpanded(false);
  };
  const toggleExpanded = () => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setTranscriptExpanded((v) => !v);
  };

  return (
    <View
      style={{
        flex: 1,
        paddingTop: PAGE_PADDING_TOP,
        paddingHorizontal: spacing.lg,
        paddingBottom: PAGE_PADDING_BOTTOM,
      }}
    >
      {/* Prompt card and star */}
      <View style={{ flex: 1 }}>
        <View
          style={{
            backgroundColor: CARD,
            borderRadius: radius.md,
            paddingHorizontal: spacing.md,
            paddingVertical: spacing.lg,
          }}
        >
          <Text style={typography.body}>{story.question}</Text>
        </View>

        <View
          style={{ flex: 1, alignItems: "center", justifyContent: "center" }}
          onLayout={(e) => setStarArea({ y: e.nativeEvent.layout.y, height: e.nativeEvent.layout.height })}
        >
          {story.photos.length > 0 ? (
            <OrbitingPhotos photos={story.photos} playing={status.playing} />
          ) : (
            <StarIcon size={160} glow accessibilityElementsHidden importantForAccessibility="no" />
          )}
        </View>
      </View>

      {/* Comment and save at the edges, transcript in the middle */}
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          // Matches the space below the bar (times plus their gaps), so the
          // bar's line sits midway between this row and the play button.
          marginBottom: TIME_GAP + timeText.lineHeight + TIME_GAP,
        }}
      >
        <RoundButton icon={CommentIcon} label="Comment" onPress={() => {}} />
        <Pressable
          onPress={() => openTranscript(!showTranscript)}
          accessibilityRole="button"
          accessibilityLabel={showTranscript ? "Hide transcript" : "Transcript"}
          accessibilityState={{ expanded: showTranscript }}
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
        style={{ flexDirection: "row", justifyContent: "space-between", marginTop: TIME_GAP }}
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
          marginTop: TIME_GAP,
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
            <PauseIcon size={28} color={colors.white} fill={colors.white} />
          ) : (
            <PlayIcon size={28} color={colors.white} fill={colors.white} style={{ marginLeft: 3 }} />
          )}
        </Pressable>

        <SkipButton
          icon={SkipForwardIcon}
          label={`Forward ${SKIP_SECONDS} seconds`}
          onPress={() => seek(elapsed + SKIP_SECONDS)}
        />
      </View>

      {/*
        Last, so it draws on top. Normally it covers the star; expanded, it
        covers the whole page below the header, play controls included.
        Absolute positions ignore the page padding, so it's added back here.
      */}
      {showTranscript && (starArea || transcriptExpanded) && (
        <TranscriptBox
          story={story}
          expanded={transcriptExpanded}
          onToggleExpanded={toggleExpanded}
          onClose={() => openTranscript(false)}
          style={
            transcriptExpanded
              ? { top: spacing.md, bottom: PAGE_PADDING_BOTTOM }
              : {
                  top: PAGE_PADDING_TOP + starArea!.y + spacing.md,
                  height: starArea!.height - spacing.md * 2,
                }
          }
        />
      )}
    </View>
  );
}

type TranscriptBoxProps = {
  story: StoryDetail;
  expanded: boolean;
  onToggleExpanded: () => void;
  onClose: () => void;
  style: { top: number; bottom?: number; height?: number };
};

/**
 * The transcript in a rounded box over the star. Expanded, it covers the whole
 * page below the header. The audio keeps playing either way.
 */
function TranscriptBox({ story, expanded, onToggleExpanded, onClose, style }: TranscriptBoxProps) {
  const text =
    story.transcriptStatus === "ready" && story.transcript
      ? story.transcript
      : story.transcriptStatus === "failed"
        ? "A transcript isn't available for this story."
        : "Transcript coming soon.";

  return (
    <View
      style={{
        position: "absolute",
        left: spacing.lg,
        right: spacing.lg,
        ...style,
        backgroundColor: colors.plum,
        borderColor: colors.dusk,
        borderWidth: 1,
        borderRadius: radius.md * 2,
        paddingHorizontal: spacing.xs,
        paddingTop: spacing.xxs,
        overflow: "hidden",
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        <IconButton icon={CloseIcon} label="Close transcript" onPress={onClose} />
        <Text style={[typography.button, { color: colors.white, flex: 1, textAlign: "center" }]} accessibilityRole="header">
          Transcript
        </Text>
        <IconButton
          icon={expanded ? CollapseIcon : ExpandIcon}
          label={expanded ? "Make transcript smaller" : "Make transcript bigger"}
          onPress={onToggleExpanded}
        />
      </View>
      <ScrollingText text={text} />
    </View>
  );
}

/**
 * Scrollable transcript text with a scroll bar that's always visible on the
 * right, so it's obvious there's more to read. The system scroll bar only
 * appears while scrolling on iOS, so this draws its own. It only shows when
 * the text is longer than the box.
 */
function ScrollingText({ text }: { text: string }) {
  const [viewHeight, setViewHeight] = useState(0);
  const [contentHeight, setContentHeight] = useState(0);
  const scrollY = useRef(new Animated.Value(0)).current;

  const scrollable = viewHeight > 0 && contentHeight > viewHeight;
  // The track stops short of the bottom so the box's rounded corner doesn't clip it.
  const trackHeight = Math.max(0, viewHeight - spacing.md);
  const thumbHeight = scrollable
    ? Math.min(trackHeight, Math.max(SCROLLBAR_MIN_THUMB, (trackHeight * viewHeight) / contentHeight))
    : 0;
  const maxScroll = Math.max(1, contentHeight - viewHeight);
  const thumbTravel = Math.max(0, trackHeight - thumbHeight);

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        onLayout={(e) => setViewHeight(e.nativeEvent.layout.height)}
        onContentSizeChange={(_, h) => setContentHeight(h)}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: false })}
        scrollEventThrottle={16}
        contentContainerStyle={{ paddingLeft: spacing.sm, paddingRight: spacing.md, paddingBottom: spacing.md }}
      >
        <Text style={[typography.body, { fontSize: 18, lineHeight: 28 }]}>{text}</Text>
      </ScrollView>

      {scrollable && (
        <View
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={{
            position: "absolute",
            top: 0,
            bottom: spacing.md,
            right: spacing.xxs,
            width: SCROLLBAR_WIDTH,
            borderRadius: SCROLLBAR_WIDTH / 2,
            backgroundColor: TRACK,
          }}
        >
          <Animated.View
            style={{
              height: thumbHeight,
              borderRadius: SCROLLBAR_WIDTH / 2,
              backgroundColor: colors.white,
              transform: [
                {
                  translateY: scrollY.interpolate({
                    inputRange: [0, maxScroll],
                    outputRange: [0, thumbTravel],
                    extrapolate: "clamp",
                  }),
                },
              ],
            }}
          />
        </View>
      )}
    </View>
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
