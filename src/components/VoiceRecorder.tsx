/**
 * The recording pieces shared by the reply page (src/screens/ReplyScreen.tsx)
 * and the record-your-story page (src/screens/RecordStoryScreen.tsx), so both
 * look and behave the same:
 *
 * - useVoiceRecorder: asks for the microphone, records up to a time limit,
 *   can pause and resume, and stops when you leave the page.
 * - RecorderControls: before and during recording (the timer, Record /
 *   Pause / Resume, and Finish).
 * - PreviewControls: after recording (progress line, Play / Pause, Record again).
 * - SendButton: the check mark beside the record button.
 * - NotesBox: notes for what to say. Only on this phone; never sent.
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
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Animated, Linking, Text, TextInput, View } from "react-native";

import { colors } from "../constants/colors";
import { spacing } from "../constants/spacing";
import { fonts, typography } from "../constants/typography";
import { controlSize, MainButton, RoundButton, RoundButtonSpacer } from "./ControlButtons";
import { CheckIcon, LockIcon, MicIcon, PauseIcon, PlayIcon, StopRecordingIcon, TrashIcon } from "./icons";
import { ScrubBar } from "./ScrubBar";
import { PANEL_CONTENT_PADDING, PanelBox, ScrollIndicator } from "./Transcript";
import { TourTarget } from "../lib/tour";
import { useDialog } from "./Dialog";

/**
 * Space between the record button and the buttons beside it. Tighter than the
 * story page's, so Send sits close to Record.
 */
const CONTROL_GAP = spacing.md;
/** The timer / progress line above the record button. */
const STATUS_HEIGHT = 40;

export function formatTime(seconds: number) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export type Recording = { uri: string; durationSeconds: number };

type VoiceRecorderOptions = {
  /** Longest recording, in seconds. Recording stops on its own here. */
  maxSeconds: number;
  /** Shown if the microphone isn't allowed, under "Microphone needed". */
  permissionMessage: string;
};

/**
 * Records one voice clip. You can pause and resume while recording; Finish
 * (stopRecording) ends it. Stops at the time limit, and when the page is left
 * or covered. `recording` is the finished clip, kept until you clear it.
 *
 * `isRecording` is true for the whole recording session, including while
 * paused. `isPaused` tells the two apart.
 */
export function useVoiceRecorder({ maxSeconds, permissionMessage }: VoiceRecorderOptions) {
  const dialog = useDialog();
  const [recording, setRecording] = useState<Recording | null>(null);
  const [isPaused, setIsPaused] = useState(false);
  /**
   * Whether a recording session is going (recording or paused). Tracked here
   * the moment you tap, not read from the recorder, which only reports every
   * 200 ms: waiting for it made the controls flicker back to "not recording"
   * for a moment when you started or resumed.
   */
  const [inSession, setInSession] = useState(false);
  // A ref too, so the leave-the-page cleanup sees the latest value.
  const pausedRef = useRef(false);
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recorderState = useAudioRecorderState(recorder, 200);
  const isRecording = inSession;
  const recordedSeconds = recorderState.durationMillis / 1000;

  const setPaused = (paused: boolean) => {
    pausedRef.current = paused;
    setIsPaused(paused);
  };

  /** Pauses without ending the recording. Resume picks up where you left off. */
  const pauseRecording = () => {
    try {
      recorder.pause();
      setPaused(true);
    } catch (e) {
      dialog.notify("Couldn't pause", e instanceof Error ? e.message : String(e));
    }
  };

  const resumeRecording = () => {
    try {
      recorder.record();
      setPaused(false);
    } catch (e) {
      dialog.notify("Couldn't resume recording", e instanceof Error ? e.message : String(e));
    }
  };

  const startRecording = async () => {
    try {
      const permission = await requestRecordingPermissionsAsync();
      if (!permission.granted) {
        dialog
          .confirm({ title: "Microphone needed", message: permissionMessage, confirmLabel: "Open Settings", cancelLabel: "Not now" })
          .then((ok) => {
            if (ok) Linking.openSettings();
          });
        return;
      }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      setPaused(false);
      setInSession(true);
    } catch (e) {
      dialog.notify("Couldn't start recording", e instanceof Error ? e.message : String(e));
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
    pausedRef.current = false;
    setIsPaused(false);
    setInSession(false);
    // Back to playback mode, so listening back comes out of the speaker.
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => {});
    const finished = recorder.uri ? { uri: recorder.uri, durationSeconds: seconds } : null;
    if (finished) setRecording(finished);
    return finished;
  }, [recorder]);

  // Stop at the time limit.
  useEffect(() => {
    if (isRecording && recordedSeconds >= maxSeconds) stopRecording();
  }, [isRecording, recordedSeconds, maxSeconds, stopRecording]);

  // Leaving the page (or covering it) stops a recording in progress.
  useFocusEffect(
    useCallback(
      () => () => {
        try {
          if (recorder.isRecording || pausedRef.current) stopRecording();
        } catch {
          // The recorder was already released.
        }
      },
      [recorder, stopRecording],
    ),
  );

  return {
    recording,
    clearRecording: () => setRecording(null),
    isRecording,
    isPaused,
    recordedSeconds,
    startRecording,
    pauseRecording,
    resumeRecording,
    stopRecording,
  };
}

/**
 * Send, as a check mark. Dimmed until there's something to send, then yellow
 * so it's clear it's ready; a spinner while sending.
 */
export function SendButton({
  canSend,
  sending,
  onPress,
  label,
  sendingLabel,
}: {
  canSend: boolean;
  sending: boolean;
  onPress: () => void;
  /** For screen readers, e.g. "Send reply". */
  label: string;
  /** For screen readers while sending, e.g. "Sending reply". */
  sendingLabel: string;
}) {
  const ready = canSend || sending;
  // Pops in when it first appears (e.g. when you start recording).
  const pop = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.spring(pop, { toValue: 1, friction: 6, tension: 140, useNativeDriver: true }).start();
  }, [pop]);

  return (
    <Animated.View style={{ opacity: pop, transform: [{ scale: pop }] }}>
      {/* Pointed at by the recording tour (src/lib/tour.tsx) */}
      <TourTarget id="record-send">
      <RoundButton
        icon={CheckIcon}
        label={sending ? sendingLabel : label}
        onPress={onPress}
        disabled={!ready}
        loading={sending}
        backgroundColor={ready ? colors.daffodil : colors.card}
        color={ready ? colors.plum : colors.white}
      />
      </TourTarget>
    </Animated.View>
  );
}

/**
 * The bottom of the page: a status line (the timer while recording, the
 * progress bar after; empty before, keeping its space so nothing jumps), then the main button
 * centered with round buttons either side (Record again, Send).
 */
function ControlsLayout({
  status,
  left,
  main,
  right,
}: {
  /** Leave out for no status line. RecorderControls passes an empty one before recording so the buttons don't shift. */
  status?: ReactNode;
  left?: ReactNode;
  main: ReactNode;
  right?: ReactNode;
}) {
  return (
    <View>
      {status ? <View style={{ height: STATUS_HEIGHT, justifyContent: "center" }}>{status}</View> : null}
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: CONTROL_GAP }}>
        {left ?? <RoundButtonSpacer />}
        {main}
        {right ?? <RoundButtonSpacer />}
      </View>
    </View>
  );
}

type RecorderControlsProps = {
  /** True for the whole recording session, including while paused. */
  isRecording: boolean;
  isPaused: boolean;
  recordedSeconds: number;
  maxSeconds: number;
  onStart: () => void;
  onPause: () => void;
  onResume: () => void;
  /** Ends the recording so you can listen back before sending. */
  onFinish: () => void;
  disabled: boolean;
};

/**
 * Before and during recording: a timer line, Record / Pause / Resume in the
 * main spot, and Finish (a square) on the right once you've started.
 *
 * There's deliberately no Send here: you finish first, listen back if you
 * like, then send. That way a stray tap mid-recording can't post anything.
 */
export function RecorderControls({
  isRecording,
  isPaused,
  recordedSeconds,
  maxSeconds,
  onStart,
  onPause,
  onResume,
  onFinish,
  disabled,
}: RecorderControlsProps) {
  const time = `${formatTime(recordedSeconds)} / ${formatTime(maxSeconds)}`;
  return (
    <ControlsLayout
      right={
        isRecording ? (
          <TourTarget id="record-finish">
            <RoundButton icon={StopRecordingIcon} label="Finish recording" onPress={onFinish} disabled={disabled} />
          </TourTarget>
        ) : undefined
      }
      // Before recording, an empty status line keeps its space, so the buttons
      // don't jump up and down when you start.
      status={
        isRecording ? (
          <View
            style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.xs }}
            accessibilityLiveRegion="polite"
            accessibilityLabel={`${isPaused ? "Paused" : "Recording"}, ${formatTime(recordedSeconds)} of ${formatTime(maxSeconds)}`}
          >
            {/* Red dot while recording; a dim one while paused */}
            <View
              style={{
                width: 10,
                height: 10,
                borderRadius: 5,
                backgroundColor: isPaused ? "rgba(255, 255, 255, 0.5)" : colors.red,
              }}
            />
            <Text style={[timeText, { opacity: 1 }]}>{isPaused ? `Paused · ${time}` : time}</Text>
          </View>
        ) : (
          <View />
        )
      }
      main={
        <TourTarget id="record-main">
        <MainButton
          label={!isRecording ? "Start recording" : isPaused ? "Resume recording" : "Pause recording"}
          onPress={!isRecording ? onStart : isPaused ? onResume : onPause}
          disabled={disabled}
        >
          {isRecording && !isPaused ? (
            <PauseIcon size={controlSize.mainIcon} color={colors.white} fill={colors.white} />
          ) : (
            <MicIcon size={controlSize.mainIcon} color={colors.white} />
          )}
        </MainButton>
        </TourTarget>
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

/**
 * After recording: a progress line (tap or drag to scrub), Play / Pause in
 * the main spot, and Record again on the left. Give it `key={recording.uri}` so a new recording starts
 * a fresh player.
 */
export function PreviewControls({ recording, onDiscard, onPlayingChange, sendButton, disabled }: PreviewControlsProps) {
  const player = useAudioPlayer({ uri: recording.uri });
  const status = useAudioPlayerStatus(player);
  /** Where you're dragging the progress line to, if you are. */
  const [scrubSeconds, setScrubSeconds] = useState<number | null>(null);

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
  // While scrubbing, the times show where your finger is.
  const shown = scrubSeconds ?? elapsed;

  return (
    <ControlsLayout
      status={
        <View style={{ gap: spacing.xxs }}>
          <ScrubBar
            current={elapsed}
            duration={duration}
            onSeek={(seconds) => player.seekTo(seconds)}
            onScrubChange={setScrubSeconds}
            disabled={!status.isLoaded}
            accessibilityLabel="Your recording"
            step={5}
          />
          <View
            style={{ flexDirection: "row", justifyContent: "space-between" }}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <Text style={timeText}>{formatTime(shown)}</Text>
            <Text style={timeText}>-{formatTime(duration - shown)}</Text>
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
  /** Ideas for what to write, shown while the box is empty. */
  placeholder: string;
  /** For screen readers, e.g. "Only you can see these. They aren't sent with your reply." */
  accessibilityHint: string;
};

/**
 * Notes for what to say, in a panel above the record controls, so the
 * recorder stays usable underneath. Only on this phone; never sent.
 */
/** Space above and below the notes text (matches PANEL_CONTENT_PADDING's top). */
const NOTES_PADDING_TOP = PANEL_CONTENT_PADDING.paddingTop;
const NOTES_PADDING_BOTTOM = spacing.xs;

export function NotesBox({ notes, onChange, expanded, onToggleExpanded, onClose, placeholder, accessibilityHint }: NotesBoxProps) {
  // For the scroll bar on the right (same one as the transcript's).
  const [viewHeight, setViewHeight] = useState(0);
  const [contentHeight, setContentHeight] = useState(0);
  const scrollY = useRef(new Animated.Value(0)).current;

  return (
    <PanelBox title="Notes" onClose={onClose} expanded={expanded} onToggleExpanded={onToggleExpanded} style={{ flex: 1 }}>
      <View style={{ flex: 1 }}>
        <TextInput
          value={notes}
          onChangeText={onChange}
          multiline
          scrollEnabled
          onLayout={(e) => setViewHeight(e.nativeEvent.layout.height)}
          onContentSizeChange={(e) =>
            // The text's height, plus the padding above and below it.
            setContentHeight(e.nativeEvent.contentSize.height + NOTES_PADDING_TOP + NOTES_PADDING_BOTTOM)
          }
          onScroll={(e) => scrollY.setValue(e.nativeEvent.contentOffset.y)}
          placeholder={placeholder}
          placeholderTextColor="rgba(255, 255, 255, 0.4)"
          selectionColor={colors.daffodil}
          accessibilityLabel="Your notes"
          accessibilityHint={accessibilityHint}
          style={{
            flex: 1,
            ...typography.bodySmall,
            fontSize: 18,
            lineHeight: 28,
            ...PANEL_CONTENT_PADDING,
            paddingBottom: NOTES_PADDING_BOTTOM,
            textAlignVertical: "top", // Android
          }}
        />
        <ScrollIndicator
          viewHeight={viewHeight}
          contentHeight={contentHeight}
          scrollY={scrollY}
          top={NOTES_PADDING_TOP}
          bottom={NOTES_PADDING_BOTTOM}
          right={spacing.xxs}
        />
      </View>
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
