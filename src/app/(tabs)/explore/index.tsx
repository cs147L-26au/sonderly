import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Circle } from "react-native-svg";

import { FadeView } from "../../../components/FadeView";
import { FilterChips, filterSummary, SearchBar, searchKey, topicsParam } from "../../../components/FilterChips";
import { IconButton } from "../../../components/IconButton";
import { CloseIcon, SearchIcon } from "../../../components/icons";
import { PanView } from "../../../components/PanView";
import { ScreenHeader } from "../../../components/ScreenHeader";
import { SkyBackground } from "../../../components/SkyBackground";
import { colors } from "../../../constants/colors";
import { STORY_THEMES, themeLabel, type Theme } from "../../../constants/themes";
import { spacing } from "../../../constants/spacing";
import { fonts, typography } from "../../../constants/typography";
import { galaxyDisplayName as displayName, getExploreGalaxies, type ExploreGalaxy } from "../../../data/profiles";
import { useUserId } from "../../../lib/auth";
import { layoutGalaxies, type GalaxyPlacement } from "../../../lib/exploreLayout";
import { TourTarget } from "../../../lib/tour";

const GALAXY_ART = require("../../../../assets/galaxy.png");
const LABEL_WIDTH = 140;

/**
 * Explore (S1-14): a big space you drag around in any direction. Each galaxy
 * is someone who has shared at least one story; more stories = bigger galaxy.
 * Tapping a galaxy opens that person's Galaxy screen.
 *
 * Topic chips fade the galaxies with no stories in the chosen topics (they
 * stay put, so the map doesn't reshuffle). The magnifier searches by galaxy
 * name or @username and glides to the first match. The search, chips and
 * the "Food: 4 of 12 galaxies" line are part of the top bar, on the same sky
 * as the rest of the page. The map starts below the bar and is clipped
 * there, so galaxies never slide under the filters.
 */
export default function ExploreScreen() {
  const router = useRouter();
  const userId = useUserId();
  const [galaxies, setGalaxies] = useState<ExploreGalaxy[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [screen, setScreen] = useState({ width: 0, height: 0 });
  const [topics, setTopics] = useState<Set<Theme>>(new Set());
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState("");

  // Reload whenever the tab is opened, so new storytellers show up.
  useFocusEffect(
    useCallback(() => {
      setError(null);
      getExploreGalaxies(userId)
        .then(setGalaxies)
        .catch((e: Error) => setError(e.message));
    }, [userId]),
  );

  const layout = useMemo(
    () => (galaxies && screen.width > 0 ? layoutGalaxies(galaxies, screen) : null),
    [galaxies, screen],
  );

  /** How many galaxies have stories in each topic, for the chips. */
  const counts = useMemo(() => {
    const c: Partial<Record<Theme, number>> = {};
    for (const t of STORY_THEMES) c[t.id] = (galaxies ?? []).filter((g) => g.themeCounts[t.id]).length;
    return c;
  }, [galaxies]);

  /** Which galaxies pass the filters. */
  const matches = useMemo(() => {
    const q = searchKey(query);
    return (galaxies ?? []).map(
      (g) =>
        (topics.size === 0 || [...topics].some((t) => g.themeCounts[t])) &&
        (!q || g.username.toLowerCase().includes(q) || (g.galaxy_name ?? "").toLowerCase().includes(q)),
    );
  }, [galaxies, topics, query]);
  const matchCount = matches.filter(Boolean).length;
  const summary = filterSummary(topics, query, matchCount, galaxies?.length ?? 0, {
    one: "galaxy",
    many: "galaxies",
  });

  // While searching, glide to the first match.
  const firstMatch = searchKey(query) && layout ? matches.indexOf(true) : -1;
  const focus = useMemo(
    () => (firstMatch >= 0 && layout ? { x: layout.placements[firstMatch].x, y: layout.placements[firstMatch].y } : null),
    [firstMatch, layout],
  );

  const openGalaxy = (g: ExploreGalaxy) =>
    router.push({
      pathname: "/explore/galaxy/[id]",
      // The galaxy opens with the same topics on.
      params: { id: g.id, name: displayName(g), topics: topicsParam(topics) },
    });

  return (
    <View
      style={{ flex: 1, backgroundColor: colors.plum }}
      // The galaxy layout is sized from the whole screen, not the map below
      // the top bar, so the bar growing (search, the filter line) doesn't
      // reshuffle the galaxies.
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        setScreen({ width, height });
      }}
    >
      <SkyBackground />

      {/* The top bar, with the filters in it. The map starts below it. */}
      <View style={{ paddingBottom: spacing.xs }}>
        <ScreenHeader
          title="Explore"
          right={
            <IconButton
              icon={searching ? CloseIcon : SearchIcon}
              label={searching ? "Close search" : "Search galaxies"}
              onPress={() => {
                if (searching) setQuery("");
                setSearching(!searching);
              }}
            />
          }
        />
        {galaxies && galaxies.length > 0 && (
          <>
            {searching && (
              <SearchBar
                value={query}
                onChangeText={setQuery}
                placeholder="@usernames"
                accessibilityLabel="Search galaxies by @username"
                autoFocus
              />
            )}
            <FilterChips selected={topics} onChange={setTopics} counts={counts} />
            {summary && (
              <Text style={[typography.caption, styles.summary]} accessibilityLiveRegion="polite">
                {matchCount === 0 ? `${summary}. Try another topic or search.` : summary}
              </Text>
            )}
          </>
        )}
      </View>

      <TourTarget id="explore-sky" style={{ flex: 1 }}>
        {error ? (
          <Message text={error} />
        ) : galaxies === null || layout === null ? (
          <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
            <ActivityIndicator color={colors.daffodil} />
          </View>
        ) : galaxies.length === 0 ? (
          <Message text="No galaxies yet. When others share stories, their galaxies will appear here." />
        ) : (
          <PanView contentWidth={layout.width} contentHeight={layout.height} focus={focus}>
            <Svg
              width={layout.width}
              height={layout.height}
              style={StyleSheet.absoluteFill}
              pointerEvents="none"
            >
              {layout.stars.map((s, i) => (
                <Circle key={i} cx={s.x} cy={s.y} r={s.r} fill={colors.white} opacity={s.opacity} />
              ))}
            </Svg>

            {galaxies.map((g, i) => (
              <Galaxy
                key={g.id}
                galaxy={g}
                place={layout.placements[i]}
                match={matches[i]}
                topics={topics}
                onPress={() => openGalaxy(g)}
              />
            ))}
          </PanView>
        )}
      </TourTarget>
    </View>
  );
}

function Galaxy({
  galaxy,
  place,
  match,
  topics,
  onPress,
}: {
  galaxy: ExploreGalaxy;
  place: GalaxyPlacement;
  /** Passes the filters. Galaxies that don't are faded and can't be tapped. */
  match: boolean;
  /** Topics picked in the filter: the label then counts only those stories. */
  topics: Set<Theme>;
  onPress: () => void;
}) {
  const name = displayName(galaxy);
  // Height of the art once rotated, so the label sits just below it.
  const rad = (place.rotationDeg * Math.PI) / 180;
  const extentY = Math.abs(place.width * Math.sin(rad)) + Math.abs(place.height * Math.cos(rad));
  const stories = storiesLabel(galaxy, topics);

  return (
    <FadeView
      bright={match}
      style={{
        position: "absolute",
        left: place.x - LABEL_WIDTH / 2,
        top: place.y - extentY / 2,
        width: LABEL_WIDTH,
      }}
    >
      <Pressable
        onPress={onPress}
        disabled={!match}
        accessibilityRole="button"
        accessibilityLabel={`${name}'s galaxy, ${stories}`}
        accessibilityState={{ disabled: !match }}
        accessibilityElementsHidden={!match}
        importantForAccessibility={match ? "auto" : "no-hide-descendants"}
        style={({ pressed }) => ({ alignItems: "center", opacity: pressed ? 0.7 : 1 })}
      >
        <View style={{ height: extentY, justifyContent: "center", alignItems: "center" }}>
          <Image
            source={GALAXY_ART}
            style={{
              width: place.width,
              height: place.height,
              transform: [{ rotate: `${place.rotationDeg}deg` }, { scaleX: place.flipped ? -1 : 1 }],
            }}
            resizeMode="contain"
          />
        </View>
        <Text numberOfLines={1} style={[typography.body, styles.label]}>
          {name}
        </Text>
        {/* With a topic picked, how many of their stories are in it. */}
        {match && topics.size > 0 && (
          <Text numberOfLines={1} style={[typography.caption, styles.count]}>
            {stories}
          </Text>
        )}
      </Pressable>
    </FadeView>
  );
}

/** "3 stories", or with topics picked, just those: "2 food stories". */
function storiesLabel(galaxy: ExploreGalaxy, topics: Set<Theme>) {
  if (topics.size === 0) return `${galaxy.storyCount} ${galaxy.storyCount === 1 ? "story" : "stories"}`;
  const n = [...topics].reduce((sum, t) => sum + (galaxy.themeCounts[t] ?? 0), 0);
  const topic = topics.size === 1 ? `${themeLabel([...topics][0]).toLowerCase()} ` : "";
  return `${n} ${topic}${n === 1 ? "story" : "stories"}`;
}

function Message({ text }: { text: string }) {
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: spacing.xxl }}>
      <Text style={[typography.body, { textAlign: "center" }]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  label: {
    marginTop: spacing.xxs,
    fontSize: 14,
    lineHeight: 18,
    fontFamily: fonts.semiBold,
    textAlign: "center",
    textShadowColor: "rgba(0,0,0,0.6)",
    textShadowRadius: 4,
  },
  count: {
    textAlign: "center",
    color: colors.daffodil,
    textShadowColor: "rgba(0,0,0,0.6)",
    textShadowRadius: 4,
  },
  summary: {
    paddingHorizontal: spacing.md,
    color: colors.mutedText,
  },
});
