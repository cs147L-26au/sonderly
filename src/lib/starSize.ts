/**
 * How big a story's star is, from how long the story is. Shared by the
 * record screen (where the star grows as you talk) and the sky (Your Stories
 * and Galaxy), so longer stories get bigger stars in both. The record
 * screen steps every 10 seconds so you see it grow quickly; the sky steps
 * every 30 seconds so stories of different lengths still look different.
 * The sky's range is narrower (skyStarScaleAt) so short stories still have
 * stars you can easily see.
 */

/** The star grows one step every this many seconds of recording. */
export const GROW_EVERY_SECONDS = 10;
/** In the sky, a story's star steps up every this many seconds of story. */
const SKY_GROW_EVERY_SECONDS = 30;
/** Size when recording starts, and how much each step adds, compared with the usual size. */
const START_SCALE = 0.25;
const STEP_SCALE = 0.25;
/** Biggest it gets (reached at 0:40 while recording). */
export const MAX_STAR_SCALE = 1.25;

/**
 * The star's size after this many seconds, compared with the usual star
 * size: 0.25, 0.5, 0.75, then 1 (usual) at 0:30, and 1.25 from 0:40 on.
 */
export function starScaleAt(seconds: number) {
  const steps = Math.floor(seconds / GROW_EVERY_SECONDS);
  return Math.min(START_SCALE + steps * STEP_SCALE, MAX_STAR_SCALE);
}

/** Smallest a star gets in the sky (stories under 0:30), compared with the usual size. */
const SKY_MIN_SCALE = 0.75;
/** How much each 30-second step adds in the sky. */
const SKY_STEP_SCALE = 0.1875;
/** The sky has as many steps as the record screen (the last one at 2:00). */
const SKY_STEPS = (MAX_STAR_SCALE - START_SCALE) / STEP_SCALE;

/**
 * The star's size in the sky, compared with the usual sky star size. Steps
 * up every 30 seconds like starScaleAt: 0.75, 0.9375, 1.125, 1.3125, and
 * 1.5 from 2:00 on (48, 60, 72, 84, 96 at the usual 64).
 */
export function skyStarScaleAt(seconds: number) {
  const steps = Math.min(Math.floor(seconds / SKY_GROW_EVERY_SECONDS), SKY_STEPS);
  return SKY_MIN_SCALE + steps * SKY_STEP_SCALE;
}
