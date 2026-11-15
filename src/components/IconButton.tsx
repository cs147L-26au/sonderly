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
};

/** A tappable icon with a 44pt touch target and a screen reader label. */
export function IconButton({ icon: Icon, label, onPress, color = colors.white }: Props) {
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
      <Icon size={iconSize.lg} color={color} />
    </Pressable>
  );
}
