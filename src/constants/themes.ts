/**
 * The 6 story themes. The ids match the `story_theme` list in the database.
 * Theme colors and icons can be added here once they're designed.
 *
 *   import { THEMES, themeLabel } from "../constants/themes";
 */
export const THEMES = [
  { id: "food", label: "Food" },
  { id: "music", label: "Music" },
  { id: "beliefs", label: "Beliefs" },
  { id: "dance", label: "Dance" },
  { id: "fashion", label: "Fashion" },
  { id: "heritage", label: "Heritage" },
] as const;

/**
 * For stories with a prompt the person wrote themselves and no topic picked.
 * Not one of the Share tiles (there are no prompts of ours for it), but it
 * shows up in skies and filters like any other topic.
 */
export const OTHER_THEME = { id: "other", label: "Other" } as const;

/** Every topic a story can have: the 6 above plus Other. Use this for filters and counts. */
export const STORY_THEMES = [...THEMES, OTHER_THEME] as const;

export type Theme = (typeof STORY_THEMES)[number]["id"];

export function themeLabel(theme: Theme): string {
  return STORY_THEMES.find((t) => t.id === theme)?.label ?? theme;
}
