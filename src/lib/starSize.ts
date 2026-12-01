/**
 * How big a story's star is, from how long the story is. Shared by the
 * record screen (where the star grows as you talk) and the sky (Your Stories
 * and Galaxy), so longer stories get bigger stars in both, in the same
 * 30-second steps. The sky's range is narrower (skyStarScaleAt) so short
 * stories still have stars you can easily see.
 */

/** The star grows one step every this many seconds of recording. */
export const GROW_EVERY_SECONDS = 30;
/** Size when recording starts, and how much each step adds, compared with the usual size. */
const START_SCALE = 0.25;
const STEP_SCALE = 0.25;
/** Biggest it gets (reached at 2:00). */
export const MAX_STAR_SCALE = 1.25;

/**
 * The star's size after this many seconds, compared with the usual star
 * size: 0.25, 0.5, 0.75, then 1 (usual) at 1:30, and 1.25 from 2:00 on.
 */
export function starScaleAt(seconds: number) {
  const steps = Math.floor(seconds / GROW_EVERY_SECONDS);
  return Math.min(START_SCALE + steps * STEP_SCALE, MAX_STAR_SCALE);
}

/** Smallest a star gets in the sky (stories under 0:30), compared with the usual size. */
const SKY_MIN_SCALE = 0.75;

/**
 * The star's size in the sky, compared with the usual sky star size. The
 * same steps as starScaleAt, spread evenly from SKY_MIN_SCALE up to
 * MAX_STAR_SCALE: 0.75, 0.875, 1 (usual) at 1:00, 1.125, and 1.25 from 2:00 on.
 */
export function skyStarScaleAt(seconds: number) {
  const fromSmallest = (starScaleAt(seconds) - START_SCALE) / (MAX_STAR_SCALE - START_SCALE);
  return SKY_MIN_SCALE + fromSmallest * (MAX_STAR_SCALE - SKY_MIN_SCALE);
}
