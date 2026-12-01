/**
 * Record your story (Journey B), opened from Continue on the Share tab's
 * prompt page (src/app/(tabs)/share/index.tsx).
 *
 * The prompt is either an existing one (`promptId`: ours, or someone's from
 * "Answer this prompt") or one the person just wrote on the Share tab (no
 * `promptId`, only `question` and `theme`, which is "other" if they didn't
 * pick a topic). A written prompt is saved only when the story is shared.
 * A story with a brand-new prompt has to be reviewed before others can see
 * it, so sharing one shows "Your story is under review"
 * (src/components/ReviewModal.tsx) instead of "Story shared".
 *
 * Laid out like the reply page (src/screens/ReplyScreen.tsx), with the same
 * recording controls (src/components/VoiceRecorder.tsx): the prompt card at
 * the top, your star in the middle, the Photos / Notes action row, a timer or
 * progress line, then the pink Record button, with Record again on its left
 * once there's a recording and Share (a check mark) on its right.
 *
 * - Voice only: a story is always a recording.
 * - Tap to record (up to 5 minutes). While recording, the main button
 *   pauses and resumes; Finish (a square, on the right) ends the recording.
 *   The main button then plays your recording back, with Record again on
 *   its left and Share (a check mark) on its right. Share asks you to
 *   confirm before posting. It never appears mid-recording, so a stray tap
 *   can't post an unfinished story.
 * - Your star isn't there until you start recording. It appears small and
 *   grows a little every 30 seconds, reaching the usual star size at 1:30
 *   (see starSizeAt). Longer stories keep growing until 2:00.
 * - Every 30 seconds of recording, a short encouraging message fades in under
 *   the star (src/data/recordingMessages.ts), all the way to the end. None
 *   while Photos or Notes covers the star, or while the tour is showing tips.
 * - Photos opens a box in place of the star to add up to 3 photos
 *   (optional). Once it's closed, they orbit your star, as they will on your
 *   story page.
 * - Notes opens a box in place of the star, for jotting down what to say.
 *   The prompt stays visible above it (even while typing) unless you tap
 *   expand, so you can see what you're answering as you write.
 *   They stay on the phone: never shared or saved, gone when you leave.
 */
import * as ImagePicker from "expo-image-picker";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  Alert,
  Animated,
  Easing,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  LayoutAnimation,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";

import { PillButton } from "../components/ControlButtons";
import { IconButton } from "../components/IconButton";
import { BackIcon, CheckIcon, CloseIcon, NotesIcon, StarIcon, UploadPhotoIcon } from "../components/icons";
import { OrbitingPhotos } from "../components/OrbitingPhotos";
import { ScreenHeader } from "../components/ScreenHeader";
import { Breadcrumbs } from "../components/Breadcrumbs";
import { SkyBackground } from "../components/SkyBackground";
import { PanelBox } from "../components/Transcript";
import {
  formatTime,
  NotesBox,
  PreviewControls,
  RecorderControls,
  SendButton,
  useVoiceRecorder,
} from "../components/VoiceRecorder";
import { colors } from "../constants/colors";
import { iconSize, radius, spacing } from "../constants/spacing";
import { themeLabel, type Theme } from "../constants/themes";
import { typography } from "../constants/typography";
import { ReviewModal } from "../components/ReviewModal";
import { pickRecordingMessage } from "../data/recordingMessages";
import { MAX_PHOTOS, postStory, type NewPhoto, type NewStoryPrompt, type StoryPhoto } from "../data/stories";
import { useUserId } from "../lib/auth";
import { TourTarget, useTouring } from "../lib/tour";
import { useReduceMotion } from "../lib/useReduceMotion";

/** Longest story, in seconds. About 5 MB, well under the 50 MB storage limit. */
const MAX_RECORDING_SECONDS = 5 * 60;
/** The usual star size (no photos), same as on the story page. */
const STAR_SIZE = 160;
/** The star grows one step every this many seconds of recording. */
const GROW_EVERY_SECONDS = 30;
/** Size when recording starts, and how much each step adds: 40, 80, 120, 160 at 1:30. */
const STAR_START_SIZE = 40;
const STAR_GROW_STEP = 40;
/**
 * Biggest it gets (200, at 2:00), so long stories still fit on the page.
 * The same with or without photos, so adding photos never shrinks it; any
 * bigger and it would run into the orbiting photos.
 */
const STAR_MAX_SIZE = STAR_SIZE * 1.25;
/** How long each growth step takes to ease in. Slow on purpose. */
const GROW_ANIMATION_MS = 4000;

/** How big the star is after this many seconds of recording. */
function starSizeAt(seconds: number) {
  const steps = Math.floor(seconds / GROW_EVERY_SECONDS);
  return Math.min(STAR_START_SIZE + steps * STAR_GROW_STEP, STAR_MAX_SIZE);
}
const PHOTO_TILE_SIZE = 88;

/** A message appears every this many seconds of recording (as the star grows). */
const MESSAGE_EVERY_SECONDS = GROW_EVERY_SECONDS;
/** How long a message stays, about as long as the star takes to grow. */
const MESSAGE_SHOW_MS = GROW_ANIMATION_MS;
const MESSAGE_FADE_MS = 500;

/** What's showing above or in place of the star, if anything. */
type Panel = "photos" | "notes";

export default function RecordStoryScreen() {
  const router = useRouter();
  const { promptId, theme, question, inspiredBy } = useLocalSearchParams<{
    /** Left out for a prompt the person wrote themselves. */
    promptId?: string;
    theme: Theme;
    question: string;
    /** Set when opened from someone's story: whose story the prompt came from. */
    inspiredBy?: string;
  }>();

  if (!question || !theme) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.plum }}>
        {/* First, so the sky also runs under the top bar. */}
        <SkyBackground />
        <ScreenHeader
          title="Your story"
          left={<IconButton icon={BackIcon} label="Back" onPress={() => router.back()} />}
        />
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: spacing.xxl }}>
          <Text style={[typography.body, { textAlign: "center" }]}>Go back and pick a prompt first.</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.plum }}>
      {/* First, so the sky also runs under the top bar. */}
      <SkyBackground />
      <Composer
        prompt={promptId ? { id: promptId } : { theme, question }}
        theme={theme}
        question={question}
        inspiredBy={inspiredBy}
        onCancel={() => router.back()}
        onShared={() => {
          // Back to a fresh prompt page underneath, then over to your sky.
          router.dismissAll();
          router.navigate("/");
        }}
      />
    </View>
  );
}

type ComposerProps = {
  prompt: NewStoryPrompt;
  theme: Theme;
  question: string;
  inspiredBy?: string;
  onCancel: () => void;
  onShared: () => void;
};

function Composer({ prompt, theme, question, inspiredBy, onCancel, onShared }: ComposerProps) {
  const userId = useUserId();
  const [photos, setPhotos] = useState<NewPhoto[]>([]);
  const [notes, setNotes] = useState("");
  const [panel, setPanel] = useState<Panel | null>(null);
  const [panelExpanded, setPanelExpanded] = useState(false);
  const [sending, setSending] = useState(false);
  /** Shared, but hidden from others until it's approved. */
  const [inReview, setInReview] = useState(false);
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  /** Whether your recording is playing back, so the star can breathe along. */
  const [previewPlaying, setPreviewPlaying] = useState(false);

  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow", () =>
      setKeyboardOpen(true),
    );
    const hide = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide", () =>
      setKeyboardOpen(false),
    );
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  const {
    recording,
    clearRecording,
    isRecording,
    isPaused,
    recordedSeconds,
    startRecording,
    pauseRecording,
    resumeRecording,
    stopRecording,
  } = useVoiceRecorder({
    maxSeconds: MAX_RECORDING_SECONDS,
    permissionMessage: "To record your story, allow microphone access in Settings.",
  });

  const touring = useTouring();
  const message = useRecordingMessage({
    isRecording,
    isPaused,
    recordedSeconds,
    // Nowhere to show it: Photos or Notes is covering the star, or the tour
    // is pointing at the buttons right under it.
    hidden: panel !== null || touring,
  });

  const hasDraft = recording !== null || isRecording || photos.length > 0;
  // Share appears once you've finished recording (not mid-recording), so a
  // stray tap can't post a story you weren't done with.
  const canSend = !sending && recording !== null && !isRecording;

  const leave = () => {
    if (!hasDraft) return onCancel();
    Alert.alert("Discard your story?", "Your recording and photos won't be shared.", [
      { text: "Keep editing", style: "cancel" },
      {
        text: "Discard",
        style: "destructive",
        onPress: async () => {
          if (isRecording) await stopRecording();
          onCancel();
        },
      },
    ]);
  };

  const discardRecording = () =>
    Alert.alert("Record again?", "This deletes the recording you have now.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => {
          clearRecording();
          setPreviewPlaying(false);
        },
      },
    ]);

  /** Asks before posting, with what's about to be shared. */
  const confirmShare = () => {
    if (!canSend || !recording) return;
    const length = formatTime(recording.durationSeconds);
    const withPhotos = photos.length > 0 ? ` and ${photos.length} ${photos.length === 1 ? "photo" : "photos"}` : "";
    Alert.alert(
      "Share your story?",
      `Your ${length} recording${withPhotos} will be posted as a new star in your sky, where others can listen to it.`,
      [
        { text: "Keep editing", style: "cancel" },
        { text: "Share", onPress: send },
      ],
    );
  };

  const send = async () => {
    if (!canSend) return;
    setSending(true);
    try {
      const finished = isRecording ? await stopRecording() : recording;
      if (!finished) throw new Error("Your recording didn't save. Try recording again.");
      const story = await postStory({
        authorId: userId,
        prompt,
        audioUri: finished.uri,
        durationSeconds: finished.durationSeconds,
        photos,
      });
      if (story.review_status !== "approved") setInReview(true);
      else Alert.alert("Story shared", "It's a new star in your sky.", [{ text: "OK", onPress: onShared }]);
    } catch (e) {
      Alert.alert("Couldn't share your story", e instanceof Error ? e.message : String(e));
    } finally {
      setSending(false);
    }
  };

  const addPhotos = async () => {
    const room = MAX_PHOTOS - photos.length;
    if (room <= 0) return;
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsMultipleSelection: room > 1,
        selectionLimit: room,
        quality: 0.8, // also turns HEIC into JPEG on iPhones
      });
      if (result.canceled) return;
      const picked = result.assets.map((a) => ({
        uri: a.uri,
        width: a.width,
        height: a.height,
        mimeType: a.mimeType,
      }));
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
      setPhotos((current) => [...current, ...picked].slice(0, MAX_PHOTOS));
    } catch (e) {
      Alert.alert("Couldn't open your photos", e instanceof Error ? e.message : String(e));
    }
  };

  const removePhoto = (uri: string) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setPhotos((current) => current.filter((p) => p.uri !== uri));
  };

  /** Shows Photos or Notes, switches between them, or goes back to just the star. */
  const togglePanel = (next: Panel) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    if (panel === next) {
      setPanel(null);
      setPanelExpanded(false);
      Keyboard.dismiss();
    } else {
      setPanel(next);
      setPanelExpanded(false);
    }
  };
  const toggleExpanded = () => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setPanelExpanded((v) => !v);
  };

  // What shows where (top to bottom, same order as the reply page):
  //   prompt card - always shown, except while Notes is expanded
  //   middle (flex): the star, or Photos or Notes in place of it. Notes
  //     shrinks to fit the space left under the prompt; expanded, it takes
  //     the prompt's space too.
  //   action row: Photos, Notes - hidden while typing or while Notes is expanded
  //   timer / progress line, then the record button row, with Record again
  //     on the left and Share (a check mark) on the right
  const showPrompt = !panelExpanded;
  const showTop = !keyboardOpen && !panelExpanded;
  const sendButton = (
    <SendButton
      canSend={canSend}
      sending={sending}
      onPress={confirmShare}
      label="Share story"
      sendingLabel="Sharing story"
    />
  );

  return (
    <>
      <ScreenHeader title="Your story" left={<IconButton icon={BackIcon} label="Back" onPress={leave} />} />

      <View style={{ flex: 1 }}>
        {/* With a draft, leave only through Back, which asks before discarding it. */}
        <Breadcrumbs disabled={hasDraft} />

        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
          <View
            style={{
              flex: 1,
              paddingTop: spacing.md,
              paddingHorizontal: spacing.lg,
              paddingBottom: spacing.md,
              gap: spacing.md,
            }}
          >
            {/* What you're answering. Stays above Notes; only expanding Notes covers it. */}
            {showPrompt && (
              <View
                style={{ backgroundColor: colors.card, borderRadius: radius.md, padding: spacing.md, gap: spacing.xxs }}
              >
                <Text style={typography.caption}>
                  Your prompt · {themeLabel(theme)}
                  {inspiredBy ? ` · from @${inspiredBy}'s story` : ""}
                </Text>
                <Text style={typography.body} numberOfLines={4}>
                  {question}
                </Text>
              </View>
            )}

            {/* Middle: Notes or Photos in place of the star, or the star. */}
            {panel === "notes" ? (
              <NotesBox
                notes={notes}
                onChange={setNotes}
                expanded={panelExpanded}
                onToggleExpanded={toggleExpanded}
                onClose={() => togglePanel("notes")}
                placeholder={"Where I was…\nWho was there…\nWhy it still matters to me…"}
                accessibilityHint="Only you can see these. They aren't shared with your story."
              />
            ) : panel === "photos" ? (
              <TourTarget id="record-photos-box" style={{ flex: 1 }}>
                <PhotosBox
                  photos={photos}
                  onAdd={addPhotos}
                  onRemove={removePhoto}
                  onClose={() => togglePanel("photos")}
                  disabled={sending}
                />
              </TourTarget>
            ) : (
              <View style={{ flex: 1 }}>
                <YourStar
                  photos={photos}
                  active={(isRecording && !isPaused) || previewPlaying}
                  // No star before recording; after, it stays the size it reached.
                  recordedSeconds={isRecording ? recordedSeconds : (recording?.durationSeconds ?? null)}
                />
                <RecordingMessage message={message} />
              </View>
            )}

            {/* Action row, in the same place as the reply page's */}
            {showTop && (
              <View style={{ flexDirection: "row", gap: spacing.sm }}>
                <TourTarget id="record-photos" style={{ flex: 1 }}>
                  <PillButton
                    icon={UploadPhotoIcon}
                    label="Photos"
                    selected={panel === "photos"}
                    badge={photos.length > 0}
                    accessibilityLabel={photos.length > 0 ? `Photos, ${photos.length} added` : "Photos"}
                    onPress={() => togglePanel("photos")}
                    style={{ paddingHorizontal: 0 }}
                  />
                </TourTarget>
                <PillButton
                  icon={NotesIcon}
                  label="Notes"
                  selected={panel === "notes"}
                  badge={notes.trim().length > 0}
                  accessibilityLabel={notes.trim() ? "Notes, has notes" : "Notes"}
                  onPress={() => togglePanel("notes")}
                  style={{ flex: 1, paddingHorizontal: 0 }}
                />
              </View>
            )}

            {recording && !isRecording ? (
              <PreviewControls
                key={recording.uri}
                recording={recording}
                onDiscard={discardRecording}
                onPlayingChange={setPreviewPlaying}
                sendButton={sendButton}
                disabled={sending}
              />
            ) : (
              <RecorderControls
                isRecording={isRecording}
                recordedSeconds={recordedSeconds}
                maxSeconds={MAX_RECORDING_SECONDS}
                isPaused={isPaused}
                onStart={startRecording}
                onPause={pauseRecording}
                onResume={resumeRecording}
                onFinish={stopRecording}
                disabled={sending}
              />
            )}
          </View>
        </KeyboardAvoidingView>
      </View>

      <ReviewModal
        visible={inReview}
        onClose={() => {
          setInReview(false);
          onShared();
        }}
      />
    </>
  );
}

type ShownMessage = { text: string; key: number };

/**
 * The encouraging message for right now, or null. A new one comes every
 * MESSAGE_EVERY_SECONDS of recording (pausing holds it back). Steps that
 * pass while `hidden` are skipped, not saved for later. Starts over with
 * each new recording.
 */
function useRecordingMessage({
  isRecording,
  isPaused,
  recordedSeconds,
  hidden,
}: {
  isRecording: boolean;
  isPaused: boolean;
  recordedSeconds: number;
  hidden: boolean;
}): ShownMessage | null {
  const [message, setMessage] = useState<ShownMessage | null>(null);
  const lastStep = useRef(0);
  const used = useRef(new Set<string>());

  const step = isRecording ? Math.floor(recordedSeconds / MESSAGE_EVERY_SECONDS) : 0;
  // None at 5:00: the recording stops by itself then.
  const pastEnd = step * MESSAGE_EVERY_SECONDS >= MAX_RECORDING_SECONDS;

  useEffect(() => {
    if (step === 0) {
      // Not recording, or a new recording just started.
      lastStep.current = 0;
      used.current.clear();
      setMessage(null);
      return;
    }
    if (step <= lastStep.current) return;
    lastStep.current = step;
    if (hidden || isPaused || pastEnd) return;
    const text = pickRecordingMessage(step, used.current);
    used.current.add(text);
    setMessage({ text, key: step });
  }, [step, hidden, isPaused, pastEnd]);

  // Covering the star (or a tip appearing) clears what's showing.
  useEffect(() => {
    if (hidden) setMessage(null);
  }, [hidden]);

  return message;
}

/** Two lines' worth, always kept free under the star so it doesn't move. */
const MESSAGE_HEIGHT = typography.bodySmall.lineHeight * 2;

/**
 * Fades the message in under the star, holds it, then fades it out. Hidden
 * from screen readers: anything they read aloud would end up in the
 * recording. With Reduce Motion on, it appears and disappears without fading.
 */
function RecordingMessage({ message }: { message: ShownMessage | null }) {
  const reduceMotion = useReduceMotion();
  const opacity = useRef(new Animated.Value(0)).current;
  const [text, setText] = useState("");

  useEffect(() => {
    if (!message) {
      opacity.setValue(0);
      return;
    }
    setText(message.text);
    if (reduceMotion) {
      opacity.setValue(1);
      const timer = setTimeout(() => opacity.setValue(0), MESSAGE_SHOW_MS);
      return () => clearTimeout(timer);
    }
    opacity.setValue(0);
    const anim = Animated.sequence([
      Animated.timing(opacity, { toValue: 1, duration: MESSAGE_FADE_MS, useNativeDriver: true }),
      Animated.delay(MESSAGE_SHOW_MS - 2 * MESSAGE_FADE_MS),
      Animated.timing(opacity, { toValue: 0, duration: MESSAGE_FADE_MS, useNativeDriver: true }),
    ]);
    anim.start();
    return () => anim.stop();
  }, [message, reduceMotion, opacity]);

  return (
    <View
      style={{ height: MESSAGE_HEIGHT, justifyContent: "center" }}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Animated.Text style={[typography.bodySmall, { textAlign: "center", opacity }]} numberOfLines={2}>
        {text}
      </Animated.Text>
    </View>
  );
}

type YourStarProps = {
  photos: NewPhoto[];
  active: boolean;
  /** How long the recording is so far, or null before recording (no star). */
  recordedSeconds: number | null;
};

/**
 * Your star, with the photos you've picked orbiting it. It isn't there
 * before you record; then it starts small and slowly grows with your
 * recording (starSizeAt). With photos, it breathes while you record or play
 * your recording back.
 */
function YourStar({ photos, active, recordedSeconds }: YourStarProps) {
  const [side, setSide] = useState(0);
  const size = recordedSeconds === null ? 0 : starSizeAt(recordedSeconds);
  // The star's size compared with the usual one (1 = STAR_SIZE), animated.
  const grow = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(grow, {
      toValue: size / STAR_SIZE,
      // Disappearing (Record again) is quick; growing is slow.
      duration: size === 0 ? 300 : GROW_ANIMATION_MS,
      easing: Easing.inOut(Easing.sin),
      useNativeDriver: true,
    }).start();
  }, [size, grow]);

  const orbiting: StoryPhoto[] = photos.map((p) => ({
    id: p.uri,
    url: p.uri,
    caption: null,
    width: p.width ?? null,
    height: p.height ?? null,
  }));
  return (
    <View
      style={{ flex: 1, alignItems: "center", justifyContent: "center" }}
      onLayout={(e) => setSide(Math.min(e.nativeEvent.layout.width, e.nativeEvent.layout.height))}
    >
      {orbiting.length > 0 ? (
        <OrbitingPhotos photos={orbiting} playing={active} starScale={grow} />
      ) : (
        side > 0 && <GrowingStar grow={grow} drawSize={Math.min(STAR_MAX_SIZE, side)} />
      )}
    </View>
  );
}

/**
 * The star on its own, drawn at its biggest size (or the space available)
 * and scaled down, so it stays sharp as it grows.
 */
function GrowingStar({ grow, drawSize }: { grow: Animated.Value; drawSize: number }) {
  // grow is relative to STAR_SIZE; never bigger than the space.
  const scale = grow.interpolate({
    inputRange: [0, drawSize / STAR_SIZE],
    outputRange: [0, 1],
    extrapolate: "clamp",
  });
  return (
    <Animated.View style={{ transform: [{ scale }] }} pointerEvents="none">
      <StarIcon size={drawSize} glow accessibilityElementsHidden importantForAccessibility="no" />
    </Animated.View>
  );
}

type PhotosBoxProps = {
  photos: NewPhoto[];
  onAdd: () => void;
  onRemove: (uri: string) => void;
  onClose: () => void;
  disabled: boolean;
};

/** Up to 3 optional photos: a thumbnail for each (with remove), then an Add tile while there's room. */
function PhotosBox({ photos, onAdd, onRemove, onClose, disabled }: PhotosBoxProps) {
  return (
    // No photos yet: X in the corner closes the box. Once you've picked some,
    // the X goes away and a Done button appears bottom right, where the app's
    // other confirm buttons are (e.g. Share), so it's clear your photos are kept.
    <PanelBox title="Photos" onClose={onClose} hideClose={photos.length > 0} style={{ flex: 1 }}>
      {/* Fills the star's space, like Notes; the photos sit in the middle of it.
          A ScrollView so that when there's less room (a longer prompt card, a
          small phone), the photos scroll under the title instead of being
          pushed up over it. */}
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{
          flexGrow: 1,
          justifyContent: "center",
          gap: spacing.md,
          // Room for each photo's remove button, which pokes out above it.
          paddingTop: spacing.sm,
          paddingBottom: spacing.xl,
        }}
        showsVerticalScrollIndicator={false}
      >
        <View style={{ flexDirection: "row", justifyContent: "center", gap: spacing.sm }}>
          {photos.map((p, i) => (
            <View key={p.uri}>
              <Image
                source={{ uri: p.uri }}
                style={{ width: PHOTO_TILE_SIZE, height: PHOTO_TILE_SIZE, borderRadius: radius.md }}
                accessibilityLabel={`Photo ${i + 1}`}
              />
              <Pressable
                onPress={() => onRemove(p.uri)}
                disabled={disabled}
                accessibilityRole="button"
                accessibilityLabel={`Remove photo ${i + 1}`}
                hitSlop={10}
                style={({ pressed }) => ({
                  position: "absolute",
                  top: -6,
                  right: -6,
                  width: 24,
                  height: 24,
                  borderRadius: radius.full,
                  backgroundColor: colors.plum,
                  borderWidth: 1,
                  borderColor: colors.white,
                  alignItems: "center",
                  justifyContent: "center",
                  opacity: pressed ? 0.7 : 1,
                })}
              >
                <CloseIcon size={14} color={colors.white} />
              </Pressable>
            </View>
          ))}
          {photos.length < MAX_PHOTOS && (
            <Pressable
              onPress={onAdd}
              disabled={disabled}
              accessibilityRole="button"
              accessibilityLabel="Add photos"
              style={({ pressed }) => ({
                width: PHOTO_TILE_SIZE,
                height: PHOTO_TILE_SIZE,
                borderRadius: radius.md,
                borderWidth: 1,
                borderStyle: "dashed",
                borderColor: "rgba(255, 255, 255, 0.6)",
                alignItems: "center",
                justifyContent: "center",
                opacity: pressed ? 0.7 : 1,
              })}
            >
              <UploadPhotoIcon size={iconSize.md} color={colors.white} />
            </Pressable>
          )}
        </View>
        <Text style={[typography.caption, { textAlign: "center" }]}>
          Optional. Up to {MAX_PHOTOS} photos, shown around your star.
        </Text>
      </ScrollView>
      {photos.length > 0 && (
        <View style={{ alignItems: "flex-end", paddingBottom: spacing.sm }}>
          <TourTarget id="record-photos-done">
            <DoneButton onPress={onClose} label="Done with photos" disabled={disabled} />
          </TourTarget>
        </View>
      )}
    </PanelBox>
  );
}

/**
 * "Done" pill for confirming inside a box. Yellow like the Share check mark,
 * but with a word on it so it isn't mistaken for sharing the story.
 */
function DoneButton({ onPress, label, disabled }: { onPress: () => void; label: string; disabled?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      style={({ pressed }) => ({
        minHeight: 44,
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.xs,
        paddingHorizontal: spacing.md,
        borderRadius: radius.full,
        backgroundColor: colors.daffodil,
        opacity: disabled ? 0.5 : pressed ? 0.7 : 1,
      })}
    >
      <CheckIcon size={iconSize.sm} color={colors.plum} />
      <Text style={[typography.button, { color: colors.plum }]}>Done</Text>
    </Pressable>
  );
}
