import { useEffect, useState } from "react";
import {
  AccessibilityInfo,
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

import { FormError } from "./FormError";
import { IconButton } from "./IconButton";
import { BackIcon, CheckIcon, CloseIcon, ForwardIcon } from "./icons";
import { PrimaryButton } from "./PrimaryButton";
import { colors } from "../constants/colors";
import { iconSize, minTouchTarget, radius, spacing } from "../constants/spacing";
import { fonts, typography } from "../constants/typography";
import {
  REPORT_DETAILS_MAX,
  REPORT_REASONS,
  submitReport,
  type ReportReason,
  type ReportTarget,
} from "../data/reports";
import { useUserId } from "../lib/auth";

type Step = "reasons" | "confirm" | "sent";

type Props = {
  visible: boolean;
  target: ReportTarget;
  /** Closed without reporting (X, backdrop, Android Back), or Done after reporting. */
  onClose: () => void;
  /** Called on Done after a report went through, e.g. to leave a story that's now hidden. */
  onReported?: () => void;
};

/**
 * Reporting someone else's story or galaxy, like Instagram's: a sheet from
 * the bottom with one button per reason, then a confirm step that explains
 * what happens, then a thank-you.
 *
 * - Reports are anonymous, and the sheet says so up front.
 * - "Suicide or self-harm" also shows where to get help right now (988).
 * - "Something else" asks for a few words, since there's no reason to go on.
 * - A reported story is hidden from you once it's sent (the database does
 *   this), so the story screen leaves it on Done.
 */
export function ReportModal({ visible, target, onClose, onReported }: Props) {
  const userId = useUserId();
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState<Step>("reasons");
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Start over each time it opens.
  useEffect(() => {
    if (!visible) return;
    setStep("reasons");
    setReason(null);
    setDetails("");
    setSending(false);
    setError(null);
  }, [visible]);

  const isStory = target.kind === "story";
  const username = target.kind === "story" ? target.authorUsername : target.username;
  const chosen = REPORT_REASONS.find((r) => r.value === reason);
  const needsDetails = reason === "other";
  const canSend = !needsDetails || details.trim().length > 0;

  const close = () => {
    if (sending) return;
    if (step === "sent") onReported?.();
    onClose();
  };

  const pickReason = (value: ReportReason) => {
    setReason(value);
    setError(null);
    setStep("confirm");
  };

  const send = async () => {
    if (!reason || !canSend) return;
    setSending(true);
    setError(null);
    try {
      await submitReport(userId, target, reason, needsDetails ? details : undefined);
      setStep("sent");
      AccessibilityInfo.announceForAccessibility("Report sent. Thanks for letting us know.");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSending(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={close} statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <View style={{ flex: 1, backgroundColor: "rgba(0, 0, 0, 0.6)", justifyContent: "flex-end" }}>
          {/* Tapping above the sheet closes it. */}
          <Pressable
            style={{ flex: 1 }}
            onPress={close}
            accessibilityRole="button"
            accessibilityLabel="Close report"
          />
          <View
            accessibilityViewIsModal
            style={{
              maxHeight: "88%",
              backgroundColor: colors.plum,
              borderTopLeftRadius: radius.md * 2,
              borderTopRightRadius: radius.md * 2,
              borderWidth: 1,
              borderBottomWidth: 0,
              borderColor: colors.dusk,
              paddingBottom: Math.max(insets.bottom, spacing.md),
            }}
          >
            {/* Top bar: Back (on the confirm step), "Report", Close */}
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                paddingHorizontal: spacing.xs,
                paddingTop: spacing.xs,
              }}
            >
              <View style={{ width: minTouchTarget }}>
                {step === "confirm" && !sending ? (
                  <IconButton icon={BackIcon} label="Back to reasons" onPress={() => setStep("reasons")} />
                ) : null}
              </View>
              <Text style={[typography.title, { flex: 1, textAlign: "center" }]} accessibilityRole="header">
                Report
              </Text>
              <View style={{ width: minTouchTarget }}>
                {!sending ? <IconButton icon={CloseIcon} label="Close" onPress={close} /> : null}
              </View>
            </View>

            <ScrollView
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ padding: spacing.md, paddingTop: spacing.xs, gap: spacing.md }}
            >
              {step === "reasons" && (
                <>
                  <View style={{ gap: spacing.xs }}>
                    <Text style={[typography.title, { textAlign: "center" }]}>
                      {isStory ? "Why are you reporting this story?" : `Why are you reporting @${username}'s galaxy?`}
                    </Text>
                    <Text style={[typography.caption, { textAlign: "center" }]}>
                      Your report is anonymous. @{username} won't know who reported them.
                    </Text>
                  </View>

                  <View style={{ backgroundColor: colors.card, borderRadius: radius.md, overflow: "hidden" }}>
                    {REPORT_REASONS.map((r, i) => (
                      <Pressable
                        key={r.value}
                        onPress={() => pickReason(r.value)}
                        accessibilityRole="button"
                        accessibilityLabel={r.label}
                        style={({ pressed }) => ({
                          flexDirection: "row",
                          alignItems: "center",
                          gap: spacing.sm,
                          minHeight: minTouchTarget + 8,
                          paddingHorizontal: spacing.md,
                          paddingVertical: spacing.sm,
                          borderTopWidth: i === 0 ? 0 : 1,
                          borderTopColor: "rgba(255, 255, 255, 0.12)",
                          backgroundColor: pressed ? "rgba(255, 255, 255, 0.08)" : "transparent",
                        })}
                      >
                        <Text style={[typography.bodySmall, { flex: 1 }]}>{r.label}</Text>
                        <ForwardIcon size={iconSize.sm} color={colors.mutedText} />
                      </Pressable>
                    ))}
                  </View>

                  <Text style={[typography.caption, { textAlign: "center" }]}>
                    If someone is in immediate danger, call 911 or your local emergency number. Don't wait for us.
                  </Text>
                </>
              )}

              {step === "confirm" && chosen && (
                <>
                  <View style={{ gap: spacing.xs }}>
                    <Text style={[typography.title, { textAlign: "center" }]}>{chosen.label}</Text>
                    <Text style={[typography.bodySmall, { textAlign: "center", color: colors.mutedText }]}>
                      {chosen.description}
                    </Text>
                  </View>

                  {reason === "self_harm" && <SupportCard />}

                  {needsDetails && (
                    <View style={{ gap: spacing.xs }}>
                      <Text style={[typography.bodySmall, { fontFamily: fonts.semiBold }]}>What's wrong?</Text>
                      <TextInput
                        value={details}
                        onChangeText={setDetails}
                        maxLength={REPORT_DETAILS_MAX}
                        multiline
                        autoFocus
                        placeholder="A few words help our team review it"
                        placeholderTextColor={colors.dusk}
                        accessibilityLabel="What's wrong?"
                        style={{
                          minHeight: 96,
                          maxHeight: 160,
                          backgroundColor: colors.white,
                          borderRadius: radius.sm,
                          padding: spacing.sm,
                          fontFamily: typography.bodySmall.fontFamily,
                          fontSize: typography.bodySmall.fontSize,
                          color: colors.spaceGray,
                          textAlignVertical: "top",
                        }}
                      />
                      <Text style={[typography.caption, { textAlign: "right" }]}>
                        {details.length}/{REPORT_DETAILS_MAX}
                      </Text>
                    </View>
                  )}

                  <View style={{ backgroundColor: colors.card, borderRadius: radius.md, padding: spacing.md, gap: spacing.xs }}>
                    <Text style={[typography.bodySmall, { fontFamily: fonts.semiBold }]}>What happens next</Text>
                    <Text style={typography.caption}>
                      {isStory
                        ? `Our team will review this story. If it breaks our guidelines, we'll take it down. You won't see it anymore either way.`
                        : `Our team will review @${username}'s galaxy and stories. If something breaks our guidelines, we'll take it down.`}
                    </Text>
                    <Text style={typography.caption}>@{username} won't be told who reported them.</Text>
                  </View>

                  {error ? <FormError message={error} /> : null}

                  <PrimaryButton
                    label="Submit report"
                    color={colors.blush}
                    textColor={colors.white}
                    onPress={send}
                    disabled={!canSend}
                    loading={sending}
                  />
                </>
              )}

              {step === "sent" && (
                <>
                  <View style={{ alignItems: "center", gap: spacing.sm, paddingTop: spacing.sm }}>
                    <View
                      style={{
                        width: 64,
                        height: 64,
                        borderRadius: radius.full,
                        backgroundColor: colors.daffodil,
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <CheckIcon size={iconSize.lg} color={colors.plum} strokeWidth={3} />
                    </View>
                    <Text style={[typography.title, { textAlign: "center" }]} accessibilityRole="header">
                      Thanks for letting us know
                    </Text>
                    <Text style={[typography.bodySmall, { textAlign: "center", color: colors.mutedText }]}>
                      {isStory
                        ? "Our team will review it. You won't see this story anymore."
                        : `Our team will review @${username}'s galaxy.`}{" "}
                      Reports like yours help keep Sonderly a kind place to share stories.
                    </Text>
                  </View>

                  {reason === "self_harm" && <SupportCard />}

                  <PrimaryButton label="Done" onPress={close} />
                </>
              )}
            </ScrollView>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** Where to get help right now, shown with "Suicide or self-harm" (as Instagram does). */
function SupportCard() {
  return (
    <View
      accessible
      style={{
        backgroundColor: colors.card,
        borderRadius: radius.md,
        borderLeftWidth: 4,
        borderLeftColor: colors.daffodil,
        padding: spacing.md,
        gap: spacing.xs,
      }}
    >
      <Text style={[typography.bodySmall, { fontFamily: fonts.semiBold }]}>You don't have to wait for us</Text>
      <Text style={typography.caption}>
        If you or someone you know is struggling, you can call or text 988 (Suicide & Crisis Lifeline, US) any time,
        free and confidential. If someone is in immediate danger, call 911.
      </Text>
    </View>
  );
}
