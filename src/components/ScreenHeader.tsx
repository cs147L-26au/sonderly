import type { ReactNode } from "react";
import { Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useBreadcrumbTitle } from "./Breadcrumbs";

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
  sideWidth?: number;
  wrapTitle?: boolean;
};

/**
 * Top bar used on main screens: optional button, centered title, optional button.
 * The title always uses typography.header so every screen title is the same
 * size. Buttons are IconButtons: 24pt icons in 44pt touch targets.
 *
 * It has no background of its own: the page puts <SkyBackground /> first in
 * its root view, so the sky runs right up under the status bar, like
 * Instagram's see-through top bar.
 *
 * It also names the page for the breadcrumbs that pages show directly below
 * it, on the sky (src/components/Breadcrumbs.tsx).
 */
export function ScreenHeader({ title, crumb, left, right, sideWidth = minTouchTarget, wrapTitle = false }: Props) {
  const insets = useSafeAreaInsets();
  useBreadcrumbTitle(crumb ?? title);

  return (
    <View
      style={{
        paddingTop: insets.top + spacing.xs,
        paddingBottom: spacing.xs,
        paddingHorizontal: spacing.md,
        flexDirection: "row",
        alignItems: "center",
      }}
    >
      {/* Fixed-width sides keep the title centered even if one side is empty */}
      <View style={{ width: sideWidth, alignItems: "flex-start" }}>{left}</View>
      {/* Long titles (e.g. a wide @username) shrink a little to fit instead of ending in "...",
          unless the screen asks for the title to wrap. */}
      <Text
        style={[typography.header, { flex: 1, textAlign: "center" }]}
        accessibilityRole="header"
        numberOfLines={wrapTitle ? undefined : 1}
        adjustsFontSizeToFit={!wrapTitle}
        minimumFontScale={0.6}
      >
        {title}
      </Text>
      <View style={{ width: sideWidth, alignItems: "flex-end" }}>{right}</View>
    </View>
  );
}
