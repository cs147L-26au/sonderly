/**
 * Reply to a story, opened from the Comment button on the story page. Used by
 * both tabs' reply routes (Your Stories and Explore).
 *
 * Laid out like the story page, with the same buttons (src/components/
 * ControlButtons.tsx) in the same places: prompt card at the top, the star
 * (with the story's photos orbiting it, if it has any) in the middle, the
 * Transcript / Notes action row, a timer or progress line,
 * then the pink Record button (same size and spot as Play), with Record again
 * on its left once there's a recording and Send (a check mark) on its right.
 * Writing, Send is in the text box's bottom-right corner.
 *
 * All the buttons are at the bottom of the page: Voice / Write, then
 * Transcript / Notes, then the record controls with Send beside them.
 *
 * - Voice / Write switch. Each keeps its own draft, so
 *   switching back and forth doesn't lose anything. Whichever is showing is
 *   what gets sent.
 * - Voice: tap to record (up to 3 minutes), tap again to stop. The main
 *   button then plays your recording back; Record again is on its left.
 *   Send pops in on the right once you start recording; tapping it while
 *   recording stops and sends in one go.
 * - Transcript swaps the star for the story's transcript, right on the page,
 *   as on the story page. Notes opens a box in the same place. One at a time,
 *   so you can read the story or your notes while you record. Notes' expand
 *   button makes it take the whole page except the record controls and Send.
 *   While typing, the buttons around the text hide to leave room for the
 *   keyboard.
 * - Notes are for jotting down what to say. They stay on the phone: they're
 *   never sent or saved, and they're gone when you leave.
 */
import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioPlayer,
  useAudioPlayerStatus,
  useAudioRecorder,
  useAudioRecorderState,
} from "expo-audio";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import {
  ActivityIndicator,
  Alert,
  Animated,
  Keyboard,
  KeyboardAvoidingView,
  LayoutAnimation,
  Linking,
  Platform,
  Pressable,
  Text,
  TextInput,
  View,
} from "react-native";

import {
  controlSize,
  MainButton,
  PillButton,
  RoundButton,
  RoundButtonSpacer,
} from "../components/ControlButtons";
import { IconButton } from "../components/IconButton";
import { OrbitingPhotos } from "../components/OrbitingPhotos";
import {
  BackIcon,
  CheckIcon,
  LockIcon,
  MicIcon,
  NotesIcon,
  PauseIcon,
  PlayIcon,
  StarIcon,
  StopRecordingIcon,
  TranscriptIcon,
  TrashIcon,
  WriteIcon,
  type LucideIcon,
} from "../components/icons";
import { ScreenHeader } from "../components/ScreenHeader";
import { SkyBackground } from "../components/SkyBackground";
import { PANEL_CONTENT_PADDING, PanelBox, TranscriptText } from "../components/Transcript";
import { colors } from "../constants/colors";
import { iconSize, radius, spacing } from "../constants/spacing";
import { fonts, typography } from "../constants/typography";
import { MAX_COMMENT_LENGTH, postComment, type CommentKind } from "../data/comments";
import { getStoryDetail, type StoryDetail } from "../data/stories";
import { useUserId } from "../lib/auth";

/** Longest voice reply, in seconds. Well under the 10 MB storage limit. */
const MAX_RECORDING_SECONDS = 3 * 60;
/** The star on its own (no photos), same as on the story page. */
const STAR_SIZE = 160;
/**
 * Space between the record button and the buttons beside it. Tighter than the
 * story page's, so Send sits close to Record.
 */
const REPLY_CONTROL_GAP = spacing.md;
/** The timer / progress line above the record button. */
const STATUS_HEIGHT = 40;
const TRACK = "rgba(255, 255, 255, 0.25)";
/** Placeholder text on the white text boxes. */
const PLACEHOLDER = "rgba(45, 22, 40, 0.45)";

function formatTime(seconds: number) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

type Recording = { uri: string; durationSeconds: number };
/** What's showing in place of the star, if anything. */
type Panel = "transcript" | "notes";

export default function ReplyScreen() {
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
      {story ? (
        <Composer story={story} userId={userId} onDone={() => router.back()} />
      ) : (
        <>
          <ScreenHeader
            title="Reply"
            left={<IconButton icon={BackIcon} label="Back" onPress={() => router.back()} />}
          />
          <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: spacing.xxl }}>
            <SkyBackground />
            {error || story === null ? (
              <Text style={[typography.body, { textAlign: "center" }]}>{error ?? "This story isn't here anymore."}</Text>
            ) : (
              <ActivityIndicator color={colors.daffodil} />
            )}
          </View>
        </>
      )}
    </View>
  );
}

function Composer({ story, userId, onDone }: { story: StoryDetail; userId: string; onDone: () => void }) {
  const [mode, setMode] = useState<CommentKind>("voice");
  const [text, setText] = useState("");
  const [recording, setRecording] = useState<Recording | null>(null);
  const [notes, setNotes] = useState("");
  const [panel, setPanel] = useState<Panel | null>(null);
  const [panelExpanded, setPanelExpanded] = useState(false);
  const [sending, setSending] = useState(false);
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

  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recorderState = useAudioRecorderState(recorder, 200);
  const isRecording = recorderState.isRecording;
  const recordedSeconds = recorderState.durationMillis / 1000;

  const startRecording = async () => {
    try {
      const permission = await requestRecordingPermissionsAsync();
      if (!permission.granted) {
        Alert.alert(
          "Microphone needed",
          "To leave a voice reply, allow microphone access in Settings. You can also write your reply instead.",
          [
            { text: "Not now", style: "cancel" },
            { text: "Open Settings", onPress: () => Linking.openSettings() },
          ],
        );
        return;
      }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
    } catch (e) {
      Alert.alert("Couldn't start recording", e instanceof Error ? e.message : String(e));
    }
  };

  /** Stops recording, keeps the recording, and returns it (null if nothing was saved). */
  const stopRecording = useCallback(async (): Promise<Recording | null> => {
    const seconds = recorder.getStatus().durationMillis / 1000;
    try {
      await recorder.stop();
    } catch {
      // Already stopped.
    }
    // Back to playback mode, so listening back comes out of the speaker.
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => {});
    const finished = recorder.uri ? { uri: recorder.uri, durationSeconds: seconds } : null;
    if (finished) setRecording(finished);
    return finished;
  }, [recorder]);

  // Stop at the time limit.
  useEffect(() => {
    if (isRecording && recordedSeconds >= MAX_RECORDING_SECONDS) stopRecording();
  }, [isRecording, recordedSeconds, stopRecording]);

  // Leaving the page (or covering it) stops a recording in progress.
  useFocusEffect(
    useCallback(
      () => () => {
        try {
          if (recorder.isRecording) stopRecording();
        } catch {
          // The recorder was already released.
        }
      },
      [recorder, stopRecording],
    ),
  );

  const hasDraft = text.trim().length > 0 || recording !== null || isRecording;
  // Voice: you can send mid-recording; Send stops the recording first.
  const canSend = !sending && (mode === "text" ? text.trim().length > 0 : recording !== null || isRecording);

  const leave = () => {
    if (!hasDraft) return onDone();
    Alert.alert("Discard your reply?", "What you've recorded or written won't be sent.", [
      { text: "Keep editing", style: "cancel" },
      {
        text: "Discard",
        style: "destructive",
        onPress: async () => {
          if (isRecording) await stopRecording();
          onDone();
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
          setRecording(null);
          setPreviewPlaying(false);
        },
      },
    ]);

  const send = async () => {
    if (!canSend) return;
    setSending(true);
    try {
      const voiceRecording = mode === "voice" && isRecording ? await stopRecording() : recording;
      if (mode === "voice" && !voiceRecording) throw new Error("Your recording didn't save. Try recording again.");
      await postComment(
        mode === "text"
          ? { storyId: story.id, authorId: userId, kind: "text", body: text }
          : {
              storyId: story.id,
              authorId: userId,
              kind: "voice",
              audioUri: voiceRecording!.uri,
              durationSeconds: voiceRecording!.durationSeconds,
            },
      );
      const ownStory = story.authorId === userId;
      Alert.alert(
        "Reply sent",
        ownStory ? "Your reply was added to your story." : `@${story.authorUsername} will see your reply.`,
        [{ text: "OK", onPress: onDone }],
      );
    } catch (e) {
      Alert.alert("Couldn't send your reply", e instanceof Error ? e.message : String(e));
    } finally {
      setSending(false);
    }
  };

  /** Shows the transcript or notes, switches between them, or goes back to the star. */
  const togglePanel = (next: Panel) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    if (panel === next) {
      setPanel(null);
      setPanelExpanded(false);
      Keyboard.dismiss();
    } else {
      setPanel(next);
    }
  };
  const toggleExpanded = () => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setPanelExpanded((v) => !v);
  };

  // What shows where (top to bottom, same order as the story page):
  //   prompt card - hidden while typing or while Notes is open
  //   middle (flex): the star (voice), the text box (write), and/or the
  //     transcript or Notes
  //   Voice / Write, then the action row: Transcript, Notes - hidden while
  //     typing or while Notes is expanded
  //   voice only: timer / progress line, then the record button row, with
  //     Record again on the left and Send (a check mark) on the right
  const showTop = !keyboardOpen && !panelExpanded;
  // Send: a check mark beside the record button (voice) or in the text box's corner (write).
  const sendButton = <SendButton canSend={canSend} sending={sending} onPress={send} />;
  const panelBox =
    panel === "transcript" ? (
      <View style={{ flex: 1 }}>
        <TranscriptText
          transcript={story.transcript}
          status={story.transcriptStatus}
          // One phrase per line. No highlighting: the story doesn't play here.
          segments={story.transcriptSegments}
        />
      </View>
    ) : panel === "notes" ? (
      <NotesBox
        notes={notes}
        onChange={setNotes}
        expanded={panelExpanded}
        onToggleExpanded={toggleExpanded}
        onClose={() => togglePanel("notes")}
      />
    ) : null;

  return (
    <>
      <ScreenHeader title="Reply" left={<IconButton icon={BackIcon} label="Back" onPress={leave} />} />

      <View style={{ flex: 1 }}>
        <SkyBackground />

        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
          <View style={{ flex: 1, paddingTop: spacing.md, paddingHorizontal: spacing.lg, paddingBottom: spacing.md, gap: spacing.md }}>
            {/* What you're replying to. Notes takes its place when open. */}
            {showTop && panel !== "notes" && (
              <View style={{ backgroundColor: colors.card, borderRadius: radius.md, padding: spacing.md, gap: spacing.xxs }}>
                <Text style={typography.caption}>@{story.authorUsername} answered</Text>
                <Text style={typography.body} numberOfLines={4}>
                  {story.question}
                </Text>
              </View>
            )}

            {/*
              Middle. Voice: the transcript or Notes if one is open, else the
              star and its photos, as on the story page. Write: that and the
              text box share the space equally; Notes expanded takes it all.
            */}
            {panelBox}
            {mode === "voice" && !panel && <StoryStar story={story} active={isRecording || previewPlaying} />}
            {mode === "text" && !panelExpanded && (
              <WriteBox value={text} onChange={setText} editable={!sending} sendButton={sendButton} />
            )}

            {/* All the buttons are at the bottom, within thumb reach. Voice / Write first. */}
            {showTop && <ModeSwitch mode={mode} onChange={setMode} disabled={isRecording || sending} />}

            {/* Action row, in the same place as the story page's */}
            {showTop && (
              <View style={{ flexDirection: "row", gap: spacing.sm }}>
                <PillButton
                  icon={TranscriptIcon}
                  label="Transcript"
                  selected={panel === "transcript"}
                  onPress={() => togglePanel("transcript")}
                  style={{ flex: 1, paddingHorizontal: 0 }}
                />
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

            {mode === "voice" &&
              (recording && !isRecording ? (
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
                  onStart={startRecording}
                  onStop={stopRecording}
                  // Send pops in once you start recording.
                  sendButton={isRecording ? sendButton : undefined}
                  disabled={sending}
                />
              ))}
          </View>
        </KeyboardAvoidingView>
      </View>
    </>
  );
}

/** Voice / Write, as two halves of one pill. */
function ModeSwitch({
  mode,
  onChange,
  disabled,
}: {
  mode: CommentKind;
  onChange: (mode: CommentKind) => void;
  disabled: boolean;
}) {
  const options: { kind: CommentKind; label: string; icon: LucideIcon }[] = [
    { kind: "voice", label: "Voice", icon: MicIcon },
    { kind: "text", label: "Write", icon: WriteIcon },
  ];
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel="Reply with"
      style={{
        flexDirection: "row",
        backgroundColor: colors.card,
        borderRadius: radius.full,
        padding: spacing.xxs,
        opacity: disabled ? 0.5 : 1,
      }}
    >
      {options.map(({ kind, label, icon: Icon }) => {
        const selected = mode === kind;
        return (
          <Pressable
            key={kind}
            onPress={() => onChange(kind)}
            disabled={disabled}
            accessibilityRole="radio"
            accessibilityLabel={label}
            accessibilityState={{ selected, disabled }}
            style={({ pressed }) => ({
              flex: 1,
              height: controlSize.action - spacing.xxs * 2,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: spacing.xs,
              borderRadius: radius.full,
              backgroundColor: selected ? colors.white : "transparent",
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <Icon size={iconSize.md} color={selected ? colors.plum : colors.white} />
            <Text style={[typography.button, { color: selected ? colors.plum : colors.white }]}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function WriteBox({
  value,
  onChange,
  editable,
  sendButton,
}: {
  value: string;
  onChange: (v: string) => void;
  editable: boolean;
  sendButton: ReactNode;
}) {
  const nearLimit = value.length > MAX_COMMENT_LENGTH * 0.8;
  return (
    <View style={{ flex: 1, backgroundColor: colors.white, borderRadius: radius.md, padding: spacing.md }}>
      <TextInput
        value={value}
        onChangeText={onChange}
        editable={editable}
        multiline
        maxLength={MAX_COMMENT_LENGTH}
        placeholder="What did this story bring up for you?"
        placeholderTextColor={PLACEHOLDER}
        accessibilityLabel="Your reply"
        style={{
          flex: 1,
          ...typography.bodySmall,
          color: colors.spaceGray,
          textAlignVertical: "top", // Android
          padding: 0,
        }}
      />
      {/* Character count, and Send in the corner */}
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: spacing.sm, marginTop: spacing.xs }}>
        <Text
          style={[typography.caption, { color: nearLimit ? colors.red : PLACEHOLDER }]}
          accessibilityLabel={`${value.length} of ${MAX_COMMENT_LENGTH} characters`}
        >
          {value.length}/{MAX_COMMENT_LENGTH}
        </Text>
        {sendButton}
      </View>
    </View>
  );
}

/**
 * The middle of a voice reply, same as the story page: the story's photos
 * orbiting its star, or just the star if it has no photos. With photos, the
 * star breathes while you record or play your recording back.
 */
function StoryStar({ story, active }: { story: StoryDetail; active: boolean }) {
  const [side, setSide] = useState(0);
  return (
    <View
      style={{ flex: 1, alignItems: "center", justifyContent: "center" }}
      onLayout={(e) => setSide(Math.min(e.nativeEvent.layout.width, e.nativeEvent.layout.height))}
    >
      {story.photos.length > 0 ? (
        <OrbitingPhotos photos={story.photos} playing={active} />
      ) : (
        side > 0 && (
          // Same size as the story page's star, smaller if the space is short.
          <StarIcon size={Math.min(STAR_SIZE, side)} glow accessibilityElementsHidden importantForAccessibility="no" />
        )
      )}
    </View>
  );
}

/**
 * Send, as a check mark. Dimmed until there's something to send, then yellow
 * so it's clear it's ready; a spinner while sending.
 */
function SendButton({ canSend, sending, onPress }: { canSend: boolean; sending: boolean; onPress: () => void }) {
  const ready = canSend || sending;
  // Pops in when it first appears (e.g. when you start recording).
  const pop = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.spring(pop, { toValue: 1, friction: 6, tension: 140, useNativeDriver: true }).start();
  }, [pop]);

  return (
    <Animated.View style={{ opacity: pop, transform: [{ scale: pop }] }}>
      <RoundButton
        icon={CheckIcon}
        label={sending ? "Sending reply" : "Send reply"}
        onPress={onPress}
        disabled={!ready}
        loading={sending}
        backgroundColor={ready ? colors.daffodil : colors.card}
        color={ready ? colors.plum : colors.white}
      />
    </Animated.View>
  );
}

/**
 * The bottom of a voice reply: a status line (the timer while recording, the
 * progress bar after; none before, to save space), then the main button
 * centered with round buttons either side (Record again, Send).
 */
function ControlsLayout({
  status,
  left,
  main,
  right,
}: {
  /** Leave out for no status line (before recording), to save space. */
  status?: ReactNode;
  left?: ReactNode;
  main: ReactNode;
  right?: ReactNode;
}) {
  return (
    <View>
      {status ? <View style={{ height: STATUS_HEIGHT, justifyContent: "center" }}>{status}</View> : null}
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: REPLY_CONTROL_GAP }}>
        {left ?? <RoundButtonSpacer />}
        {main}
        {right ?? <RoundButtonSpacer />}
      </View>
    </View>
  );
}

type RecorderControlsProps = {
  isRecording: boolean;
  recordedSeconds: number;
  onStart: () => void;
  onStop: () => void;
  /** Leave out to hide Send (before recording starts). */
  sendButton?: ReactNode;
  disabled: boolean;
};

/** Before and during recording: a timer line and the Record / Stop button. */
function RecorderControls({ isRecording, recordedSeconds, onStart, onStop, sendButton, disabled }: RecorderControlsProps) {
  return (
    <ControlsLayout
      right={sendButton}
      status={
        isRecording ? (
          <View
            style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.xs }}
            accessibilityLiveRegion="polite"
            accessibilityLabel={`Recording, ${formatTime(recordedSeconds)} of ${formatTime(MAX_RECORDING_SECONDS)}`}
          >
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.red }} />
            <Text style={[timeText, { opacity: 1 }]}>
              {formatTime(recordedSeconds)} / {formatTime(MAX_RECORDING_SECONDS)}
            </Text>
          </View>
        ) : null
      }
      main={
        <MainButton label={isRecording ? "Stop recording" : "Start recording"} onPress={isRecording ? onStop : onStart} disabled={disabled}>
          {isRecording ? (
            <StopRecordingIcon size={controlSize.mainIcon - 4} color={colors.white} fill={colors.white} />
          ) : (
            <MicIcon size={controlSize.mainIcon} color={colors.white} />
          )}
        </MainButton>
      }
    />
  );
}

type PreviewControlsProps = {
  recording: Recording;
  onDiscard: () => void;
  onPlayingChange: (playing: boolean) => void;
  sendButton: ReactNode;
  disabled: boolean;
};

/** After recording: a progress line, Play / Pause in the main spot, and Record again on the left. */
function PreviewControls({ recording, onDiscard, onPlayingChange, sendButton, disabled }: PreviewControlsProps) {
  const player = useAudioPlayer({ uri: recording.uri });
  const status = useAudioPlayerStatus(player);

  useFocusEffect(useCallback(() => () => player.pause(), [player]));

  useEffect(() => {
    if (status.didJustFinish) {
      player.pause();
      player.seekTo(0);
    }
  }, [status.didJustFinish, player]);

  useEffect(() => onPlayingChange(status.playing), [status.playing, onPlayingChange]);

  const duration = status.duration > 0 ? status.duration : recording.durationSeconds;
  const elapsed = Math.min(status.currentTime, duration);
  const progress = duration > 0 ? elapsed / duration : 0;

  return (
    <ControlsLayout
      status={
        <View
          style={{ gap: spacing.xxs }}
          accessible
          accessibilityLabel={`Your recording, ${formatTime(elapsed)} of ${formatTime(duration)}`}
        >
          <View style={{ height: 4, borderRadius: 2, backgroundColor: TRACK }}>
            <View style={{ width: `${progress * 100}%`, height: 4, borderRadius: 2, backgroundColor: colors.white }} />
          </View>
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
            <Text style={timeText}>{formatTime(elapsed)}</Text>
            <Text style={timeText}>-{formatTime(duration - elapsed)}</Text>
          </View>
        </View>
      }
      left={<RoundButton icon={TrashIcon} label="Delete recording and record again" onPress={onDiscard} disabled={disabled} />}
      right={sendButton}
      main={
        <MainButton
          label={status.playing ? "Pause your recording" : "Play your recording"}
          onPress={() => (status.playing ? player.pause() : player.play())}
          disabled={!status.isLoaded}
        >
          {status.playing ? (
            <PauseIcon size={controlSize.mainIcon} color={colors.white} fill={colors.white} />
          ) : (
            <PlayIcon size={controlSize.mainIcon} color={colors.white} fill={colors.white} style={{ marginLeft: 3 }} />
          )}
        </MainButton>
      }
    />
  );
}

type NotesBoxProps = {
  notes: string;
  onChange: (notes: string) => void;
  expanded: boolean;
  onToggleExpanded: () => void;
  onClose: () => void;
};

/**
 * Notes for what to say, in the same panel as the transcript, so the recorder
 * stays usable underneath. Only on this phone; never sent.
 */
function NotesBox({ notes, onChange, expanded, onToggleExpanded, onClose }: NotesBoxProps) {
  return (
    <PanelBox title="Notes" onClose={onClose} expanded={expanded} onToggleExpanded={onToggleExpanded} style={{ flex: 1 }}>
      <TextInput
        value={notes}
        onChangeText={onChange}
        multiline
        scrollEnabled
        placeholder={"A moment that stuck with me…\nSomething it reminded me of…\nA question I'd ask them…"}
        placeholderTextColor="rgba(255, 255, 255, 0.4)"
        selectionColor={colors.daffodil}
        accessibilityLabel="Your notes"
        accessibilityHint="Only you can see these. They aren't sent with your reply."
        style={{
          flex: 1,
          ...typography.bodySmall,
          fontSize: 18,
          lineHeight: 28,
          ...PANEL_CONTENT_PADDING,
          paddingBottom: spacing.xs,
          textAlignVertical: "top", // Android
        }}
      />
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: spacing.xs,
          paddingLeft: spacing.md,
          paddingBottom: spacing.md,
        }}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <LockIcon size={14} color="rgba(255, 255, 255, 0.75)" />
        <Text style={typography.caption}>Only you can see these. They aren't sent.</Text>
      </View>
    </PanelBox>
  );
}

/** Same as the elapsed / remaining times on the story page. */
const timeText = {
  ...typography.caption,
  fontFamily: fonts.medium,
  lineHeight: 18,
  color: colors.white,
  opacity: 0.8,
  fontVariant: ["tabular-nums" as const],
};
