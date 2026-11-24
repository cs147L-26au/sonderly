/**
 * The buttons shared by the story page and the reply page, so the same kind
 * of control is the same size and style on both:
 *
 * - MainButton:  the one big pink circle at the bottom center (Play / Record).
 * - RoundButton: icon-only circles beside it or in the action row (Comment,
 *   Save, Record again, Send).
 * - PillButton:  labeled actions in the action row (Transcript, Notes).
 *
 * Both pages put them in the same order, top to bottom: prompt card, the star
 * (or a panel over it), the action row, the progress / timer line, then the
 * main button centered with round buttons on either side.
 */
import type { ReactNode } from "react";
import { ActivityIndicator, Pressable, Text, View, type StyleProp, type ViewStyle } from "react-native";

import type { LucideIcon } from "./icons";
import { colors } from "../constants/colors";
import { iconSize, radius, spacing } from "../constants/spacing";
import { typography } from "../constants/typography";

export const controlSize = {
  /** The main pink circle (Play, Record). */
  main: 64,
  /** Its icon. */
  mainIcon: 28,
  /** Round buttons and pills in the action row and beside the main button. */
  action: 52,
} as const;

/** Space between the main button and the buttons beside it. */
export const CONTROL_GAP = spacing.xl;

type MainButtonProps = {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  /** The icon, sized controlSize.mainIcon. */
  children: ReactNode;
};

/** The big pink circle at the bottom center: Play on the story page, Record on the reply page. */
export function MainButton({ label, onPress, disabled, children }: MainButtonProps) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => ({
        width: controlSize.main,
        height: controlSize.main,
        borderRadius: radius.full,
        backgroundColor: colors.blush,
        alignItems: "center",
        justifyContent: "center",
        opacity: disabled ? 0.5 : pressed ? 0.8 : 1,
      })}
    >
      {children}
    </Pressable>
  );
}

type RoundButtonProps = {
  icon: LucideIcon;
  label: string;
  onPress: () => void;
  selected?: boolean;
  disabled?: boolean;
  /** Shows a spinner instead of the icon, and blocks taps. */
  loading?: boolean;
  color?: string;
  fill?: string;
  /** Defaults to the translucent card color. */
  backgroundColor?: string;
};

/** An icon-only circle, e.g. Comment, Save, Record again, Send. */
export function RoundButton({
  icon: Icon,
  label,
  onPress,
  selected,
  disabled,
  loading,
  color = colors.white,
  fill = "none",
  backgroundColor = colors.card,
}: RoundButtonProps) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected, disabled: !!disabled, busy: !!loading }}
      style={({ pressed }) => ({
        width: controlSize.action,
        height: controlSize.action,
        borderRadius: radius.full,
        backgroundColor,
        alignItems: "center",
        justifyContent: "center",
        opacity: disabled ? 0.5 : pressed ? 0.7 : 1,
      })}
    >
      {loading ? <ActivityIndicator color={color} /> : <Icon size={iconSize.md} color={color} fill={fill} />}
    </Pressable>
  );
}

/** Keeps a row centered when one side has no button. */
export function RoundButtonSpacer() {
  return <View style={{ width: controlSize.action, height: controlSize.action }} />;
}

type PillButtonProps = {
  icon: LucideIcon;
  label: string;
  onPress: () => void;
  /** Shown inverted (white with plum text), e.g. while its panel is open. */
  selected?: boolean;
  /** A small yellow dot, e.g. when there are notes. */
  badge?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
};

/** A labeled action, e.g. Transcript or Notes. */
export function PillButton({ icon: Icon, label, onPress, selected, badge, accessibilityLabel, style }: PillButtonProps) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={selected === undefined ? undefined : { expanded: selected }}
      style={({ pressed }) => [
        {
          height: controlSize.action,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: spacing.xs,
          paddingHorizontal: spacing.lg,
          borderRadius: radius.full,
          backgroundColor: selected ? colors.white : colors.card,
          opacity: pressed ? 0.7 : 1,
        },
        style,
      ]}
    >
      <Icon size={iconSize.md} color={selected ? colors.plum : colors.white} />
      <Text style={[typography.button, { color: selected ? colors.plum : colors.white }]}>{label}</Text>
      {badge && <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.daffodil }} />}
    </Pressable>
  );
}
