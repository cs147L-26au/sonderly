/**
 * How big a story's star is, from how long the story is. Shared by the
 * record screen (where the star grows as you talk) and the sky (Your Stories
 * and Galaxy), so a story's star in the sky is the size it reached while
 * you recorded it.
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
