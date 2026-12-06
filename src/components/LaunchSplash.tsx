import * as SplashScreen from "expo-splash-screen";
import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing, Image, StyleSheet, Text } from "react-native";

import { colors } from "../constants/colors";
import { spacing } from "../constants/spacing";
import { typography } from "../constants/typography";
import { SkyBackground } from "./SkyBackground";
import { StarIcon } from "./StarIcon";

const galaxy = require("../../assets/splash-galaxy.png");
const easeOut = Easing.out(Easing.cubic);

export function LaunchSplash({ onFinish }: { onFinish: () => void }) {
  const [laidOut, setLaidOut] = useState(false);
  const brand = useRef(new Animated.Value(0)).current;
  const orbit = useRef(new Animated.Value(0)).current;
  const overlay = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!laidOut) return;

    let active = true;
    const animation = Animated.sequence([
      Animated.parallel([
        Animated.timing(brand, { toValue: 1, duration: 200, easing: easeOut, useNativeDriver: true }),
        Animated.timing(orbit, { toValue: 1, delay: 100, duration: 670, easing: easeOut, useNativeDriver: true }),
      ]),
      Animated.delay(250),
      Animated.timing(overlay, { toValue: 0, duration: 230, easing: easeOut, useNativeDriver: true }),
    ]);

    async function launch() {
      const reduceMotion = await AccessibilityInfo.isReduceMotionEnabled().catch(() => true);
      if (!active) return;

      try {
        await SplashScreen.hideAsync();
      } catch {
        // The native splash can already be hidden in development.
      }
      if (!active) return;

      if (reduceMotion) {
        onFinish();
        return;
      }

      animation.start(({ finished }) => {
        if (finished && active) onFinish();
      });
    }

    void launch();
    return () => {
      active = false;
      animation.stop();
    };
  }, [laidOut, onFinish, brand, orbit, overlay]);

  return (
    <Animated.View
      onLayout={() => setLaidOut(true)}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[StyleSheet.absoluteFill, styles.overlay, { opacity: overlay }]}
    >
      <SkyBackground />
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          {
            opacity: orbit.interpolate({ inputRange: [0, 0.48, 1], outputRange: [0, 0.85, 1] }),
            transform: [{ rotate: orbit.interpolate({ inputRange: [0, 1], outputRange: ["-16deg", "0deg"] }) }],
          },
        ]}
      >
        <Image source={galaxy} resizeMode="contain" style={styles.galaxy} />
      </Animated.View>
      <Animated.View style={{ opacity: brand, alignItems: "center" }}>
        <StarIcon glow size={48} style={styles.star} />
        <Text style={typography.header}>Sonderly</Text>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    backgroundColor: colors.plum,
    alignItems: "center",
    justifyContent: "center",
  },
  galaxy: {
    width: "100%",
    height: "100%",
  },
  star: {
    position: "absolute",
    bottom: "100%",
    marginBottom: spacing.xxs,
  },
});
