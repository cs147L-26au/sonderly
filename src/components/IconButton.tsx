import { Pressable } from "react-native";

import type { LucideIcon } from "./icons";
import { colors } from "../constants/colors";
import { iconSize, minTouchTarget } from "../constants/spacing";

type Props = {
  icon: LucideIcon;
  /** What a screen reader says, e.g. "Notifications". Required since there's no visible text. */
  label: string;
  onPress: () => void;
  color?: string;
  /**
   * Icon size in points. Defaults to iconSize.md (24), the standard size for
   * icons in a top bar. Lucide icons fill different
   * amounts of their box (an X is much smaller than arrows), so icons shown
   * side by side may need different sizes to look the same.
   */
  size?: number;
  /** Line thickness in points, whatever the size. Leave out for Lucide's default (scales with size). */
  strokeWidth?: number;
  /** Fills the icon, e.g. a filled bookmark for "saved". */
  fill?: string;
};

/** A tappable icon with a 44pt touch target and a screen reader label. */
export function IconButton({ icon: Icon, label, onPress, color = colors.white, size = iconSize.md, strokeWidth, fill = "none" }: Props) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => ({
        width: minTouchTarget,
        height: minTouchTarget,
        alignItems: "center",
        justifyContent: "center",
        opacity: pressed ? 0.6 : 1,
      })}
    >
      {strokeWidth === undefined ? (
        <Icon size={size} color={color} fill={fill} />
      ) : (
        <Icon size={size} color={color} fill={fill} strokeWidth={strokeWidth} absoluteStrokeWidth />
      )}
    </Pressable>
  );
}
