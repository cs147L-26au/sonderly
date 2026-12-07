import * as SplashScreen from "expo-splash-screen";
import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing, StyleSheet, Text, View } from "react-native";

import { colors } from "../constants/colors";
import { spacing } from "../constants/spacing";
import { typography } from "../constants/typography";
import { SkyBackground } from "./SkyBackground";
import { LOGO_STAR_CENTER, LogoBackGlobe, LogoFrontGlobe, LogoLens } from "./SonderlyLogo";
import { StarIcon } from "./StarIcon";

const easeOut = Easing.out(Easing.cubic);

const LOGO_SIZE = 168;
const STAR_SIZE = Math.round(LOGO_SIZE * 0.14);
// StarIcon draws a glowing star smaller within its box (75 of 111 units), so
// a larger box keeps the glow's star the same size as the white one on top.
const GLOW_SIZE = Math.round((STAR_SIZE * 111) / 75);
// How far each globe starts from its resting place, diagonally.
const DRIFT = LOGO_SIZE * 0.3;

/**
 * The animated launch screen, laid over the app once it is ready.
 * "Worlds meet": the two globes from the logo drift in from opposite corners
 * and overlap, a star pops in where they meet, "Sonderly" rises in beneath,
 * then the whole thing fades into the app (about 2.3s).
 */
export function LaunchSplash({ onFinish }: { onFinish: () => void }) {
  const [laidOut, setLaidOut] = useState(false);
  const meet = useRef(new Animated.Value(0)).current;
  const spark = useRef(new Animated.Value(0)).current;
  const word = useRef(new Animated.Value(0)).current;
  const overlay = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!laidOut) return;

    let active = true;
    const animation = Animated.sequence([
      Animated.parallel([
        Animated.timing(meet, { toValue: 1, duration: 750, easing: easeOut, useNativeDriver: true }),
        Animated.timing(spark, {
          toValue: 1,
          delay: 700,
          duration: 450,
          easing: Easing.out(Easing.back(2)),
          useNativeDriver: true,
        }),
        Animated.timing(word, { toValue: 1, delay: 950, duration: 400, easing: easeOut, useNativeDriver: true }),
      ]),
      Animated.delay(650),
      Animated.timing(overlay, { toValue: 0, duration: 250, easing: easeOut, useNativeDriver: true }),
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
  }, [laidOut, onFinish, meet, spark, word, overlay]);

  const drift = (sign: 1 | -1) => ({
    opacity: meet,
    transform: [
      { translateX: meet.interpolate({ inputRange: [0, 1], outputRange: [sign * DRIFT, 0] }) },
      { translateY: meet.interpolate({ inputRange: [0, 1], outputRange: [-sign * DRIFT, 0] }) },
    ],
  });
  const starAt = (size: number) => ({
    width: size,
    height: size,
    left: LOGO_SIZE * LOGO_STAR_CENTER.x - size / 2,
    top: LOGO_SIZE * LOGO_STAR_CENTER.y - size / 2,
  });

  return (
    <Animated.View
      onLayout={() => setLaidOut(true)}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[StyleSheet.absoluteFill, styles.overlay, { opacity: overlay }]}
    >
      <SkyBackground />
      <View style={styles.logo}>
        <Animated.View style={[StyleSheet.absoluteFill, drift(1)]}>
          <LogoBackGlobe size={LOGO_SIZE} />
        </Animated.View>
        <Animated.View style={[StyleSheet.absoluteFill, drift(-1)]}>
          <LogoFrontGlobe size={LOGO_SIZE} />
        </Animated.View>
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            { opacity: spark.interpolate({ inputRange: [0, 0.3], outputRange: [0, 1], extrapolate: "clamp" }) },
          ]}
        >
          <LogoLens size={LOGO_SIZE} />
        </Animated.View>
        <Animated.View
          style={[
            styles.star,
            starAt(GLOW_SIZE),
            {
              opacity: spark.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 1, 0.6] }),
              transform: [{ scale: spark }],
            },
          ]}
        >
          <StarIcon glow size={GLOW_SIZE} color={colors.daffodil} />
        </Animated.View>
        <Animated.View style={[styles.star, starAt(STAR_SIZE), { transform: [{ scale: spark }] }]}>
          <StarIcon size={STAR_SIZE} color={colors.white} />
        </Animated.View>
      </View>
      <Animated.View
        style={{
          opacity: word,
          transform: [{ translateY: word.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }],
        }}
      >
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
  logo: {
    width: LOGO_SIZE,
    height: LOGO_SIZE,
    marginBottom: spacing.md,
  },
  star: {
    position: "absolute",
  },
});
