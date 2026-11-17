import { useEffect, useRef, useState } from "react";
import {
  Animated,
  Easing,
  Image,
  Modal,
  Pressable,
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
import { StarIcon } from "./StarIcon";

type Props = {
  photos: StoryPhoto[];
  /** The star breathes gently while the story is playing. */
  playing: boolean;
};

/** One full trip around the star. Slow on purpose: it should feel like drifting. */
const ORBIT_MS = 120_000;
const PHOTO_SIZE = 72;

/**
 * The story's star in the middle, with its photos slowly orbiting around it.
 * Tapping a photo shows it large, with its caption. Fills its parent.
 */
export function OrbitingPhotos({ photos, playing }: Props) {
  const [box, setBox] = useState({ width: 0, height: 0 });
  const [open, setOpen] = useState<StoryPhoto | null>(null);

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
  const scale = breath.interpolate({ inputRange: [0, 1], outputRange: [1, 1.06] });

  return (
    <View style={styles.fill} onLayout={(e) => setBox(e.nativeEvent.layout)}>
      {side > 0 && (
        <View style={{ width: side, height: side }}>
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
                    onPress={() => setOpen(photo)}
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

      <PhotoViewer photo={open} onClose={() => setOpen(null)} />
    </View>
  );
}

/** A photo shown large over everything. Tap anywhere to close. */
function PhotoViewer({ photo, onClose }: { photo: StoryPhoto | null; onClose: () => void }) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const aspect = photo?.width && photo?.height ? photo.width / photo.height : 1;
  const maxW = width - spacing.md * 2;
  const maxH = height - insets.top - insets.bottom - 200; // leave room for the caption
  const imgW = Math.min(maxW, maxH * aspect);

  return (
    <Modal visible={photo !== null} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable
        style={styles.backdrop}
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel="Close photo"
      >
        {photo && (
          <>
            <Image
              source={{ uri: photo.url }}
              style={{ width: imgW, height: imgW / aspect, borderRadius: radius.md }}
              resizeMode="cover"
            />
            {photo.caption ? (
              <Text style={[typography.body, styles.caption]}>{photo.caption}</Text>
            ) : null}
          </>
        )}
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, alignItems: "center", justifyContent: "center" },
  center: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, alignItems: "center", justifyContent: "center" },
  thumb: {
    width: PHOTO_SIZE,
    height: PHOTO_SIZE,
    borderRadius: radius.full,
    borderWidth: 2,
    borderColor: colors.white,
    backgroundColor: colors.dusk,
  },
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.88)",
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.md,
    gap: spacing.md,
  },
  caption: { textAlign: "center", paddingHorizontal: spacing.md },
});
