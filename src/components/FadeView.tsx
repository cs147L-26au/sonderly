import { useEffect, useRef, type ReactNode } from "react";
import { Animated, type StyleProp, type ViewStyle } from "react-native";

import { useReduceMotion } from "../lib/useReduceMotion";

/** How see-through something filtered out is. */
export const FADED_OPACITY = 0.25;
const FADE_MS = 200;

type Props = {
  /** Shown faded when false (e.g. it doesn't match a filter). */
  bright: boolean;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
};

/**
 * Fades its children when they're filtered out, instead of removing them,
 * so nothing around them moves. Changes instantly with Reduce Motion on.
 */
export function FadeView({ bright, style, children }: Props) {
  const reduceMotion = useReduceMotion();
  const opacity = useRef(new Animated.Value(bright ? 1 : FADED_OPACITY)).current;

  useEffect(() => {
    const to = bright ? 1 : FADED_OPACITY;
    if (reduceMotion) {
      opacity.setValue(to);
      return;
    }
    const anim = Animated.timing(opacity, { toValue: to, duration: FADE_MS, useNativeDriver: true });
    anim.start();
    return () => anim.stop();
  }, [bright, reduceMotion, opacity]);

  return <Animated.View style={[style, { opacity }]}>{children}</Animated.View>;
}
