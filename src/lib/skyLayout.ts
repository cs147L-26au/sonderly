/**
 * Where each story's star sits in a person's sky (Your Stories and Galaxy).
 *
 * The sky is a stack of screen-sized "pages", each with SLOTS_PER_PAGE fixed
 * spots. Page 0 is at the bottom; when it's full, page 1 is added on top,
 * and so on, so the newest stars are at the top. A story's `sky_slot` (set
 * by the database, never changes) picks its spot: page = slot / 8.
 *
 * Spots come from a generator seeded with the person's id, so each person's
 * sky looks different, but the same every time. A page's spots don't depend
 * on how many stories there are, so posting a story never moves a star.
 */

import { seededRandom } from "./random";

export const SLOTS_PER_PAGE = 8;

/** Space each star and its label take up (the star is centered at the top). */
export const STAR_SIZE = 64;
export const LABEL_WIDTH = 112;
const ITEM_HEIGHT = STAR_SIZE + 22;

/** Keep stars this far from the screen's left and right edges. */
const SIDE_MARGIN = 8;
/** How many random spots to try for each slot; the most spread out one wins. */
const CANDIDATES = 100;

export type StarPlacement = {
  /** Center of the star on the canvas. */
  x: number;
  y: number;
};

export type BackgroundStar = { x: number; y: number; r: number; opacity: number };

export type SkyLayout = {
  height: number;
  /** In the same order as the slots passed in. */
  placements: StarPlacement[];
  stars: BackgroundStar[];
};

/**
 * Lays out a person's sky on a screen of the given size. `slots` are the
 * stories' sky_slot values; the result has one placement per slot.
 */
export function layoutSky(
  personId: string,
  slots: number[],
  screen: { width: number; height: number },
): SkyLayout {
  const pageCount = Math.max(1, ...slots.map((s) => Math.floor(s / SLOTS_PER_PAGE) + 1));
  const pageHeight = screen.height;
  const height = pageCount * pageHeight;

  // Spots for each page, in page coordinates (0 = top of that page).
  const pages: StarPlacement[][] = [];
  for (let p = 0; p < pageCount; p++) {
    // The page below, shifted down a page, so stars avoid ones across the seam.
    const below = p > 0 ? pages[p - 1].map((s) => ({ x: s.x, y: s.y + pageHeight })) : [];
    pages.push(pageSpots(seededRandom(`${personId}:sky:${p}`), screen.width, pageHeight, below));
  }

  const placements = slots.map((slot) => {
    const p = Math.floor(slot / SLOTS_PER_PAGE);
    const spot = pages[p][slot % SLOTS_PER_PAGE];
    // Page 0 is the bottom page of the canvas.
    return { x: spot.x, y: spot.y + (pageCount - 1 - p) * pageHeight };
  });

  const starRand = seededRandom(`${personId}:background`);
  const stars = Array.from({ length: Math.round((screen.width * height) / 9000) }, () => ({
    x: starRand() * screen.width,
    y: starRand() * height,
    r: 0.5 + starRand() * 1.3,
    opacity: 0.25 + starRand() * 0.6,
  }));

  return { height, placements, stars };
}

/**
 * Picks SLOTS_PER_PAGE spots on one page by best-candidate sampling: each
 * spot is the one, out of several random tries, farthest from the spots
 * already taken. This looks scattered and natural but keeps stars apart.
 */
function pageSpots(
  rand: () => number,
  width: number,
  height: number,
  neighbors: StarPlacement[],
): StarPlacement[] {
  const minX = SIDE_MARGIN + LABEL_WIDTH / 2;
  const maxX = Math.max(minX, width - SIDE_MARGIN - LABEL_WIDTH / 2);
  const minY = STAR_SIZE / 2;
  const maxY = Math.max(minY, height - ITEM_HEIGHT + STAR_SIZE / 2);

  const spots: StarPlacement[] = [];
  for (let i = 0; i < SLOTS_PER_PAGE; i++) {
    let best: StarPlacement = { x: minX, y: minY };
    let bestDistance = -1;
    for (let c = 0; c < CANDIDATES; c++) {
      const candidate = { x: minX + rand() * (maxX - minX), y: minY + rand() * (maxY - minY) };
      const d = nearest(candidate, spots, neighbors);
      if (d > bestDistance) {
        best = candidate;
        bestDistance = d;
      }
    }
    spots.push(best);
  }
  return spots;
}

/**
 * Distance to the closest taken spot, measured in star-and-label boxes:
 * the larger of the sideways and up-down gaps, so under 1 means the boxes
 * overlap and 1 or more means they don't.
 */
function nearest(p: StarPlacement, ...groups: StarPlacement[][]) {
  let min = Infinity;
  for (const group of groups) {
    for (const q of group) {
      const dx = (p.x - q.x) / LABEL_WIDTH;
      const dy = (p.y - q.y) / ITEM_HEIGHT;
      min = Math.min(min, Math.max(Math.abs(dx), Math.abs(dy)));
    }
  }
  return min;
}
