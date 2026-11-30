/**
 * Color design tokens, from the team's color palette.
 *
 *   import { colors } from "../constants/colors"; // path relative to src/app
 *   <View style={{ backgroundColor: colors.daffodil }} />
 *   <LikeIcon color={colors.red} />
 */
export const colors = {
  // Primary
  daffodil: "#FFD43B",
  plum: "#2D1628",
  blush: "#FA8B99",
  dusk: "#75506F",

  // Neutral
  white: "#FFFFFF",
  spaceGray: "#1D1C1C",

  // Functional
  // "Red (Apple Accent)". The palette lists #34C759, but that is Apple's system
  // green; the swatch and the name are red, so this uses Apple's system red.
  red: "#FF3B30",

  // Secondary text on Plum: hints and subtitles (8.7:1 contrast on Plum).
  mutedText: "rgba(255, 255, 255, 0.7)",

  // Surfaces
  // Translucent dusk for cards and secondary buttons over the sky background,
  // e.g. the prompt card on "Hear a story about..." and the Share topic tiles.
  card: "rgba(117, 80, 111, 0.75)",
} as const;

export type ColorToken = keyof typeof colors;
