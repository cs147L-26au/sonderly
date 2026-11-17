import { useState } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Circle, Defs, RadialGradient, Stop } from "react-native-svg";

import { colors } from "../constants/colors";

const NAVY = "#171431";

/**
 * One soft glow. Position is a fraction of the screen (0..1); radius is a
 * fraction of the screen's shorter side, so blobs stay round on any device.
 */
type Falloff = { offset: number; opacity: number }[];
type Blob = { id: string; color: string; x: number; y: number; r: number; opacity: number; falloff: Falloff };

// A gentle falloff so each blob reads as a strongly blurred circle, not a ring.
const FALLOFF: Falloff = [
  { offset: 0, opacity: 1 },
  { offset: 0.25, opacity: 0.8 },
  { offset: 0.5, opacity: 0.45 },
  { offset: 0.75, opacity: 0.15 },
  { offset: 1, opacity: 0 },
];

// Softer still: starts fading right from the center, so the fade spans the whole blob.
const SOFT_FALLOFF: Falloff = [
  { offset: 0, opacity: 1 },
  { offset: 0.15, opacity: 0.7 },
  { offset: 0.4, opacity: 0.38 },
  { offset: 0.7, opacity: 0.12 },
  { offset: 1, opacity: 0 },
];

// Drawn in order, so later blobs sit on top.
const BLOBS: Blob[] = [
  { id: "topRight", color: NAVY, x: 0.95, y: 0.1, r: 0.7, opacity: 0.3, falloff: SOFT_FALLOFF },
  { id: "bottomLeft", color: NAVY, x: 0.05, y: 0.9, r: 0.7, opacity: 0.3, falloff: SOFT_FALLOFF },
  { id: "topLeft", color: colors.dusk, x: 0.05, y: 0.12, r: 1.2, opacity: 0.6, falloff: FALLOFF },
  { id: "bottomRight", color: colors.blush, x: 0.95, y: 0.88, r: 1.5, opacity: 0.38, falloff: FALLOFF },
];

/** The night-sky background behind the stars: blurred color blobs over plum. Fills its parent. */
export function SkyBackground() {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const { width, height } = size;
  const unit = Math.min(width, height);

  return (
    <View
      style={[StyleSheet.absoluteFill, { backgroundColor: colors.plum }]}
      pointerEvents="none"
      onLayout={(e) => setSize(e.nativeEvent.layout)}
    >
      {width > 0 && (
        <Svg width={width} height={height}>
          <Defs>
            {BLOBS.map((b) => (
              <RadialGradient
                key={b.id}
                id={b.id}
                gradientUnits="userSpaceOnUse"
                cx={b.x * width}
                cy={b.y * height}
                r={b.r * unit}
              >
                {b.falloff.map((s) => (
                  <Stop key={s.offset} offset={s.offset} stopColor={b.color} stopOpacity={s.opacity * b.opacity} />
                ))}
              </RadialGradient>
            ))}
          </Defs>
          {BLOBS.map((b) => (
            <Circle key={b.id} cx={b.x * width} cy={b.y * height} r={b.r * unit} fill={`url(#${b.id})`} />
          ))}
        </Svg>
      )}
    </View>
  );
}
