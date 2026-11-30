import { Text, View } from "react-native";

import { AlertIcon } from "./icons";
import { colors } from "../constants/colors";
import { iconSize, radius, spacing } from "../constants/spacing";
import { fonts, typography } from "../constants/typography";

/**
 * What went wrong when a form was sent (e.g. "Invalid login credentials").
 * A card with an alert icon and a Daffodil edge, so it stands apart from the
 * hints under each field by its shape and icon, not by color alone.
 */
export function FormError({ message }: { message: string }) {
  return (
    <View
      accessible
      accessibilityRole="alert"
      accessibilityLabel={`Error: ${message}`}
      accessibilityLiveRegion="polite"
      style={{
        flexDirection: "row",
        alignItems: "flex-start",
        gap: spacing.sm,
        backgroundColor: colors.card,
        borderRadius: radius.md,
        borderLeftWidth: 4,
        borderLeftColor: colors.daffodil,
        padding: spacing.md,
      }}
    >
      <View style={{ paddingTop: (typography.body.lineHeight - iconSize.sm) / 2 }}>
        <AlertIcon size={iconSize.sm} color={colors.daffodil} strokeWidth={2.5} />
      </View>
      <Text style={[typography.body, { flex: 1, fontFamily: fonts.semiBold }]}>{message}</Text>
    </View>
  );
}
