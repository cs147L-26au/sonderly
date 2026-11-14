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

export type Theme = (typeof THEMES)[number]["id"];

export function themeLabel(theme: Theme): string {
  return THEMES.find((t) => t.id === theme)?.label ?? theme;
}
