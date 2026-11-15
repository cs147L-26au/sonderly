import { StyleSheet } from "react-native";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";

import { colors } from "../constants/colors";

/** The dark night-sky gradient behind the stars (from the med-fi). Fills its parent. */
export function SkyBackground() {
  return (
    <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" pointerEvents="none">
      <Defs>
        <LinearGradient id="sky" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={colors.spaceGray} />
          <Stop offset="0.55" stopColor={colors.plum} />
          <Stop offset="1" stopColor={colors.dusk} />
        </LinearGradient>
      </Defs>
      <Rect width="100%" height="100%" fill="url(#sky)" />
    </Svg>
  );
}
