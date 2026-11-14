/**
 * Spacing, corner radius and icon size tokens. Spacing is on a 4-point scale.
 *
 *   import { spacing, radius, iconSize } from "../constants/spacing"; // path relative to src/app
 *   <View style={{ paddingHorizontal: spacing.md, gap: spacing.xs }} />
 *   <Pressable style={{ borderRadius: radius.full, padding: spacing.sm }} />
 *   <LikeIcon size={iconSize.md} />
 *
 * Tips:
 * - Default to spacing.md (16) for screen side margins and card padding.
 * - Prefer `gap` on the parent View over margins on each child.
 * - Make anything tappable at least `minTouchTarget` (44) square; use
 *   `hitSlop` on small icons rather than adding spacing around them.
 */
export const spacing = {
  xxs: 4, // icon next to its label, tiny nudges
  xs: 8, // related items, e.g. a title and its subtitle
  sm: 12, // list rows, chips in a row
  md: 16, // screen side margin, card padding (the default)
  lg: 24, // between groups on a screen
  xl: 32, // between major sections
  xxl: 48, // large breathing room, e.g. empty states
} as const;

export const radius = {
  sm: 8, // inputs, chips
  md: 12, // cards
  full: 999, // pill buttons, avatars
} as const;

export const iconSize = {
  sm: 20, // inline with text
  md: 24, // default
  lg: 32, // primary actions, e.g. record / stop
} as const;

/** Minimum tappable size in points (iOS guideline; Android recommends 48). */
export const minTouchTarget = 44;
export type SpacingToken = keyof typeof spacing;
export type RadiusToken = keyof typeof radius;
export type IconSizeToken = keyof typeof iconSize;
