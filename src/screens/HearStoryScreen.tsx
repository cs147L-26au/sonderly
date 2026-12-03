/**
 * The story page, used by both story routes (Your Stories and Explore).
 *
 * Based on Tommy's "Hear a story about..." mock in docs/hear-story-mock.png,
 * with the poster's @username as the header title instead of "Hear a story
 * about...": prompt card, glowing star, Comment / Transcript /
 * Save row, progress bar with elapsed and remaining time, and a pink Play
 * with skip back / forward 10 seconds.
 *
 * "Answer this prompt" under the prompt card opens the record page
 * (src/screens/RecordStoryScreen.tsx) for the same question, in this tab's
 * stack, so Back comes right back here. On your own story it reads "Answer
 * this prompt again": a new story (a new star) for the same question, while
 * this one stays as it is.
 *
 * Transcript swaps the star (and its photos) for the story's transcript, right
 * on the page; tap it again to bring the star back. Stories transcribed with
 * timings show it like song lyrics: one phrase per line, the line being said
 * highlighted and kept in view, tap a line to play from there.
 *
 * On your own story, Edit above the transcript fixes what the transcription
 * got wrong, or writes one if it failed (src/components/TranscriptEditor.tsx).
 *
 * Photos orbit the star when the story has any; tapping one shows it large.
 *
 * Comment opens the story's comments (src/screens/StoryCommentsScreen.tsx):
 * everyone's comments and their conversations, with Reply to this story at
 * the bottom.
 *
 * Your own story that others can't see yet (it's waiting for review, or
 * wasn't approved) says so in a line above the prompt card.
 *
 * Save adds the story to your Saved Stories (the bookmark on Your Stories).
 *
 * The flag at the top right of someone else's story reports it
 * (src/components/ReportModal.tsx); it's hidden from you after that.
 *
 * Not wired up yet: hearts. The earlier story page,
 * src/screens/StoryScreen.tsx, has them and is kept for reference while
 * they are ported.
 */
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from "expo-audio";
import { useFocusEffect, useLocalSearchParams, useRouter, useSegments } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, LayoutAnimation, Pressable, Text, View } from "react-native";

import { CONTROL_GAP, controlSize, MainButton, PillButton, RoundButton } from "../components/ControlButtons";
import { useDialog } from "../components/Dialog";
import { EditPhotosSheet } from "../components/EditPhotosSheet";
import { IconButton } from "../components/IconButton";
import { OrbitingPhotos } from "../components/OrbitingPhotos";
import { ReportModal } from "../components/ReportModal";
import { ScreenHeader } from "../components/ScreenHeader";
import { ScrubBar } from "../components/ScrubBar";
import { StoryMenu } from "../components/StoryMenu";
import {
  BackIcon,
  MoreIcon,
  CommentIcon,
  MicIcon,
  PauseIcon,
  PlayIcon,
  ReportIcon,
  SaveIcon,
  SkipBackIcon,
  SkipForwardIcon,
  StarIcon,
  TranscriptIcon,
  TrashIcon,
  WriteIcon,
  type LucideIcon,
} from "../components/icons";
import { Breadcrumbs } from "../components/Breadcrumbs";
import { themeLabel } from "../constants/themes";
import { SkyBackground } from "../components/SkyBackground";
import { TranscriptText } from "../components/Transcript";
import { TranscriptEditor } from "../components/TranscriptEditor";
import { colors } from "../constants/colors";
import { iconSize, minTouchTarget, radius, spacing } from "../constants/spacing";
import { fonts, typography } from "../constants/typography";
import { setSaved as saveStory } from "../data/reactions";
import { deleteStory, getStoryDetail, isInReview, updateStoryTranscript, type StoryDetail } from "../data/stories";
import { useUserId } from "../lib/auth";
import { TourTarget } from "../lib/tour";

const SKIP_SECONDS = 10;

const CARD = colors.card;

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

  const [deleting, setDeleting] = useState(false);
  const [reporting, setReporting] = useState(false);
  const isMine = !!story && story.authorId === userId;

  /** Asks twice (menu, then "are you sure"), since deleting can't be undone. */
  const dialog = useDialog();
  const confirmDelete = async () => {
    const ok = await dialog.confirm({
      title: "Delete this story?",
      message: "Your recording, photos and everyone's comments on it will be removed for good. This can't be undone.",
      confirmLabel: "Delete",
    });
    if (!ok || !story) return;
    setDeleting(true);
    try {
      await deleteStory(story.id);
      // Back to the sky it was opened from; its star is gone there.
      router.back();
    } catch (e) {
      setDeleting(false);
      dialog.notify("Couldn't delete this story", e instanceof Error ? e.message : String(e));
    }
  };

  /** The ... menu on your own stories: Edit photos and Delete story. */
  const [menuOpen, setMenuOpen] = useState(false);
  const [editingPhotos, setEditingPhotos] = useState(false);

  /** After saving new photos: reload just the photos, so playback isn't interrupted. */
  const reloadPhotos = () =>
    getStoryDetail(id, userId)
      .then((fresh) => fresh && setStory((old) => (old ? { ...old, photos: fresh.photos } : fresh)))
      .catch((e: Error) => dialog.notify("Couldn't reload your photos", e.message));

  return (
    <View style={{ flex: 1, backgroundColor: colors.plum }}>
      {/* First, so the sky also runs under the top bar. */}
      <SkyBackground />
      {/* Compact bar with the poster's username as the title */}
      <ScreenHeader
        title={story ? `@${story.authorUsername}` : ""}
        // The header says whose story; the breadcrumb says which ("Food story"),
        // so it doesn't repeat the galaxy before it.
        crumb={story ? `${themeLabel(story.theme)} story` : "Story"}
        left={<IconButton icon={BackIcon} label="Back" onPress={() => router.back()} />}
        // Top right, out of the way of Play: the ... menu on your own stories,
        // Report on everyone else's.
        right={
          !story ? undefined : isMine ? (
            deleting ? (
              <ActivityIndicator color={colors.white} accessibilityLabel="Deleting story" />
            ) : (
              <IconButton icon={MoreIcon} label="More options for your story" onPress={() => setMenuOpen(true)} />
            )
          ) : (
            <IconButton icon={ReportIcon} label="Report this story" size={iconSize.sm + 2} onPress={() => setReporting(true)} />
          )
        }
      />
      {story && isMine && (
        <>
          <StoryMenu
            visible={menuOpen}
            onClose={() => setMenuOpen(false)}
            items={[
              // The same pen as Edit transcript.
              { icon: WriteIcon, label: "Edit photos", onPress: () => setEditingPhotos(true) },
              { icon: TrashIcon, label: "Delete story", onPress: confirmDelete, destructive: true },
            ]}
          />
          <EditPhotosSheet
            visible={editingPhotos}
            storyId={story.id}
            authorId={story.authorId}
            photos={story.photos}
            onClose={() => setEditingPhotos(false)}
            onSaved={reloadPhotos}
          />
        </>
      )}
      {story && !isMine && (
        <ReportModal
          visible={reporting}
          target={{ kind: "story", storyId: story.id, authorId: story.authorId, authorUsername: story.authorUsername }}
          onClose={() => setReporting(false)}
          // The story is hidden from you now, so go back to the sky it was opened from.
          onReported={() => router.back()}
        />
      )}

      <View style={{ flex: 1 }}>
        <Breadcrumbs />

        {story ? (
          <Player story={story} />
        ) : (
          <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: spacing.xxl }}>
            {error || story === null ? (
              <Text style={[typography.body, { textAlign: "center" }]}>
                {error ?? "This story isn't here anymore."}
              </Text>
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
  const dialog = useDialog();
  const router = useRouter();
  const inExplore = useSegments().includes("explore" as never);
  // Frequent updates, so the transcript highlights each line as it starts.
  const player = useAudioPlayer(story.audioUrl ? { uri: story.audioUrl } : null, { updateInterval: 200 });
  const status = useAudioPlayerStatus(player);
  const userId = useUserId();
  const isMine = story.authorId === userId;
  const [saved, setSaved] = useState(story.savedByMe);
  const [showTranscript, setShowTranscript] = useState(false);
  /** The transcript as shown: starts as saved, and updates when you fix it. */
  const [transcript, setTranscript] = useState({
    text: story.transcript,
    segments: story.transcriptSegments,
    status: story.transcriptStatus,
  });
  const [editingTranscript, setEditingTranscript] = useState(false);
  // Your own story, once transcription has finished (or failed): you can fix it.
  const canEditTranscript = isMine && transcript.status !== "pending";
  // Anyone's story, your own included. A retired prompt doesn't take new
  // stories, so only offer it for active ones.
  const canAnswerPrompt = story.promptActive;

  // Record your own story for this story's prompt, without leaving this tab.
  const answerPrompt = () => {
    player.pause();
    router.push({
      pathname: inExplore ? "/explore/record" : "/record",
      params: {
        promptId: story.promptId,
        theme: story.theme,
        question: story.question,
        // "from @name's story" on the record page, except for your own.
        ...(isMine ? {} : { inspiredBy: story.authorUsername }),
      },
    });
  };
  /** Where you're dragging the progress bar to, if you are. */
  const [scrubSeconds, setScrubSeconds] = useState<number | null>(null);

  /** Saves or unsaves right away on screen; puts it back if that fails. */
  const toggleSaved = () => {
    const next = !saved;
    setSaved(next);
    saveStory(story.id, userId, next).catch((e: Error) => {
      setSaved(!next);
      dialog.notify("Couldn't update your saved stories", e.message);
    });
  };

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
  // While scrubbing, the times show where your finger is.
  const shownElapsed = scrubSeconds ?? elapsed;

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
        {/* Your story, hidden from others until it's approved. */}
        {isMine && story.reviewStatus !== "approved" && (
          <Text
            style={[typography.caption, { color: colors.daffodil, textAlign: "center", marginBottom: spacing.xs }]}
            accessibilityRole="text"
          >
            {isInReview(story.reviewStatus)
              ? "Under review: only you can see this story"
              : "Not approved: only you can see this story"}
          </Text>
        )}
        <View
          style={{
            backgroundColor: CARD,
            borderRadius: radius.md,
            paddingHorizontal: spacing.md,
            paddingTop: spacing.lg,
            // A little less below when the link sits at the bottom.
            paddingBottom: canAnswerPrompt ? spacing.sm : spacing.lg,
          }}
        >
          <Text style={typography.body}>{story.question}</Text>
          {/* A prompt someone else wrote (not us, not this story's author): give them credit. */}
          {story.promptWriter && story.promptWriter.id !== story.authorId && (
            <Text style={[typography.caption, { marginTop: spacing.xxs }]}>
              Prompt by @{story.promptWriter.username}
            </Text>
          )}
          {/* Answer the same question with a new story of your own. */}
          {canAnswerPrompt && (
            <Pressable
              onPress={answerPrompt}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={
                isMine ? "Answer this prompt again with a new story" : "Answer this prompt with your own story"
              }
              style={({ pressed }) => ({
                alignSelf: "flex-end",
                flexDirection: "row",
                alignItems: "center",
                gap: spacing.xxs,
                paddingVertical: spacing.xxs,
                marginTop: spacing.sm,
                opacity: pressed ? 0.6 : 1,
              })}
            >
              <MicIcon size={iconSize.sm - 4} color={colors.white} />
              <Text style={[typography.caption, { color: colors.white, fontFamily: fonts.medium }]}>
                {isMine ? "Answer this prompt again" : "Answer this prompt"}
              </Text>
            </Pressable>
          )}
        </View>

        {showTranscript ? (
          <View style={{ flex: 1, marginTop: spacing.xs }}>
            {canEditTranscript && (
              <Pressable
                onPress={() => {
                  player.pause();
                  setEditingTranscript(true);
                }}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={transcript.text ? "Edit transcript" : "Write transcript"}
                style={({ pressed }) => ({
                  alignSelf: "flex-end",
                  flexDirection: "row",
                  alignItems: "center",
                  gap: spacing.xxs,
                  paddingVertical: spacing.xxs,
                  opacity: pressed ? 0.6 : 1,
                })}
              >
                <WriteIcon size={iconSize.sm - 4} color={colors.white} />
                <Text style={[typography.caption, { color: colors.white, fontFamily: fonts.medium }]}>
                  {transcript.text ? "Edit" : "Write transcript"}
                </Text>
              </Pressable>
            )}
            <TranscriptText
              transcript={transcript.text}
              status={transcript.status}
              segments={transcript.segments}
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
      <TourTarget
        id="story-actions"
        // Matches the space below the bar (times plus their gaps), so the
        // bar's line sits midway between this row and the play button.
        style={{ marginBottom: TIME_GAP + timeText.lineHeight + TIME_GAP }}
      >
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        {/* Everyone's comments first, then Reply to this story from there. */}
        <RoundButton
          icon={CommentIcon}
          label="Comments"
          onPress={() =>
            router.push({ pathname: inExplore ? "/explore/comments/[id]" : "/comments/[id]", params: { id: story.id } })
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
          onPress={toggleSaved}
        />
      </View>
      </TourTarget>

      {/* Progress bar: tap to jump, or drag to scrub */}
      <ScrubBar
        current={elapsed}
        duration={duration}
        onSeek={seek}
        onScrubChange={setScrubSeconds}
        disabled={!story.audioUrl}
        accessibilityLabel="Story progress"
        step={SKIP_SECONDS}
      />
      <View
        style={{ flexDirection: "row", justifyContent: "space-between", marginTop: TIME_GAP }}
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
      >
        <Text style={timeText}>{formatTime(shownElapsed)}</Text>
        <Text style={timeText}>-{formatTime(duration - shownElapsed)}</Text>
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

        <TourTarget id="story-play">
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
        </TourTarget>

        <SkipButton
          icon={SkipForwardIcon}
          label={`Forward ${SKIP_SECONDS} seconds`}
          onPress={() => seek(elapsed + SKIP_SECONDS)}
        />
      </View>

      {canEditTranscript && (
        <TranscriptEditor
          visible={editingTranscript}
          transcript={transcript.text}
          segments={transcript.segments}
          onClose={() => setEditingTranscript(false)}
          onSave={async (text, segments) => {
            const saved = await updateStoryTranscript(story.id, text, segments);
            setTranscript({ text: saved.transcript, segments: saved.segments, status: "ready" });
          }}
        />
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
