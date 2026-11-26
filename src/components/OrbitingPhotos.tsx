import { useEffect, useRef, useState } from "react";
import {
  Animated,
  Easing,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { colors } from "../constants/colors";
import { radius, spacing } from "../constants/spacing";
import { typography } from "../constants/typography";
import type { StoryPhoto } from "../data/stories";
import { IconButton } from "./IconButton";
import { CloseIcon } from "./icons";
import { StarIcon } from "./StarIcon";

type Props = {
  photos: StoryPhoto[];
  /** The star breathes gently while the story is playing. */
  playing: boolean;
  /**
   * Scales the star in the middle (1 = normal, 0 = hidden). Used while
   * recording, where the star grows with the recording. Defaults to 1.
   */
  starScale?: Animated.Value | Animated.AnimatedInterpolation<number>;
};

/** One full trip around the star. Slow on purpose: it should feel like drifting. */
const ORBIT_MS = 120_000;
const PHOTO_SIZE = 56;

/**
 * The story's star in the middle, with its photos slowly orbiting around it.
 * Tapping a photo shows it large, with its caption; swipe to see the others.
 * Fills its parent.
 */
export function OrbitingPhotos({ photos, playing, starScale }: Props) {
  const [box, setBox] = useState({ width: 0, height: 0 });
  /** Which photo is open in the viewer, or null when it's closed. */
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  const spin = useRef(new Animated.Value(0)).current;
  const breath = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(spin, { toValue: 1, duration: ORBIT_MS, easing: Easing.linear, useNativeDriver: true }),
    );
    loop.start();
    return () => loop.stop();
  }, [spin]);

  useEffect(() => {
    if (!playing) {
      Animated.timing(breath, { toValue: 0, duration: 600, useNativeDriver: true }).start();
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(breath, { toValue: 1, duration: 2000, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(breath, { toValue: 0, duration: 2000, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [playing, breath]);

  const side = Math.min(box.width, box.height);
  const starSize = side * 0.5;
  const orbitRadius = side / 2 - PHOTO_SIZE / 2 - spacing.xs;
  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] });
  // Photos spin the other way at the same speed, so they stay upright.
  const counterRotate = spin.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "-360deg"] });
  const breathScale = breath.interpolate({ inputRange: [0, 1], outputRange: [1, 1.06] });
  const scale = starScale ? Animated.multiply(breathScale, starScale) : breathScale;

  return (
    <View style={styles.fill} onLayout={(e) => setBox(e.nativeEvent.layout)}>
      {side > 0 && (
        <View style={{ width: side, height: side }}>
          {/* The orbit path the photos travel along */}
          <View
            pointerEvents="none"
            style={[
              styles.orbit,
              {
                left: side / 2 - orbitRadius,
                top: side / 2 - orbitRadius,
                width: orbitRadius * 2,
                height: orbitRadius * 2,
                borderRadius: orbitRadius,
              },
            ]}
          />

          <Animated.View style={[styles.center, { transform: [{ scale }] }]} pointerEvents="none">
            <StarIcon size={starSize} glow />
          </Animated.View>

          <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ rotate }] }]}>
            {photos.map((photo, i) => {
              // Spread evenly, starting at the top.
              const angle = (i / photos.length) * 2 * Math.PI - Math.PI / 2;
              const left = side / 2 + orbitRadius * Math.cos(angle) - PHOTO_SIZE / 2;
              const top = side / 2 + orbitRadius * Math.sin(angle) - PHOTO_SIZE / 2;
              return (
                <Animated.View
                  key={photo.id}
                  style={{ position: "absolute", left, top, transform: [{ rotate: counterRotate }] }}
                >
                  <Pressable
                    onPress={() => setOpenIndex(i)}
                    accessibilityRole="imagebutton"
                    accessibilityLabel={
                      photo.caption ? `Photo ${i + 1}: ${photo.caption}` : `Photo ${i + 1} of ${photos.length}`
                    }
                    accessibilityHint="Shows the photo larger"
                    style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
                  >
                    <Image source={{ uri: photo.url }} style={styles.thumb} />
                  </Pressable>
                </Animated.View>
              );
            })}
          </Animated.View>
        </View>
      )}

      <PhotoViewer photos={photos} startIndex={openIndex} onClose={() => setOpenIndex(null)} />
    </View>
  );
}

/**
 * The story's photos shown large over everything. The tapped photo
 * (`startIndex`) comes first, then the ones after it, wrapping around to the
 * ones before it. Swipe sideways between photos. The X or a tap on the dark area closes it;
 * a tap on the photo itself does nothing.
 */
function PhotoViewer({
  photos,
  startIndex,
  onClose,
}: {
  photos: StoryPhoto[];
  startIndex: number | null;
  onClose: () => void;
}) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [index, setIndex] = useState(0);

  // Each time the viewer opens, start back at the first page.
  useEffect(() => {
    if (startIndex !== null) setIndex(0);
  }, [startIndex]);

  const ordered = startIndex === null ? photos : [...photos.slice(startIndex), ...photos.slice(0, startIndex)];

  const maxW = width - spacing.md * 2;
  const maxH = height - insets.top - insets.bottom - 200; // leave room for the X, caption and dots

  return (
    <Modal visible={startIndex !== null} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.backdrop}>
        {startIndex !== null && (
          <ScrollView
            horizontal
            pagingEnabled
            scrollEnabled={photos.length > 1}
            showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={(e) => setIndex(Math.round(e.nativeEvent.contentOffset.x / width))}
          >
            {ordered.map((photo, i) => {
              const aspect = photo.width && photo.height ? photo.width / photo.height : 1;
              const imgW = Math.min(maxW, maxH * aspect);
              return (
                // The page around the photo is dark backdrop: tapping it closes.
                <Pressable key={photo.id} onPress={onClose} accessible={false} style={[styles.page, { width, height }]}>
                  {/* Catches taps on the photo so they don't close the viewer. */}
                  <Pressable onPress={() => {}} accessible={false}>
                    <Image
                      source={{ uri: photo.url }}
                      style={{ width: imgW, height: imgW / aspect, borderRadius: radius.md }}
                      resizeMode="cover"
                      accessible
                      accessibilityLabel={
                        photo.caption
                          ? `Photo ${i + 1} of ${photos.length}: ${photo.caption}`
                          : `Photo ${i + 1} of ${photos.length}`
                      }
                    />
                  </Pressable>
                  {photo.caption ? <Text style={[typography.body, styles.caption]}>{photo.caption}</Text> : null}
                </Pressable>
              );
            })}
          </ScrollView>
        )}

        <View style={[styles.close, { top: insets.top + spacing.xs }]}>
          <IconButton icon={CloseIcon} label="Close photo" onPress={onClose} />
        </View>

        {photos.length > 1 && (
          <View
            style={[styles.dots, { bottom: insets.bottom + spacing.lg }]}
            pointerEvents="none"
            importantForAccessibility="no-hide-descendants"
            accessibilityElementsHidden
          >
            {ordered.map((photo, i) => (
              <View key={photo.id} style={[styles.dot, i === index && styles.dotActive]} />
            ))}
          </View>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  // alignSelf: stretch so it still fills a parent that centers its children;
  // otherwise it would shrink to 0 wide and draw nothing.
  fill: { flex: 1, alignSelf: "stretch", alignItems: "center", justifyContent: "center" },
  center: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, alignItems: "center", justifyContent: "center" },
  orbit: {
    position: "absolute",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.35)",
  },
  thumb: {
    width: PHOTO_SIZE,
    height: PHOTO_SIZE,
    borderRadius: radius.full,
    borderWidth: 2,
    borderColor: colors.white,
    backgroundColor: colors.dusk,
  },
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.88)" },
  page: { alignItems: "center", justifyContent: "center", padding: spacing.md, gap: spacing.md },
  close: { position: "absolute", right: spacing.md },
  dots: { position: "absolute", left: 0, right: 0, flexDirection: "row", justifyContent: "center", gap: spacing.xs },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: "rgba(255,255,255,0.35)" },
  dotActive: { backgroundColor: colors.white },
  caption: { textAlign: "center", paddingHorizontal: spacing.md },
});
