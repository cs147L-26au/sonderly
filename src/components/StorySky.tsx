import { useRouter } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import Svg, { Circle, G, Line } from "react-native-svg";

import { FadeView } from "./FadeView";
import { colors } from "../constants/colors";
import { minTouchTarget, spacing } from "../constants/spacing";
import { themeLabel, type Theme } from "../constants/themes";
import { fonts, typography } from "../constants/typography";
import { isInReview, type SkyStory } from "../data/stories";
import { shortDate } from "../lib/dates";
import {
  type BackgroundStar,
  type ConstellationLine,
  constellationLines,
  LABEL_WIDTH,
  layoutSky,
  STAR_SIZE,
} from "../lib/skyLayout";
import { starScaleAt } from "../lib/starSize";
import { useReduceMotion } from "../lib/useReduceMotion";
import { StarIcon } from "./StarIcon";

const AnimatedLine = Animated.createAnimatedComponent(Line);
const AnimatedG = Animated.createAnimatedComponent(G);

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
  /**
   * Topics picked in the page's filter. Stars and constellations outside
   * them fade (but stay where they are and can still be tapped). Empty or
   * left out: everything shows normally.
   */
  highlightThemes?: Set<Theme>;
};

/** "In review" or "Not approved" for a story others can't see yet, or null. */
function reviewLabel(story: SkyStory): string | null {
  if (isInReview(story.review_status)) return "In review";
  if (story.review_status === "rejected") return "Not approved";
  return null;
}

/** How long the constellation lines take to draw in when the sky opens. */
const DRAW_MS = 1400;

/**
 * A person's stories as stars, scattered across the sky. Fills its parent.
 * One screen holds 8 stars; after that the sky grows upward and scrolls,
 * starting at the top with the newest. Stars never move once placed.
 *
 * Stories on the same topic are joined into a constellation (one shape per
 * topic, src/lib/skyLayout.ts), and the lines draw themselves in when the sky
 * opens. Background stars twinkle and story stars gently breathe.
 *
 * The constellations are only decoration: tapping a star opens its story.
 *
 * A star's size comes from how long its story is, the same way your star
 * grows while you record (src/lib/starSize.ts): STAR_SIZE is the usual size
 * (1:30), short stories are smaller and 2:00 or longer a little bigger. Each
 * star stays centered on its spot, with its label just under it.
 *
 * With a topic filter on (`highlightThemes`), the other topics' stars and
 * lines fade and the chosen constellations get brighter.
 *
 * Your own stories that others can't see yet say so in place of the date,
 * in Daffodil: "Food · In review" (waiting for approval) or "Food · Not
 * approved". It stays one line, so stars keep their spacing. Other people's skies
 * only ever have approved stories (the database hides the rest).
 *
 * With Reduce Motion on, everything is shown still: no drawing in, twinkling
 * or breathing.
 */
export function StorySky({ personId, stories, emptyText, storyRoute, badges, onBadgePress, highlightThemes }: Props) {
  const router = useRouter();
  const [screen, setScreen] = useState({ width: 0, height: 0 });
  const reduceMotion = useReduceMotion();
  const filtering = (highlightThemes?.size ?? 0) > 0;
  const isBright = (theme: string) => !filtering || highlightThemes!.has(theme as Theme);

  const layout = useMemo(
    () =>
      screen.width > 0
        ? layoutSky(
            personId,
            stories.map((s) => s.sky_slot),
            screen,
          )
        : null,
    [personId, stories, screen],
  );
  const lines = useMemo(
    () =>
      layout
        ? constellationLines(
            stories.map((s) => s.theme),
            layout.placements,
          )
        : [],
    [stories, layout],
  );

  const draw = useDrawIn(lines, reduceMotion);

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
          <BackgroundStars stars={layout.stars} width={screen.width} height={layout.height} still={reduceMotion} />
          <View style={styles.empty}>
            <Text style={[typography.body, { textAlign: "center" }]}>{emptyText}</Text>
          </View>
        </View>
      ) : (
        <ScrollView showsVerticalScrollIndicator={false}>
          <View style={{ height: layout.height }}>
            <BackgroundStars stars={layout.stars} width={screen.width} height={layout.height} still={reduceMotion} />
            <Constellations
              lines={lines}
              width={screen.width}
              height={layout.height}
              draw={draw}
              opacityFor={(group) => (!filtering ? 0.3 : isBright(group) ? 0.6 : 0.08)}
            />

            {stories.map((story, i) => {
              const { x, y } = layout.placements[i];
              const review = reviewLabel(story);
              const label = `${themeLabel(story.theme)} · ${review ?? shortDate(story.created_at)}`;
              const unread = badges?.[story.id] ?? 0;
              const size = skyStarSize(story);
              return (
                <FadeView
                  key={story.id}
                  bright={isBright(story.theme)}
                  style={[styles.item, { left: x - LABEL_WIDTH / 2, top: y - size / 2 }]}
                >
                  <Pressable
                    onPress={() => router.push({ pathname: storyRoute, params: { id: story.id } })}
                    accessibilityRole="button"
                    accessibilityLabel={`${themeLabel(story.theme)} story from ${shortDate(story.created_at)}${review ? `, ${review}: only you can see it` : ""}`}
                    accessibilityHint="Opens the story"
                    style={({ pressed }) => ({ alignItems: "center", opacity: pressed ? 0.7 : 1 })}
                  >
                    <BreathingStar size={size} phase={i % 3} still={reduceMotion} />
                    <Text numberOfLines={1} style={[styles.label, review ? styles.review : null]}>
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
                      style={({ pressed }) => [styles.badge, badgePosition(size), { opacity: pressed ? 0.7 : 1 }]}
                    >
                      <Text style={styles.badgeText}>{unread > 9 ? "9+" : unread}</Text>
                    </Pressable>
                  )}
                </FadeView>
              );
            })}
          </View>
        </ScrollView>
      )}
    </View>
  );
}

/**
 * 0 to 1 as the constellation lines draw in. Starts over when the lines
 * change (a new story, or the screen size), and is just 1 with Reduce Motion.
 */
function useDrawIn(lines: ConstellationLine[], still: boolean) {
  const progress = useRef(new Animated.Value(still ? 1 : 0)).current;
  const key = lines.map((l) => `${l.x1},${l.y1},${l.x2},${l.y2}`).join("|");
  useEffect(() => {
    if (still) {
      progress.setValue(1);
      return;
    }
    progress.setValue(0);
    const anim = Animated.timing(progress, {
      toValue: 1,
      duration: DRAW_MS,
      easing: Easing.inOut(Easing.cubic),
      useNativeDriver: false, // SVG line props can't use the native driver
    });
    anim.start();
    return () => anim.stop();
  }, [key, still, progress]);
  return progress;
}

/**
 * The lines between stars of the same topic. Each line traces itself from
 * one star to the next, one after another. Faint, so they don't compete with
 * the stars.
 */
function Constellations({
  lines,
  width,
  height,
  draw,
  opacityFor,
}: {
  lines: ConstellationLine[];
  width: number;
  height: number;
  draw: Animated.Value;
  /** How visible each topic's lines are. */
  opacityFor: (group: string) => number;
}) {
  if (lines.length === 0) return null;
  // Each line takes a share of the draw-in, overlapping the next a little.
  const span = Math.min(1, 2.5 / lines.length);
  const step = lines.length > 1 ? (1 - span) / (lines.length - 1) : 0;

  return (
    <Svg width={width} height={height} style={StyleSheet.absoluteFill} pointerEvents="none">
      {lines.map((l, i) => {
        const start = i * step;
        return (
          <AnimatedLine
            key={`${l.group}-${i}`}
            x1={l.x1}
            y1={l.y1}
            x2={l.x2}
            y2={l.y2}
            stroke={colors.white}
            strokeWidth={1}
            strokeLinecap="round"
            strokeOpacity={opacityFor(l.group)}
            strokeDasharray={[l.length, l.length]}
            strokeDashoffset={draw.interpolate({
              inputRange: [start, start + span],
              outputRange: [l.length, 0],
              extrapolate: "clamp",
            })}
          />
        );
      })}
    </Svg>
  );
}

/** How many background stars twinkle: one in TWINKLE_EVERY. The rest hold still. */
const TWINKLE_EVERY = 3;
/** Three groups that twinkle at different speeds, so it doesn't look like one blink. */
const TWINKLE_MS = [2600, 3400, 4300];

/** The small, faint white dots scattered behind the story stars; some of them twinkle. */
function BackgroundStars({
  stars,
  width,
  height,
  still,
}: {
  stars: BackgroundStar[];
  width: number;
  height: number;
  still: boolean;
}) {
  const twinkles = useLoops(TWINKLE_MS, still);
  const groups: BackgroundStar[][] = [[], [], [], []]; // [steady, twinkle 1, 2, 3]
  stars.forEach((s, i) => groups[i % TWINKLE_EVERY === 0 ? 1 + ((i / TWINKLE_EVERY) % 3) : 0].push(s));

  const dots = (list: BackgroundStar[]) =>
    list.map((s, i) => <Circle key={i} cx={s.x} cy={s.y} r={s.r} fill={colors.white} opacity={s.opacity} />);

  return (
    <Svg width={width} height={height} style={StyleSheet.absoluteFill} pointerEvents="none">
      <G>{dots(groups[0])}</G>
      {twinkles.map((t, g) => (
        <AnimatedG key={g} opacity={t.interpolate({ inputRange: [0, 1], outputRange: [1, 0.25] })}>
          {dots(groups[g + 1])}
        </AnimatedG>
      ))}
    </Svg>
  );
}

/** Story stars' gentle glow: three speeds, so neighboring stars don't pulse together. */
const BREATHE_MS = [2800, 3300, 3900];

/**
 * How big a story's star is drawn. A story with no saved length gets the
 * usual size (every new story saves its length, so this is rare).
 */
function skyStarSize(story: SkyStory) {
  return story.duration_seconds == null ? STAR_SIZE : STAR_SIZE * starScaleAt(story.duration_seconds);
}

/** A story's star, slowly growing and shrinking a little, like it's breathing. */
function BreathingStar({ size, phase, still }: { size: number; phase: number; still: boolean }) {
  const [breath] = useLoops([BREATHE_MS[phase]], still, true);
  return (
    <Animated.View
      style={{ transform: [{ scale: breath.interpolate({ inputRange: [0, 1], outputRange: [1, 1.08] }) }] }}
    >
      <StarIcon size={size} glow />
    </Animated.View>
  );
}

/**
 * Values that ease 0 → 1 → 0 forever, one per duration. They hold at 0 while
 * `still` (Reduce Motion).
 */
function useLoops(durations: number[], still: boolean, nativeDriver = false) {
  const values = useRef(durations.map(() => new Animated.Value(0))).current;
  useEffect(() => {
    if (still) {
      values.forEach((v) => v.setValue(0));
      return;
    }
    const loops = values.map((v, i) =>
      Animated.loop(
        Animated.sequence([
          Animated.timing(v, {
            toValue: 1,
            duration: durations[i] / 2,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: nativeDriver,
          }),
          Animated.timing(v, {
            toValue: 0,
            duration: durations[i] / 2,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: nativeDriver,
          }),
        ]),
      ),
    );
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
    // durations are constants per component
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [still, values, nativeDriver]);
  return values;
}

const BADGE_SIZE = 22;
/**
 * Where the badge's center sits on the star, as a fraction of the star's box.
 * The glowing star only fills the middle of its box, so this is just off the
 * star's upper-right point rather than the box's corner.
 */
const BADGE_CENTER = { x: 0.78, y: 0.22 };

/** Small stars place their badge as if they were this big, so it doesn't cover the star. */
const BADGE_MIN_STAR = 40;

/** Where the badge goes on a star of this size (the star's box is at the top of its item). */
function badgePosition(size: number) {
  const box = Math.max(size, BADGE_MIN_STAR);
  return {
    left: (LABEL_WIDTH - box) / 2 + box * BADGE_CENTER.x - BADGE_SIZE / 2,
    top: (size - box) / 2 + box * BADGE_CENTER.y - BADGE_SIZE / 2,
  };
}

const styles = StyleSheet.create({
  empty: { flex: 1, alignItems: "center", justifyContent: "center", padding: spacing.xxl },
  item: { position: "absolute", width: LABEL_WIDTH, alignItems: "center" },
  badge: {
    position: "absolute",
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
  review: { color: colors.daffodil, opacity: 1 },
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
