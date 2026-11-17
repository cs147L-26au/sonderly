import type { TextStyle } from "react-native";

import { colors } from "./colors";

/**
 * Montserrat font faces, loaded in the root layout (src/app/_layout.tsx).
 *
 * Each weight is its own font family, so pick a weight by changing
 * `fontFamily`, not `fontWeight` (fontWeight has no effect on custom fonts).
 */
export const fonts = {
  regular: "Montserrat_400Regular",
  medium: "Montserrat_500Medium",
  semiBold: "Montserrat_600SemiBold",
} as const;

/** Figma letter spacing is -2.2%; React Native wants points, so scale by size. */
const tracking = (fontSize: number) => fontSize * -0.022;

/** Text design tokens, matching the Figma type styles. */
export const typography = {
  // Headers: Montserrat Medium 32, -2.2% letter spacing
  header: {
    fontFamily: fonts.medium,
    fontSize: 32,
    lineHeight: 40,
    letterSpacing: tracking(32),
    color: colors.white,
  },

  // Body: Montserrat Regular 20, -2.2% letter spacing
  body: {
    fontFamily: fonts.regular,
    fontSize: 20,
    lineHeight: 28,
    letterSpacing: tracking(20),
    color: colors.white,
  },

  // Button text. No color: set it to contrast with the button's background.
  button: {
    fontFamily: fonts.semiBold,
    fontSize: 16,
    lineHeight: 20,
    letterSpacing: tracking(16),
  },
} satisfies Record<string, TextStyle>;

export type TypographyToken = keyof typeof typography;
