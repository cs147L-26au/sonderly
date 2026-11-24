/**
 * The story page, used by both story routes (Your Stories and Explore).
 *
 * Based on Tommy's "Hear a story about..." mock in docs/hear-story-mock.png,
 * with the poster's @username as the header title instead of "Hear a story
 * about...": prompt card, glowing star, Comment / Transcript /
 * Save row, progress bar with elapsed and remaining time, and a pink Play
 * with skip back / forward 10 seconds.
 *
 * Transcript swaps the star (and its photos) for the story's transcript, right
 * on the page; tap it again to bring the star back. Stories transcribed with
 * timings show it like song lyrics: one phrase per line, the line being said
 * highlighted and kept in view, tap a line to play from there.
 *
 * Photos orbit the star when the story has any; tapping one shows it large.
 *
 * Comment opens the reply page (src/screens/ReplyScreen.tsx).
 *
 * Not wired up yet: saving to the database, hearts. Save only toggles on
 * screen. The earlier story
 * page, src/screens/StoryScreen.tsx, has these and is kept for reference
 * while they are ported.
 */
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from "expo-audio";
import { useFocusEffect, useLocalSearchParams, useRouter, useSegments } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, LayoutAnimation, Pressable, Text, View } from "react-native";

import { CONTROL_GAP, controlSize, MainButton, PillButton, RoundButton } from "../components/ControlButtons";
import { IconButton } from "../components/IconButton";
import { OrbitingPhotos } from "../components/OrbitingPhotos";
import { ScreenHeader } from "../components/ScreenHeader";
import {
  BackIcon,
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
import { TranscriptText } from "../components/Transcript";
import { colors } from "../constants/colors";
import { iconSize, minTouchTarget, radius, spacing } from "../constants/spacing";
import { fonts, typography } from "../constants/typography";
import { getStoryDetail, type StoryDetail } from "../data/stories";
import { useUserId } from "../lib/auth";

const SKIP_SECONDS = 10;

const CARD = colors.card;
const TRACK = "rgba(255, 255, 255, 0.25)";

const THUMB_SIZE = 14;
/** Space above and below the elapsed / remaining times under the progress bar. */
const TIME_GAP = spacing.xxs;
const PAGE_PADDING_TOP = spacing.md;
const PAGE_PADDING_BOTTOM = spacing.md;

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
  const router = useRouter();
  const inExplore = useSegments().includes("explore" as never);
  // Frequent updates, so the transcript highlights each line as it starts.
  const player = useAudioPlayer(story.audioUrl ? { uri: story.audioUrl } : null, { updateInterval: 200 });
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

  const openTranscript = (open: boolean) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setShowTranscript(open);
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
      {/* Prompt card, then the star (or the transcript in its place) */}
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

        {showTranscript ? (
          <View style={{ flex: 1, marginTop: spacing.xs }}>
            <TranscriptText
              transcript={story.transcript}
              status={story.transcriptStatus}
              segments={story.transcriptSegments}
              currentTime={elapsed}
              onSeek={(seconds) => {
                // Like lyrics: tapping a line plays from there.
                seek(seconds);
                if (!status.playing && status.isLoaded) player.play();
              }}
            />
          </View>
        ) : (
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
          {story.photos.length > 0 ? (
            <OrbitingPhotos photos={story.photos} playing={status.playing} />
          ) : (
            <StarIcon size={160} glow accessibilityElementsHidden importantForAccessibility="no" />
          )}
        </View>
        )}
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
        <RoundButton
          icon={CommentIcon}
          label="Reply to this story"
          onPress={() =>
            router.push({ pathname: inExplore ? "/explore/reply/[id]" : "/reply/[id]", params: { id: story.id } })
          }
        />
        <PillButton
          icon={TranscriptIcon}
          label="Transcript"
          selected={showTranscript}
          onPress={() => openTranscript(!showTranscript)}
        />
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
          gap: CONTROL_GAP,
          marginTop: TIME_GAP,
        }}
      >
        <SkipButton
          icon={SkipBackIcon}
          label={`Back ${SKIP_SECONDS} seconds`}
          onPress={() => seek(elapsed - SKIP_SECONDS)}
        />

        <MainButton
          label={status.playing ? "Pause story" : "Play story"}
          onPress={togglePlay}
          disabled={!status.isLoaded}
        >
          {status.playing ? (
            <PauseIcon size={controlSize.mainIcon} color={colors.white} fill={colors.white} />
          ) : (
            <PlayIcon size={controlSize.mainIcon} color={colors.white} fill={colors.white} style={{ marginLeft: 3 }} />
          )}
        </MainButton>

        <SkipButton
          icon={SkipForwardIcon}
          label={`Forward ${SKIP_SECONDS} seconds`}
          onPress={() => seek(elapsed + SKIP_SECONDS)}
        />
      </View>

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
