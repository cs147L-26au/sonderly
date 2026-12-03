/**
 * Topic filters: a sideways-scrolling row of chips, "All" plus each topic.
 * More than one topic can be on at once. Nothing on (an empty set) means All.
 *
 *   const [topics, setTopics] = useState<Set<Theme>>(new Set());
 *   <FilterChips selected={topics} onChange={setTopics} counts={counts} />
 *
 * Put it under the page's ScreenHeader (or its <Breadcrumbs />), on the sky.
 * Selected chips are inverted like the Share topic tiles: white with plum text.
 *
 * Filters carry over to the next page: pass topicsParam(selected) as the
 * `topics` route param, and read it with parseTopicsParam, so e.g. picking
 * Music on Explore opens a Galaxy with only Music on. It's one-way: changing
 * the filter there doesn't change the page you came from.
 *
 * Also here: SkyTopicFilter (chips for a person's sky, only their topics),
 * SearchBar (a one-line search field for the same spot) and
 * filterSummary (the "4 of 12 galaxies" line under the chips).
 */
import { useMemo, useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";

import { CloseIcon, SearchIcon } from "./icons";
import { colors } from "../constants/colors";
import { iconSize, minTouchTarget, radius, spacing } from "../constants/spacing";
import { OTHER_THEME, STORY_THEMES, THEMES, themeLabel, type Theme } from "../constants/themes";
import { typography } from "../constants/typography";

const CHIP_HEIGHT = 34;

/** iOS's standard search field: 36pt tall, 17pt text and icon, 10pt corners. */
const SEARCH_HEIGHT = 36;
const SEARCH_TEXT = 17;
const SEARCH_RADIUS = 10;

type Props = {
  selected: Set<Theme>;
  onChange: (next: Set<Theme>) => void;
  /**
   * Which topics to offer, in this order. Defaults to the 6 topics, plus
   * Other once anything is in it (or it's on).
   */
  themes?: readonly Theme[];
  /**
   * How many things are in each topic, shown on the chip ("Food · 3").
   * A topic with 0 is greyed out and can't be turned on.
   */
  counts?: Partial<Record<Theme, number>>;
};

export function FilterChips({ selected, onChange, themes, counts }: Props) {
  const showOther = (counts?.[OTHER_THEME.id] ?? 0) > 0 || selected.has(OTHER_THEME.id);
  const offered: readonly Theme[] =
    themes ?? [...THEMES.map((t) => t.id), ...(showOther ? [OTHER_THEME.id] : [])];
  const toggle = (t: Theme) => {
    const next = new Set(selected);
    if (next.has(t)) next.delete(t);
    else next.add(t);
    onChange(next);
  };

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      style={{ flexGrow: 0 }}
      contentContainerStyle={{ paddingHorizontal: spacing.md, paddingVertical: spacing.xs, gap: spacing.xs }}
    >
      <Chip label="All" selected={selected.size === 0} onPress={() => onChange(new Set())} />
      {offered.map((t) => {
        const count = counts?.[t];
        const on = selected.has(t);
        return (
          <Chip
            key={t}
            label={count === undefined ? themeLabel(t) : `${themeLabel(t)} · ${count}`}
            accessibilityLabel={
              count === undefined ? themeLabel(t) : `${themeLabel(t)}, ${count}`
            }
            selected={on}
            // Always let a selected chip be turned off, even if its count drops to 0.
            disabled={count === 0 && !on}
            onPress={() => toggle(t)}
          />
        );
      })}
    </ScrollView>
  );
}

function Chip({
  label,
  accessibilityLabel,
  selected,
  disabled = false,
  onPress,
}: {
  label: string;
  accessibilityLabel?: string;
  selected: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="togglebutton"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ checked: selected, disabled }}
      hitSlop={{ top: (minTouchTarget - CHIP_HEIGHT) / 2, bottom: (minTouchTarget - CHIP_HEIGHT) / 2 }}
      style={({ pressed }) => ({
        height: CHIP_HEIGHT,
        justifyContent: "center",
        paddingHorizontal: spacing.sm,
        borderRadius: radius.full,
        backgroundColor: selected ? colors.white : colors.card,
        opacity: disabled ? 0.4 : pressed ? 0.7 : 1,
      })}
    >
      <Text style={[typography.bodySmall, { color: selected ? colors.plum : colors.white }]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

/**
 * A one-line search field for the top of a page, with a clear button.
 * Sized like the iOS search field, so it reads as smaller than the page title.
 */
export function SearchBar({
  value,
  onChangeText,
  placeholder,
  accessibilityLabel,
  autoFocus,
}: {
  value: string;
  onChangeText: (text: string) => void;
  placeholder: string;
  /** What a screen reader calls the field, when the placeholder alone is too short. Defaults to the placeholder. */
  accessibilityLabel?: string;
  autoFocus?: boolean;
}) {
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.xs,
        marginHorizontal: spacing.md,
        marginTop: spacing.xs,
        // With the chips' own top padding, a 12pt gap between search and filters.
        marginBottom: spacing.xxs,
        paddingLeft: spacing.xs,
        height: SEARCH_HEIGHT,
        backgroundColor: colors.white,
        borderRadius: SEARCH_RADIUS,
      }}
    >
      <SearchIcon size={SEARCH_TEXT} color={colors.dusk} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.dusk}
        accessibilityLabel={accessibilityLabel ?? placeholder}
        autoFocus={autoFocus}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
        style={{
          flex: 1,
          alignSelf: "stretch",
          fontSize: SEARCH_TEXT,
          fontFamily: typography.bodySmall.fontFamily,
          letterSpacing: typography.bodySmall.letterSpacing,
          color: colors.spaceGray,
          paddingVertical: 0,
        }}
      />
      {value.length > 0 && (
        <Pressable
          onPress={() => onChangeText("")}
          accessibilityRole="button"
          accessibilityLabel="Clear search"
          // Still a full 44pt target, though the field is only 36pt tall.
          hitSlop={(minTouchTarget - SEARCH_HEIGHT) / 2}
          style={{ width: SEARCH_HEIGHT, height: SEARCH_HEIGHT, alignItems: "center", justifyContent: "center" }}
        >
          <CloseIcon size={SEARCH_TEXT - 1} color={colors.dusk} />
        </Pressable>
      )}
    </View>
  );
}

/**
 * The line under the filters saying what they leave, e.g. "Food: 4 of 12
 * galaxies". Null when no filter is on, so nothing is shown.
 */
export function filterSummary(
  selected: Set<Theme>,
  query: string,
  matching: number,
  total: number,
  noun: { one: string; many: string },
): string | null {
  const parts = [...selected].map(themeLabel);
  if (query.trim()) parts.push(`"${query.trim()}"`);
  if (parts.length === 0) return null;
  return `${parts.join(", ")}: ${matching} of ${total} ${total === 1 ? noun.one : noun.many}`;
}

/** Topics as a route param ("music,food"), or undefined when none are on. */
export function topicsParam(selected: Set<Theme>): string | undefined {
  return selected.size > 0 ? [...selected].join(",") : undefined;
}

/** Reads a `topics` route param back into a set, ignoring anything that isn't a topic. */
export function parseTopicsParam(param: string | string[] | undefined): Set<Theme> {
  const text = Array.isArray(param) ? param.join(",") : (param ?? "");
  const known = new Set<string>(STORY_THEMES.map((t) => t.id));
  return new Set(text.split(",").filter((t): t is Theme => known.has(t)));
}

/** Normalizes text for search: lowercase, no leading @ or extra spaces. */
export function searchKey(text: string) {
  return text.trim().toLowerCase().replace(/^@/, "");
}

/**
 * Topic filter state for a sky: which of this person's topics are on, and
 * how many stories each has. Only offers topics they've posted in, and drops
 * a picked topic if its last story goes away.
 */
export function useSkyTopics(stories: { theme: Theme }[] | null | undefined, initial?: Set<Theme>) {
  const [picked, setPicked] = useState<Set<Theme>>(() => new Set(initial));
  const { themes, counts } = useMemo(() => {
    const c: Partial<Record<Theme, number>> = {};
    for (const s of stories ?? []) c[s.theme] = (c[s.theme] ?? 0) + 1;
    return { themes: STORY_THEMES.map((t) => t.id).filter((t) => c[t]), counts: c };
  }, [stories]);
  const selected = useMemo(() => new Set([...picked].filter((t) => counts[t])), [picked, counts]);
  return { selected, setSelected: setPicked, themes, counts };
}

/**
 * Chips for filtering a sky by topic, plus how many stars match. Shows
 * nothing when the person has stories in fewer than 2 topics.
 */
export function SkyTopicFilter({
  selected,
  setSelected,
  themes,
  counts,
}: ReturnType<typeof useSkyTopics>) {
  if (themes.length < 2) return null;
  const total = themes.reduce((n, t) => n + (counts[t] ?? 0), 0);
  const matching = selected.size === 0 ? total : [...selected].reduce((n, t) => n + (counts[t] ?? 0), 0);
  const summary = filterSummary(selected, "", matching, total, { one: "star", many: "stars" });
  return (
    <View>
      <FilterChips selected={selected} onChange={setSelected} themes={themes} counts={counts} />
      {summary && (
        <Text
          style={[typography.caption, { paddingHorizontal: spacing.md, color: colors.mutedText }]}
          accessibilityLiveRegion="polite"
        >
          {summary}
        </Text>
      )}
    </View>
  );
}
