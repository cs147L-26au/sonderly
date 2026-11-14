import type { TextStyle } from "react-native";

import { colors } from "./colors";

/**
 * Text design tokens. Uses the system font (San Francisco on iOS, Roboto on
 * Android), so no font loading is needed.
 */
export const typography = {
  // Headers
  h1: {
    fontSize: 32,
    lineHeight: 40,
    fontWeight: "700",
    color: colors.white,
  },
  h2: {
    fontSize: 24,
    lineHeight: 32,
    fontWeight: "700",
    color: colors.white,
  },
  h3: {
    fontSize: 20,
    lineHeight: 28,
    fontWeight: "600",
    color: colors.white,
  },

  // Body
  body: {
    fontSize: 16,
    lineHeight: 24,
    fontWeight: "400",
    color: colors.white,
  },

  // Button text. No color: set it to contrast with the button's background.
  button: {
    fontSize: 16,
    lineHeight: 20,
    fontWeight: "600",
  },
} satisfies Record<string, TextStyle>;

export type TypographyToken = keyof typeof typography;
