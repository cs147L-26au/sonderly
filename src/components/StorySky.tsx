import { useMemo, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import Svg, { Circle } from "react-native-svg";

import { colors } from "../constants/colors";
import { spacing } from "../constants/spacing";
import { themeLabel } from "../constants/themes";
import { fonts, typography } from "../constants/typography";
import type { SkyStory } from "../data/stories";
import { type BackgroundStar, LABEL_WIDTH, layoutSky, STAR_SIZE } from "../lib/skyLayout";
import { StarIcon } from "./StarIcon";

type Props = {
  /** Whose sky this is. Seeds the layout, so each person's sky looks different. */
  personId: string;
  stories: SkyStory[];
  /** Shown when there are no stories yet. */
  emptyText: string;
};

/**
 * A person's stories as stars, scattered across the sky. Fills its parent.
 * One screen holds 8 stars; after that the sky grows upward and scrolls,
 * starting at the top with the newest. Stars never move once placed.
 */
export function StorySky({ personId, stories, emptyText }: Props) {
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
              return (
                <View
                  key={story.id}
                  accessible
                  accessibilityLabel={`${themeLabel(story.theme)} story from ${shortDate(story.created_at)}`}
                  style={[styles.item, { left: x - LABEL_WIDTH / 2, top: y - STAR_SIZE / 2 }]}
                >
                  {/* TODO (S1-18): make this a Pressable that opens the story player */}
                  <StarIcon size={STAR_SIZE} glow />
                  <Text numberOfLines={1} style={styles.label}>
                    {label}
                  </Text>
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

/** "Nov 12", or "Nov 12, 2025" if it's not from this year. */
function shortDate(iso: string) {
  const date = new Date(iso);
  const sameYear = date.getFullYear() === new Date().getFullYear();
  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    ...(sameYear ? {} : { year: "numeric" }),
  });
}

const styles = StyleSheet.create({
  empty: { flex: 1, alignItems: "center", justifyContent: "center", padding: spacing.xxl },
  item: { position: "absolute", width: LABEL_WIDTH, alignItems: "center" },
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
