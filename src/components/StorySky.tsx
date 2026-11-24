import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import Svg, { Circle } from "react-native-svg";

import { colors } from "../constants/colors";
import { minTouchTarget, spacing } from "../constants/spacing";
import { themeLabel } from "../constants/themes";
import { fonts, typography } from "../constants/typography";
import type { SkyStory } from "../data/stories";
import { shortDate } from "../lib/dates";
import { type BackgroundStar, LABEL_WIDTH, layoutSky, STAR_SIZE } from "../lib/skyLayout";
import { StarIcon } from "./StarIcon";

type Props = {
  /** Whose sky this is. Seeds the layout, so each person's sky looks different. */
  personId: string;
  stories: SkyStory[];
  /** Shown when there are no stories yet. */
  emptyText: string;
  /** Where tapping a star goes: the story screen inside the current tab, so the tab bar stays. */
  storyRoute: "/story/[id]" | "/explore/story/[id]";
  /** Unread comment counts by story id: those stars get a red badge with the number. */
  badges?: Record<string, number>;
  /** Tapping a star's badge. Tapping the star itself still opens the story. */
  onBadgePress?: (storyId: string) => void;
};

/**
 * A person's stories as stars, scattered across the sky. Fills its parent.
 * One screen holds 8 stars; after that the sky grows upward and scrolls,
 * starting at the top with the newest. Stars never move once placed.
 */
export function StorySky({ personId, stories, emptyText, storyRoute, badges, onBadgePress }: Props) {
  const router = useRouter();
  const [screen, setScreen] = useState({ width: 0, height: 0 });

  const layout = useMemo(
    () =>
      screen.width > 0
        ? layoutSky(personId, stories.map((s) => s.sky_slot), screen)
        : null,
    [personId, stories, screen],
  );

  return (
    <View
      style={{ flex: 1 }}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        setScreen({ width, height });
      }}
    >
      {!layout ? null : stories.length === 0 ? (
        // An empty sky still gets its small background stars.
        <View style={{ flex: 1 }}>
          <BackgroundStars stars={layout.stars} width={screen.width} height={layout.height} />
          <View style={styles.empty}>
            <Text style={[typography.body, { textAlign: "center" }]}>{emptyText}</Text>
          </View>
        </View>
      ) : (
        <ScrollView showsVerticalScrollIndicator={false}>
          <View style={{ height: layout.height }}>
            <BackgroundStars stars={layout.stars} width={screen.width} height={layout.height} />

            {stories.map((story, i) => {
              const { x, y } = layout.placements[i];
              const label = `${themeLabel(story.theme)} · ${shortDate(story.created_at)}`;
              const unread = badges?.[story.id] ?? 0;
              return (
                <View key={story.id} style={[styles.item, { left: x - LABEL_WIDTH / 2, top: y - STAR_SIZE / 2 }]}>
                  <Pressable
                    onPress={() => router.push({ pathname: storyRoute, params: { id: story.id } })}
                    accessibilityRole="button"
                    accessibilityLabel={`${themeLabel(story.theme)} story from ${shortDate(story.created_at)}`}
                    accessibilityHint="Opens the story"
                    style={({ pressed }) => ({ alignItems: "center", opacity: pressed ? 0.7 : 1 })}
                  >
                    <StarIcon size={STAR_SIZE} glow />
                    <Text numberOfLines={1} style={styles.label}>
                      {label}
                    </Text>
                  </Pressable>

                  {unread > 0 && (
                    <Pressable
                      onPress={() => onBadgePress?.(story.id)}
                      disabled={!onBadgePress}
                      accessibilityRole="button"
                      accessibilityLabel={`${unread} new ${unread === 1 ? "comment" : "comments"}`}
                      accessibilityHint="Opens the comments on this story"
                      hitSlop={(minTouchTarget - BADGE_SIZE) / 2}
                      style={({ pressed }) => [styles.badge, { opacity: pressed ? 0.7 : 1 }]}
                    >
                      <Text style={styles.badgeText}>{unread > 9 ? "9+" : unread}</Text>
                    </Pressable>
                  )}
                </View>
              );
            })}
          </View>
        </ScrollView>
      )}
    </View>
  );
}

/** The small, faint white dots scattered behind the story stars. */
function BackgroundStars({ stars, width, height }: { stars: BackgroundStar[]; width: number; height: number }) {
  return (
    <Svg width={width} height={height} style={StyleSheet.absoluteFill} pointerEvents="none">
      {stars.map((s, i) => (
        <Circle key={i} cx={s.x} cy={s.y} r={s.r} fill={colors.white} opacity={s.opacity} />
      ))}
    </Svg>
  );
}

const BADGE_SIZE = 22;
/**
 * Where the badge's center sits on the star, as a fraction of the star's box.
 * The glowing star only fills the middle of its box, so this is just off the
 * star's upper-right point rather than the box's corner.
 */
const BADGE_CENTER = { x: 0.78, y: 0.22 };

const styles = StyleSheet.create({
  empty: { flex: 1, alignItems: "center", justifyContent: "center", padding: spacing.xxl },
  item: { position: "absolute", width: LABEL_WIDTH, alignItems: "center" },
  badge: {
    position: "absolute",
    left: (LABEL_WIDTH - STAR_SIZE) / 2 + STAR_SIZE * BADGE_CENTER.x - BADGE_SIZE / 2,
    top: STAR_SIZE * BADGE_CENTER.y - BADGE_SIZE / 2,
    minWidth: BADGE_SIZE,
    height: BADGE_SIZE,
    paddingHorizontal: 5,
    borderRadius: BADGE_SIZE / 2,
    backgroundColor: colors.red,
    borderWidth: 2,
    borderColor: colors.plum,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: { fontFamily: fonts.semiBold, fontSize: 11, lineHeight: 14, color: colors.white },
  label: {
    fontSize: 12,
    lineHeight: 16,
    fontFamily: fonts.semiBold,
    color: colors.white,
    opacity: 0.85,
    textAlign: "center",
    textShadowColor: "rgba(0,0,0,0.6)",
    textShadowRadius: 4,
  },
});
