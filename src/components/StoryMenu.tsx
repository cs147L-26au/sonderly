import { Modal, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import type { LucideIcon } from "./icons";
import { colors } from "../constants/colors";
import { iconSize, minTouchTarget, radius, spacing } from "../constants/spacing";
import { typography } from "../constants/typography";

/** A little longer than the menu's fade-out. */
const CLOSE_DELAY_MS = 350;

export type StoryMenuItem = {
  icon: LucideIcon;
  label: string;
  onPress: () => void;
  /** Shown in red, e.g. Delete. */
  destructive?: boolean;
};

type Props = {
  visible: boolean;
  items: StoryMenuItem[];
  onClose: () => void;
};

/**
 * The "..." menu on your own story: a small card under the button, top
 * right, with an icon next to each option. Tap outside it to close.
 *
 * Built by hand (not the iPhone's system menu) so each option can show its
 * icon, e.g. the same pen as Edit transcript.
 */
export function StoryMenu({ visible, items, onClose }: Props) {
  const insets = useSafeAreaInsets();

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      {/* Tapping anywhere outside the card closes the menu. */}
      <Pressable
        style={{ flex: 1, backgroundColor: "rgba(12, 6, 12, 0.35)" }}
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel="Close menu"
      >
        <View
          accessibilityViewIsModal
          style={{
            position: "absolute",
            // Just under the top bar's "..." button.
            top: insets.top + spacing.xs + minTouchTarget + spacing.xxs,
            right: spacing.md,
            minWidth: 200,
            backgroundColor: colors.plum,
            borderColor: colors.dusk,
            borderWidth: 1,
            borderRadius: radius.md,
            paddingVertical: spacing.xxs,
            overflow: "hidden",
          }}
        >
          {items.map((item, i) => {
            const color = item.destructive ? colors.red : colors.white;
            const Icon = item.icon;
            return (
              <Pressable
                key={item.label}
                onPress={() => {
                  onClose();
                  // Wait for the menu to finish closing: iPhone can't open another
                  // sheet (e.g. Edit photos) while this one is still fading out.
                  setTimeout(item.onPress, CLOSE_DELAY_MS);
                }}
                accessibilityRole="button"
                accessibilityLabel={item.label}
                style={({ pressed }) => ({
                  minHeight: minTouchTarget + 4,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: spacing.sm,
                  paddingHorizontal: spacing.md,
                  backgroundColor: pressed ? "rgba(255, 255, 255, 0.08)" : "transparent",
                  borderTopWidth: i > 0 ? 1 : 0,
                  borderTopColor: "rgba(255, 255, 255, 0.08)",
                })}
              >
                <Icon size={iconSize.sm} color={color} />
                <Text style={[typography.bodySmall, { color }]}>{item.label}</Text>
              </Pressable>
            );
          })}
        </View>
      </Pressable>
    </Modal>
  );
}
