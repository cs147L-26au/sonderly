/**
 * The little encouraging messages under your star while you record a story
 * (src/screens/RecordStoryScreen.tsx). One appears every 30 seconds of
 * recording, as the star grows, picked at random from the pool for that
 * point and never repeated within one recording.
 *
 * Edit the wording here; the screen doesn't need to change.
 */

/** 0:30 to 1:30, while the star is still growing. */
const GROWING = [
  "Your star is starting to shine ✨",
  "Look, it's getting brighter",
  "You're doing great, keep going",
  "Take your time, there's no rush",
  "Your voice is lighting up the sky",
  "You're building something beautiful",
];

/**
 * 2:00, when the star reaches its biggest size. Always this one. Never say
 * it's "done" or "full": nothing here should suggest it's time to stop.
 */
const FULLY_GROWN = "Your star is shining so bright 🌟 keep going";

/** 2:30 onwards. The star has stopped growing, but the messages keep coming. */
const AFTER = [
  "Still shining, keep going",
  "Every word adds to your star",
  "This is a story worth telling",
  "You're a natural storyteller",
  "Your sky is glowing",
  "Stories like yours make the sky brighter",
];

/** Which 30-second step is the fully grown one (2:00). */
const FULLY_GROWN_STEP = 4;

/**
 * The message for a 30-second step (1 = 0:30, 2 = 1:00, ...). Skips any in
 * `used` (the ones already shown this recording), unless the pool runs out.
 */
export function pickRecordingMessage(step: number, used: ReadonlySet<string>): string {
  if (step === FULLY_GROWN_STEP) return FULLY_GROWN;
  const pool = step < FULLY_GROWN_STEP ? GROWING : AFTER;
  const fresh = pool.filter((m) => !used.has(m));
  const from = fresh.length > 0 ? fresh : pool;
  return from[Math.floor(Math.random() * from.length)];
}
