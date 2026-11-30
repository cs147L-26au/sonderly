import type { ReactNode } from "react";
import { Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useBreadcrumbTitle } from "./Breadcrumbs";

import { colors } from "../constants/colors";
import { minTouchTarget, spacing } from "../constants/spacing";
import { typography } from "../constants/typography";

type Props = {
  title: string;
  /**
   * This page's name in the breadcrumbs, when the title alone would be
   * unclear there. Defaults to the title.
   */
  crumb?: string;
  /** Usually an IconButton, e.g. the notification bell. */
  left?: ReactNode;
  right?: ReactNode;
};

/**
 * Top bar used on main screens: optional button, centered title, optional button.
 * Same color as the tab bar, and the title always uses typography.header
 * so every screen title is the same size.
 *
 * It also names the page for the breadcrumbs that pages show directly below
 * it, on the sky (src/components/Breadcrumbs.tsx).
 */
export function ScreenHeader({ title, crumb, left, right }: Props) {
  const insets = useSafeAreaInsets();
  useBreadcrumbTitle(crumb ?? title);

  return (
    <View
      style={{
        backgroundColor: colors.plum,
        paddingTop: insets.top + spacing.xs,
        paddingBottom: spacing.xs,
        paddingHorizontal: spacing.md,
        flexDirection: "row",
        alignItems: "center",
      }}
    >
      {/* Fixed-width sides keep the title centered even if one side is empty */}
      <View style={{ width: minTouchTarget, alignItems: "flex-start" }}>{left}</View>
      <Text style={[typography.header, { flex: 1, textAlign: "center" }]} accessibilityRole="header" numberOfLines={1}>
        {title}
      </Text>
      <View style={{ width: minTouchTarget, alignItems: "flex-end" }}>{right}</View>
    </View>
  );
}
