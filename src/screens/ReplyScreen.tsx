/**
 * Reply to a story: a new comment in its one thread, opened from Reply to
 * this story on its Comments page (src/screens/StoryCommentsScreen.tsx).
 * Used by both tabs' reply routes (Your Stories and Explore). After sending
 * it goes back there.
 *
 * Reply under one comment in that thread: open the route with `replyToId`,
 * e.g. /reply/<story id>?replyToId=<comment id> (Reply under a comment on
 * the Comments page). The card at the top then shows the comment you're
 * answering instead of the story's prompt, Transcript shows it instead of
 * the story, and your reply quotes it in the thread. Its author is told
 * you replied.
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
 * - Voice: tap to record (up to 3 minutes). While recording, the main
 *   button pauses and resumes; Finish (a square, on the right) ends the
 *   recording. The main button then plays your recording back, with Record
 *   again on its left and Send on its right. Send never appears
 *   mid-recording.
 * - Transcript swaps the star for the story's transcript, right on the page,
 *   as on the story page. Notes opens a box in the same place. One at a time,
 *   so you can read the story or your notes while you record. Notes' expand
 *   button makes it take the whole page except the record controls and Send.
 *   While typing, the buttons around the text hide to leave room for the
 *   keyboard.
 * - Notes are for jotting down what to say. They stay on the phone: they're
 *   never sent or saved, and they're gone when you leave.
 */
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState, type ReactNode } from "react";
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  LayoutAnimation,
  Platform,
  Pressable,
  Text,
  TextInput,
  View,
} from "react-native";

import { controlSize, PillButton } from "../components/ControlButtons";
import { useDialog } from "../components/Dialog";
import { IconButton } from "../components/IconButton";
import { OrbitingPhotos } from "../components/OrbitingPhotos";
import {
  BackIcon,
  MicIcon,
  NotesIcon,
  StarIcon,
  TranscriptIcon,
  WriteIcon,
  type LucideIcon,
} from "../components/icons";
import { ScreenHeader } from "../components/ScreenHeader";
import { Breadcrumbs } from "../components/Breadcrumbs";
import { SkyBackground } from "../components/SkyBackground";
import { TranscriptText } from "../components/Transcript";
import {
  NotesBox,
  PreviewControls,
  RecorderControls,
  SendButton,
  useVoiceRecorder,
} from "../components/VoiceRecorder";
import { colors } from "../constants/colors";
import { iconSize, radius, spacing } from "../constants/spacing";
import { typography } from "../constants/typography";
import { MAX_COMMENT_LENGTH, postComment, type CommentKind } from "../data/comments";
import { getStoryDetail, type StoryDetail } from "../data/stories";
import { getThreadMessage, type ThreadMessage } from "../data/threads";
import { useUserId } from "../lib/auth";

/** Longest voice reply, in seconds. Well under the 10 MB storage limit. */
const MAX_RECORDING_SECONDS = 3 * 60;
/** The star on its own (no photos), same as on the story page. */
const STAR_SIZE = 160;
/** Placeholder text on the white text boxes. */
const PLACEHOLDER = "rgba(45, 22, 40, 0.45)";

/** What's showing in place of the star, if anything. */
type Panel = "transcript" | "notes";

export default function ReplyScreen() {
  const router = useRouter();
  const userId = useUserId();
  const { id, replyToId } = useLocalSearchParams<{
    id: string;
    /** The comment you're answering, if any. */
    replyToId?: string;
  }>();
  // undefined = loading, null = the story (or the comment) was deleted
  const [story, setStory] = useState<StoryDetail | null | undefined>(undefined);
  // Answering one comment: that comment. Stays undefined otherwise.
  const [quoted, setQuoted] = useState<ThreadMessage | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setStory(undefined);
    setQuoted(undefined);
    setError(null);
    Promise.all([getStoryDetail(id, userId), replyToId ? getThreadMessage(replyToId, id) : Promise.resolve(undefined)])
      .then(([s, q]) => {
        setQuoted(q);
        setStory(replyToId && !q ? null : s);
      })
      .catch((e: Error) => setError(e.message));
  }, [id, replyToId, userId]);

  /** After sending. Back (and discarding a draft) always just goes back. */
  const sent = () => router.back();

  return (
    <View style={{ flex: 1, backgroundColor: colors.plum }}>
      {/* First, so the sky also runs under the top bar. */}
      <SkyBackground />
      {story && (!replyToId || quoted) ? (
        <Composer
          story={story}
          quoted={quoted ?? undefined}
          userId={userId}
          onBack={() => router.back()}
          onSent={sent}
        />
      ) : (
        <>
          <ScreenHeader
            title="Reply"
            left={<IconButton icon={BackIcon} label="Back" onPress={() => router.back()} />}
          />
          <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: spacing.xxl }}>
            {error || story === null ? (
              <Text style={[typography.body, { textAlign: "center" }]}>
                {error ?? (replyToId ? "This comment isn't here anymore." : "This story isn't here anymore.")}
              </Text>
            ) : (
              <ActivityIndicator color={colors.daffodil} />
            )}
          </View>
        </>
      )}
    </View>
  );
}

function Composer({
  story,
  quoted,
  userId,
  onBack,
  onSent,
}: {
  story: StoryDetail;
  /** The comment you're answering (quoted above your reply). Leave out to reply to the story. */
  quoted?: ThreadMessage;
  userId: string;
  /** Back to the page before, without sending. */
  onBack: () => void;
  /** After the reply is sent. */
  onSent: () => void;
}) {
  /** Who you're answering, if it's someone else's comment: they're told you replied. */
  const otherName = quoted && quoted.authorId !== userId ? quoted.authorUsername : null;
  const [mode, setMode] = useState<CommentKind>("voice");
  const [text, setText] = useState("");
  const [notes, setNotes] = useState("");
  const [panel, setPanel] = useState<Panel | null>(null);
  const [panelExpanded, setPanelExpanded] = useState(false);
  const [sending, setSending] = useState(false);
  const dialog = useDialog();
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
    permissionMessage:
      "To leave a voice reply, allow microphone access in Settings. You can also write your reply instead.",
  });

  const hasDraft = text.trim().length > 0 || recording !== null || isRecording;
  // Voice: Send appears once you've finished recording (not mid-recording).
  const canSend = !sending && (mode === "text" ? text.trim().length > 0 : recording !== null && !isRecording);

  const leave = () => {
    if (!hasDraft) return onBack();
    dialog.confirm({
      title: "Discard your reply?",
      message: "What you've recorded or written won't be sent.",
      confirmLabel: "Discard",
      cancelLabel: "Keep editing",
    }).then(async (ok) => {
      if (!ok) return;
      if (isRecording) await stopRecording();
      onBack();
    });
  };

  const discardRecording = () =>
    dialog.confirm({
      title: "Record again?",
      message: "This deletes the recording you have now.",
      confirmLabel: "Delete",
    }).then((ok) => {
      if (!ok) return;
      clearRecording();
      setPreviewPlaying(false);
    });

  const send = async () => {
    if (!canSend) return;
    setSending(true);
    try {
      const voiceRecording = mode === "voice" && isRecording ? await stopRecording() : recording;
      if (mode === "voice" && !voiceRecording) throw new Error("Your recording didn't save. Try recording again.");
      const target = {
        storyId: story.id,
        authorId: userId,
        replyToId: quoted?.id,
      };
      await postComment(
        mode === "text"
          ? { ...target, kind: "text", body: text }
          : {
              ...target,
              kind: "voice",
              audioUri: voiceRecording!.uri,
              durationSeconds: voiceRecording!.durationSeconds,
            },
      );
      const ownStory = story.authorId === userId;
      await dialog.notify(
        "Reply sent",
        otherName
          ? `@${otherName} will see your reply.`
          : ownStory
            ? "Your reply was added to your story."
            : `@${story.authorUsername} will see your reply.`,
      );
      onSent();
    } catch (e) {
      dialog.notify("Couldn't send your reply", e instanceof Error ? e.message : String(e));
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
  const sendButton = (
    <SendButton canSend={canSend} sending={sending} onPress={send} label="Send reply" sendingLabel="Sending reply" />
  );
  const panelBox =
    panel === "transcript" ? (
      <View style={{ flex: 1 }}>
        {quoted ? (
          // Answering a comment: what they said, not the story. A written
          // comment is its own transcript; a voice one is transcribed like a story.
          <TranscriptText
            transcript={quoted.kind === "text" ? quoted.body : quoted.transcript}
            status={quoted.kind === "text" ? "ready" : (quoted.transcriptStatus ?? "pending")}
            failedText="A transcript isn't available for this message."
          />
        ) : (
          <TranscriptText
            transcript={story.transcript}
            status={story.transcriptStatus}
            // One phrase per line. No highlighting: the story doesn't play here.
            segments={story.transcriptSegments}
          />
        )}
      </View>
    ) : panel === "notes" ? (
      <NotesBox
        notes={notes}
        onChange={setNotes}
        expanded={panelExpanded}
        onToggleExpanded={toggleExpanded}
        onClose={() => togglePanel("notes")}
        placeholder={"A moment that stuck with me…\nSomething it reminded me of…\nA question I'd ask them…"}
        accessibilityHint="Only you can see these. They aren't sent with your reply."
      />
    ) : null;

  return (
    <>
      <ScreenHeader
        title="Reply"
        left={<IconButton icon={BackIcon} label="Back" onPress={leave} />}
      />

      <View style={{ flex: 1 }}>
        {/* With a draft, leave only through Back, which asks before discarding it. */}
        <Breadcrumbs disabled={hasDraft} />

        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
          <View style={{ flex: 1, paddingTop: spacing.md, paddingHorizontal: spacing.lg, paddingBottom: spacing.md, gap: spacing.md }}>
            {/* What you're replying to (the story's prompt, or the comment). Notes takes its place when open. */}
            {showTop && panel !== "notes" && (
              <View style={{ backgroundColor: colors.card, borderRadius: radius.md, padding: spacing.md, gap: spacing.xxs }}>
                {quoted ? (
                  <>
                    <Text style={typography.caption} numberOfLines={1}>
                      Replying to {quoted.authorId === userId ? "your comment" : `@${quoted.authorUsername}`}
                    </Text>
                    <Text style={typography.body} numberOfLines={4}>
                      {quoted.kind === "text"
                        ? quoted.body
                        : quoted.transcriptStatus === "ready" && quoted.transcript
                          ? `“${quoted.transcript}”`
                          : "A voice message"}
                    </Text>
                  </>
                ) : (
                  <>
                    <Text style={typography.caption}>@{story.authorUsername} answered</Text>
                    <Text style={typography.body} numberOfLines={4}>
                      {story.question}
                    </Text>
                  </>
                )}
              </View>
            )}

            {/*
              Middle. Voice: the transcript or Notes if one is open, else the
              star and its photos, as on the story page. Write: that and the
              text box share the space equally; Notes expanded takes it all.
            */}
            {panelBox}
            {mode === "voice" && !panel && <StoryStar story={story} active={(isRecording && !isPaused) || previewPlaying} />}
            {mode === "text" && !panelExpanded && (
              <WriteBox
                value={text}
                onChange={setText}
                editable={!sending}
                sendButton={sendButton}
                placeholder={otherName ? `Write back to @${otherName}…` : undefined}
              />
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
                  maxSeconds={MAX_RECORDING_SECONDS}
                  isPaused={isPaused}
                  onStart={startRecording}
                  onPause={pauseRecording}
                  onResume={resumeRecording}
                  onFinish={stopRecording}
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
  placeholder = "What did this story bring up for you?",
}: {
  value: string;
  onChange: (v: string) => void;
  editable: boolean;
  sendButton: ReactNode;
  placeholder?: string;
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
        placeholder={placeholder}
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
