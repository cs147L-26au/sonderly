import { AccessibilityInfo, Modal, Text, View } from "react-native";
import { useEffect } from "react";

import { PrimaryButton } from "./PrimaryButton";
import { colors } from "../constants/colors";
import { radius, spacing } from "../constants/spacing";
import { typography } from "../constants/typography";

const TITLE = "Your story is under review";
const BODY =
  "Other users can't see it until it's approved. This usually takes a minute or two. " +
  "You can still listen to it in your sky.";

/**
 * Shown after sharing a story that has to be reviewed first (one with a
 * brand-new prompt you wrote). A card on a dimmed backdrop with one OK
 * button; the Back gesture (Android) closes it too.
 */
export function ReviewModal({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  // Screen readers hear it straight away, like an alert.
  useEffect(() => {
    if (visible) AccessibilityInfo.announceForAccessibility(`${TITLE}. ${BODY}`);
  }, [visible]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View
        style={{
          flex: 1,
          backgroundColor: "rgba(0, 0, 0, 0.6)",
          alignItems: "center",
          justifyContent: "center",
          padding: spacing.lg,
        }}
      >
        <View
          accessibilityViewIsModal
          accessibilityRole="alert"
          style={{
            alignSelf: "stretch",
            backgroundColor: colors.dusk,
            borderRadius: radius.md,
            padding: spacing.lg,
            gap: spacing.sm,
          }}
        >
          <Text style={[typography.title, { textAlign: "center" }]} accessibilityRole="header">
            {TITLE}
          </Text>
          <Text style={[typography.bodySmall, { textAlign: "center" }]}>{BODY}</Text>
          <View style={{ marginTop: spacing.sm }}>
            <PrimaryButton label="OK" color={colors.blush} textColor={colors.white} onPress={onClose} />
          </View>
        </View>
      </View>
    </Modal>
  );
}
