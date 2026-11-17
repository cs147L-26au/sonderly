import { Text, View } from "react-native";

import type { LucideIcon } from "./icons";
import { colors } from "../constants/colors";
import { iconSize, spacing } from "../constants/spacing";
import { typography } from "../constants/typography";

type Props = {
  icon: LucideIcon;
  title: string;
  message: string;
};

/** Honest placeholder for tabs that aren't built yet (S1-12), so no tab is a dead end. */
export function ComingSoon({ icon: Icon, title, message }: Props) {
  return (
    <View
      style={{
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        gap: spacing.xs,
        padding: spacing.xxl,
        backgroundColor: colors.plum,
      }}
    >
      <Icon size={iconSize.lg} color={colors.daffodil} accessibilityElementsHidden importantForAccessibility="no" />
      <Text style={[typography.header, { textAlign: "center" }]} accessibilityRole="header">
        {title}
      </Text>
      <Text style={[typography.body, { textAlign: "center", opacity: 0.8 }]}>{message}</Text>
    </View>
  );
}
