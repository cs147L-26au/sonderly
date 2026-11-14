import { useId } from "react";
import Svg, { Defs, FeGaussianBlur, Filter, G, Path } from "react-native-svg";
import type { SvgProps } from "react-native-svg";

import { colors } from "../constants/colors";

// Star shape from assets/star.svg (111 x 112 canvas).
const STAR_PATH =
  "M47.6713 33.6929C50.6409 26.2231 52.1257 22.4881 54.538 21.9705C55.1723 21.8344 55.8278 21.8344 56.4621 21.9705C58.8744 22.4881 60.3592 26.2231 63.3288 33.6929C65.0176 37.9409 65.8619 40.0649 67.4419 41.5095C67.8851 41.9148 68.3661 42.2756 68.8783 42.5871C70.7045 43.6977 72.9841 43.9037 77.5433 44.3157C85.2614 45.0131 89.1204 45.3618 90.2988 47.582C90.5429 48.0418 90.7088 48.5396 90.7897 49.0548C91.1804 51.5423 88.3435 54.1465 82.6696 59.3551L81.094 60.8015C78.4413 63.2366 77.115 64.4541 76.3478 65.9736C75.8877 66.8851 75.5791 67.8667 75.4345 68.8792C75.1935 70.5671 75.5819 72.3334 76.3587 75.866L76.6362 77.1281C78.0292 83.4633 78.7257 86.6309 77.8563 88.1878C77.0753 89.5864 75.6367 90.4817 74.0475 90.5583C72.2784 90.6436 69.7856 88.594 64.7999 84.4948C61.5152 81.7941 59.8729 80.4438 58.0496 79.9163C56.3835 79.4342 54.6166 79.4342 52.9505 79.9163C51.1273 80.4438 49.4849 81.7941 46.2002 84.4948C41.2145 88.594 38.7217 90.6436 36.9526 90.5583C35.3634 90.4817 33.9248 89.5864 33.1438 88.1878C32.2744 86.6309 32.9709 83.4633 34.3639 77.1281L34.6414 75.866C35.4182 72.3334 35.8066 70.5671 35.5656 68.8792C35.421 67.8667 35.1125 66.8851 34.6523 65.9736C33.8851 64.4541 32.5588 63.2366 29.9061 60.8015L28.3305 59.3551C22.6566 54.1465 19.8197 51.5423 20.2104 49.0548C20.2913 48.5396 20.4572 48.0418 20.7013 47.582C21.8797 45.3618 25.7387 45.0131 33.4568 44.3157C38.016 43.9037 40.2956 43.6977 42.1218 42.5871C42.634 42.2756 43.115 41.9148 43.5582 41.5095C45.1382 40.0649 45.9825 37.9409 47.6713 33.6929Z";

// Square boxes centered on the star. The glow box leaves room for the blur.
const VIEWBOX_PLAIN = "18 18.7 75 75";
const VIEWBOX_GLOW = "0 0.7 111 111";

export type StarIconProps = Omit<SvgProps, "color"> & {
  /** Width and height in points. Default 24. */
  size?: number;
  /** Fill color. Default Daffodil. */
  color?: string;
  /**
   * Adds the soft blurred halo from the original design. The halo needs
   * extra room, so the star is drawn smaller within the same `size`.
   */
  glow?: boolean;
};

/**
 * Filled star icon (from assets/star.svg).
 *
 *   <StarIcon />                        // 24pt Daffodil star
 *   <StarIcon size={48} glow />         // with the glow halo
 *   <StarIcon color={colors.blush} />
 */
export function StarIcon({
  size = 24,
  color = colors.daffodil,
  glow = false,
  ...rest
}: StarIconProps) {
  // Unique filter id per instance; strip ":" which breaks url(#...) refs.
  const filterId = `star-glow-${useId().replace(/:/g, "")}`;

  return (
    <Svg
      width={size}
      height={size}
      viewBox={glow ? VIEWBOX_GLOW : VIEWBOX_PLAIN}
      fill="none"
      {...rest}
    >
      {glow && (
        <>
          <Defs>
            <Filter
              id={filterId}
              x="-11"
              y="-11"
              width="133"
              height="134"
              filterUnits="userSpaceOnUse"
            >
              <FeGaussianBlur stdDeviation="5.5" />
            </Filter>
          </Defs>
          <G filter={`url(#${filterId})`}>
            <Path d={STAR_PATH} fill={color} />
          </G>
        </>
      )}
      <Path d={STAR_PATH} fill={color} />
    </Svg>
  );
}
