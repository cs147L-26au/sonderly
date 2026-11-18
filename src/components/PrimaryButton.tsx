import { ActivityIndicator, Pressable, Text } from "react-native";

import { colors } from "../constants/colors";
import { minTouchTarget, radius, spacing } from "../constants/spacing";
import { typography } from "../constants/typography";

type Props = {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  /** Shows a spinner and blocks taps while something is in progress. */
  loading?: boolean;
  /** Background color. Defaults to Daffodil. */
  color?: string;
  /** Label and spinner color. Defaults to Plum. */
  textColor?: string;
};

/** Full-width pill button: Daffodil with Plum text unless colors are given. */
export function PrimaryButton({
  label,
  onPress,
  disabled,
  loading,
  color = colors.daffodil,
  textColor = colors.plum,
}: Props) {
  const inactive = disabled || loading;
  return (
    <Pressable
      onPress={onPress}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityState={{ disabled: inactive, busy: loading }}
      style={({ pressed }) => ({
        alignSelf: "stretch",
        minHeight: minTouchTarget + 4,
        borderRadius: radius.full,
        backgroundColor: color,
        flexDirection: "row",
        gap: spacing.xs,
        alignItems: "center",
        justifyContent: "center",
        paddingHorizontal: spacing.lg,
        opacity: disabled && !loading ? 0.5 : pressed ? 0.8 : 1,
      })}
    >
      {loading && <ActivityIndicator color={textColor} />}
      <Text style={[typography.button, { color: textColor }]}>{label}</Text>
    </Pressable>
  );
}
