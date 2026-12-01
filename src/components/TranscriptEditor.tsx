/**
 * Edit transcript: a sheet for fixing what the transcription got wrong, or
 * typing one in when it failed. Used for your own story (src/screens/
 * HearStoryScreen.tsx) and your own voice messages (src/screens/
 * CommentThreadScreen.tsx).
 *
 * A timed transcript (one phrase per line, with when it's said) is edited
 * line by line: each line keeps its timing, so the highlighting while the
 * story plays still lines up. Otherwise it's one text box.
 *
 * Cancel asks first if you've changed anything. Save is off until there's
 * something to save.
 */
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { formatTime } from "./VoiceRecorder";
import { useLocalDialog } from "./Dialog";
import { colors } from "../constants/colors";
import { minTouchTarget, radius, spacing } from "../constants/spacing";
import { fonts, typography } from "../constants/typography";
import { MAX_TRANSCRIPT_LENGTH, type TranscriptSegment } from "../data/stories";

const PLACEHOLDER = "rgba(45, 22, 40, 0.45)";

type Props = {
  visible: boolean;
  /** What's there now. Empty when transcription failed and you're writing one. */
  transcript: string | null;
  /** Timed lines, if it has them: edited one by one. */
  segments?: TranscriptSegment[] | null;
  /** Saves it. Throw to keep the sheet open and show what went wrong. */
  onSave: (transcript: string, segments: TranscriptSegment[] | null) => Promise<void>;
  onClose: () => void;
};

export function TranscriptEditor({ visible, transcript, segments, onSave, onClose }: Props) {
  const insets = useSafeAreaInsets();
  const timed = !!segments && segments.length > 0;
  const [text, setText] = useState(transcript ?? "");
  const [lines, setLines] = useState<string[]>(() => (segments ?? []).map((s) => s.text));
  const [saving, setSaving] = useState(false);
  // Rendered inside the sheet below, so it shows on top of it.
  const dialog = useLocalDialog();

  // Start from what's there each time it opens.
  useEffect(() => {
    if (!visible) return;
    setText(transcript ?? "");
    setLines((segments ?? []).map((s) => s.text));
  }, [visible, transcript, segments]);

  const edited = timed ? lines.join(" ").replace(/\s+/g, " ").trim() : text.trim();
  const original = timed
    ? (segments ?? [])
        .map((s) => s.text)
        .join(" ")
        .replace(/\s+/g, " ")
        .trim()
    : (transcript ?? "").trim();
  const changed = edited !== original;
  const canSave = !saving && changed && edited.length > 0 && edited.length <= MAX_TRANSCRIPT_LENGTH;

  const close = () => {
    if (!changed || saving) return onClose();
    dialog.confirm({
      title: "Discard your changes?",
      message: "Your fixes to the transcript won't be saved.",
      confirmLabel: "Discard",
      cancelLabel: "Keep editing",
    }).then((ok) => ok && onClose());
  };

  const save = async () => {
    if (!canSave) return;
    setSaving(true);
    try {
      const newSegments = timed
        ? (segments ?? [])
            .map((s, i) => ({ ...s, text: lines[i].trim() }))
            // An emptied line is a phrase that wasn't really said: drop it.
            .filter((s) => s.text.length > 0)
        : null;
      await onSave(edited, newSegments);
      onClose();
    } catch (e) {
      dialog.notify("Couldn't save the transcript", e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={close}>
      <View style={{ flex: 1, backgroundColor: colors.plum }}>
        {/* Cancel, title, Save */}
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            paddingTop: Platform.OS === "android" ? insets.top + spacing.xs : spacing.sm,
            paddingHorizontal: spacing.md,
            paddingBottom: spacing.xs,
          }}
        >
          <Pressable
            onPress={close}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Cancel"
            style={({ pressed }) => ({
              minHeight: minTouchTarget,
              justifyContent: "center",
              opacity: pressed ? 0.6 : 1,
            })}
          >
            <Text style={[typography.button, { color: colors.white }]}>Cancel</Text>
          </Pressable>
          <Text style={[typography.title, { flex: 1, textAlign: "center" }]} accessibilityRole="header">
            {transcript ? "Edit transcript" : "Write transcript"}
          </Text>
          <Pressable
            onPress={save}
            disabled={!canSave}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Save transcript"
            accessibilityState={{ disabled: !canSave, busy: saving }}
            style={({ pressed }) => ({
              minHeight: minTouchTarget,
              minWidth: minTouchTarget,
              alignItems: "flex-end",
              justifyContent: "center",
              opacity: !canSave ? 0.4 : pressed ? 0.6 : 1,
            })}
          >
            {saving ? (
              <ActivityIndicator color={colors.daffodil} />
            ) : (
              <Text style={[typography.button, { color: colors.daffodil }]}>Save</Text>
            )}
          </Pressable>
        </View>

        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{
              padding: spacing.lg,
              paddingTop: spacing.sm,
              gap: spacing.sm,
              paddingBottom: insets.bottom + spacing.lg,
            }}
          >
            <Text style={typography.caption}>
              {timed
                ? "Fix any line the transcription got wrong. Each line keeps its timing. Empty a line to remove it."
                : transcript
                  ? "Fix anything the transcription got wrong."
                  : "The transcription didn't work for this one. Type what was said, so others can read along."}
            </Text>

            {timed ? (
              (segments ?? []).map((s, i) => (
                <View
                  key={`${s.start}-${i}`}
                  style={{ flexDirection: "row", alignItems: "flex-start", gap: spacing.sm }}
                >
                  <Text
                    style={[
                      typography.caption,
                      { width: 44, paddingTop: spacing.sm, fontVariant: ["tabular-nums"], fontFamily: fonts.medium },
                    ]}
                    accessibilityElementsHidden
                    importantForAccessibility="no"
                  >
                    {formatTime(s.start)}
                  </Text>
                  <TextInput
                    value={lines[i] ?? ""}
                    onChangeText={(v) => setLines((current) => current.map((l, j) => (j === i ? v : l)))}
                    editable={!saving}
                    multiline
                    accessibilityLabel={`Line ${i + 1}, at ${formatTime(s.start)}`}
                    placeholder="(removed)"
                    placeholderTextColor={PLACEHOLDER}
                    style={{
                      flex: 1,
                      ...typography.bodySmall,
                      color: colors.spaceGray,
                      backgroundColor: colors.white,
                      borderRadius: radius.sm,
                      paddingHorizontal: spacing.sm,
                      paddingVertical: spacing.xs,
                      textAlignVertical: "top", // Android
                    }}
                  />
                </View>
              ))
            ) : (
              <TextInput
                value={text}
                onChangeText={setText}
                editable={!saving}
                multiline
                autoFocus={!transcript}
                maxLength={MAX_TRANSCRIPT_LENGTH}
                accessibilityLabel="Transcript"
                placeholder="What was said…"
                placeholderTextColor={PLACEHOLDER}
                style={{
                  minHeight: 200,
                  ...typography.bodySmall,
                  color: colors.spaceGray,
                  backgroundColor: colors.white,
                  borderRadius: radius.md,
                  padding: spacing.md,
                  textAlignVertical: "top", // Android
                }}
              />
            )}
          </ScrollView>
        </KeyboardAvoidingView>
        {dialog.element}
      </View>
    </Modal>
  );
}
