import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Circle } from "react-native-svg";

import { PanView } from "../../../components/PanView";
import { ScreenHeader } from "../../../components/ScreenHeader";
import { SkyBackground } from "../../../components/SkyBackground";
import { colors } from "../../../constants/colors";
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
 */
export default function ExploreScreen() {
  const router = useRouter();
  const userId = useUserId();
  const [galaxies, setGalaxies] = useState<ExploreGalaxy[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [screen, setScreen] = useState({ width: 0, height: 0 });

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

  const openGalaxy = (g: ExploreGalaxy) =>
    router.push({ pathname: "/explore/galaxy/[id]", params: { id: g.id, name: displayName(g) } });

  return (
    <View style={{ flex: 1, backgroundColor: colors.plum }}>
      {/* First, so the sky also runs under the top bar. */}
      <SkyBackground />
      <ScreenHeader title="Explore" />

      <TourTarget id="explore-sky" style={{ flex: 1 }}>
      <View
        style={{ flex: 1 }}
        onLayout={(e) => {
          const { width, height } = e.nativeEvent.layout;
          setScreen({ width, height });
        }}
      >

        {error ? (
          <Message text={error} />
        ) : galaxies === null || layout === null ? (
          <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
            <ActivityIndicator color={colors.daffodil} />
          </View>
        ) : galaxies.length === 0 ? (
          <Message text="No galaxies yet. When others share stories, their galaxies will appear here." />
        ) : (
          <PanView contentWidth={layout.width} contentHeight={layout.height}>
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
              <Galaxy key={g.id} galaxy={g} place={layout.placements[i]} onPress={() => openGalaxy(g)} />
            ))}
          </PanView>
        )}
      </View>
      </TourTarget>
    </View>
  );
}

function Galaxy({
  galaxy,
  place,
  onPress,
}: {
  galaxy: ExploreGalaxy;
  place: GalaxyPlacement;
  onPress: () => void;
}) {
  const name = displayName(galaxy);
  // Height of the art once rotated, so the label sits just below it.
  const rad = (place.rotationDeg * Math.PI) / 180;
  const extentY = Math.abs(place.width * Math.sin(rad)) + Math.abs(place.height * Math.cos(rad));
  const stories = `${galaxy.storyCount} ${galaxy.storyCount === 1 ? "story" : "stories"}`;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${name}'s galaxy, ${stories}`}
      style={({ pressed }) => ({
        position: "absolute",
        left: place.x - LABEL_WIDTH / 2,
        top: place.y - extentY / 2,
        width: LABEL_WIDTH,
        alignItems: "center",
        opacity: pressed ? 0.7 : 1,
      })}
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
    </Pressable>
  );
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
});
