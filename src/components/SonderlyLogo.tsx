import { useId } from "react";
import type { StyleProp, ViewStyle } from "react-native";
import Svg, { Circle, ClipPath, Defs, Ellipse, G, Path } from "react-native-svg";

import { colors } from "../constants/colors";

/**
 * The Sonderly mark from the app icon: two overlapping globes with a star
 * where they meet. Each piece is its own full-size layer (same viewBox), so
 * the splash screen can move the globes separately and they still line up.
 * Stack them in this order: back globe, front globe, lens, then a StarIcon
 * centered on LOGO_STAR_CENTER.
 */

// Crop of a 200 x 200 drawing canvas around the mark.
const VIEWBOX = "28 25 144 144";

const BACK = { cx: 119, cy: 80 };
const FRONT = { cx: 80, cy: 118 };
const OUTER_R = 47;
const RING_R = 40;
const RING_WIDTH = 4;

/** Where the star sits, as a fraction of the logo's size (center of the overlap). */
export const LOGO_STAR_CENTER = { x: (99.5 - 28) / 144, y: (99 - 25) / 144 };

type LayerProps = { size: number; style?: StyleProp<ViewStyle> };

function Layer({ size, style, children }: LayerProps & { children: React.ReactNode }) {
  return (
    <Svg width={size} height={size} viewBox={VIEWBOX} style={style}>
      {children}
    </Svg>
  );
}

/** A pink globe: pink rim, white ring, white continents clipped to the ring. */
function Globe({ cx, cy, clipId, children }: { cx: number; cy: number; clipId: string; children: React.ReactNode }) {
  return (
    <>
      <Defs>
        <ClipPath id={clipId}>
          <Circle cx={cx} cy={cy} r={RING_R - RING_WIDTH / 2} />
        </ClipPath>
      </Defs>
      <Circle cx={cx} cy={cy} r={OUTER_R} fill={colors.blush} />
      <Circle cx={cx} cy={cy} r={RING_R} fill={colors.blush} stroke={colors.white} strokeWidth={RING_WIDTH} />
      <G clipPath={`url(#${clipId})`} fill={colors.white}>
        {children}
      </G>
    </>
  );
}

const useClipId = (name: string) => `${name}-${useId().replace(/:/g, "")}`;

/** The back (upper-right) globe. */
export function LogoBackGlobe(props: LayerProps) {
  const clipId = useClipId("back");
  return (
    <Layer {...props}>
      <Globe {...BACK} clipId={clipId}>
        <Path d="M128 40c10-2 22 4 28 14 4 8 6 18 2 24-5 6-12 0-16-6-4-6-12-6-16-12-4-6-4-18 2-20z" />
        <Path d="M100 100c6-2 14 2 16 8 2 8-6 14-14 12-6-2-8-14-2-20z" />
        <Ellipse cx={106} cy={52} rx={5} ry={3.5} rotation={-25} origin="106, 52" />
      </Globe>
    </Layer>
  );
}

/** The front (lower-left) globe. */
export function LogoFrontGlobe(props: LayerProps) {
  const clipId = useClipId("front");
  return (
    <Layer {...props}>
      <Globe {...FRONT} clipId={clipId}>
        <Path d="M38 104c6-6 16-6 18 2 2 8-4 14-10 18-6 4-12-2-12-10 0-4 2-8 4-10z" />
        <Path d="M70 152c4-8 12-14 22-14 8 0 16-6 22-4 6 4 2 18-6 24-10 8-30 6-38-6z" />
      </Globe>
    </Layer>
  );
}

/** The back globe's white ring where it shows through the front globe (the overlap outline). */
export function LogoLens(props: LayerProps) {
  const clipId = useClipId("lens");
  return (
    <Layer {...props}>
      <Defs>
        <ClipPath id={clipId}>
          <Circle cx={FRONT.cx} cy={FRONT.cy} r={RING_R} />
        </ClipPath>
      </Defs>
      <Circle
        cx={BACK.cx}
        cy={BACK.cy}
        r={RING_R}
        fill="none"
        stroke={colors.white}
        strokeWidth={RING_WIDTH}
        clipPath={`url(#${clipId})`}
      />
    </Layer>
  );
}
