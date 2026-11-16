/**
 * Where each galaxy sits on the Explore screen, and how it looks.
 *
 * "Random" values (rotation, mirror flip, position) come from a generator
 * seeded with the person's id, so a galaxy looks the same every time you
 * open the screen instead of reshuffling on each load.
 */

// The galaxy art (assets/galaxy.png) is 600 x 990.
const ART_ASPECT = 990 / 600;

/** Galaxy width in points for 1 story, and the most it can grow to. */
const MIN_WIDTH = 56;
const MAX_WIDTH = 110;
/** Stories needed to reach MAX_WIDTH. Growth slows as the count rises. */
const STORIES_FOR_MAX = 12;

/** Each galaxy gets its own square cell, so they never overlap. */
const CELL = 230;
/** The space is always at least this many screens big in each direction. */
const MIN_SCREENS = 1.6;

export type GalaxyPlacement = {
  /** Center of the galaxy on the canvas. */
  x: number;
  y: number;
  width: number;
  height: number;
  rotationDeg: number;
  flipped: boolean;
};

export type BackgroundStar = { x: number; y: number; r: number; opacity: number };

export type ExploreLayout = {
  width: number;
  height: number;
  placements: GalaxyPlacement[];
  stars: BackgroundStar[];
};

/** Galaxy size grows with story count (logarithmic, so big posters don't dwarf everyone). */
export function galaxyWidth(storyCount: number) {
  const t = Math.min(1, Math.log(Math.max(1, storyCount)) / Math.log(STORIES_FOR_MAX));
  return MIN_WIDTH + (MAX_WIDTH - MIN_WIDTH) * t;
}

/**
 * Lays out galaxies on a grid of cells sized to fit them all (and at least
 * MIN_SCREENS screens), placing each in a shuffled cell with some jitter so
 * it looks scattered rather than gridded.
 */
export function layoutGalaxies(
  galaxies: { id: string; storyCount: number }[],
  screen: { width: number; height: number },
): ExploreLayout {
  const minCols = Math.ceil((screen.width * MIN_SCREENS) / CELL);
  const minRows = Math.ceil((screen.height * MIN_SCREENS) / CELL);
  const cols = Math.max(minCols, Math.ceil(Math.sqrt(galaxies.length * (minCols / minRows))));
  const rows = Math.max(minRows, Math.ceil(galaxies.length / cols));
  const width = cols * CELL;
  const height = rows * CELL;

  // Spread galaxies across all cells. Sorting by id keeps the order stable.
  const cells = shuffle(
    Array.from({ length: cols * rows }, (_, i) => i),
    seededRandom("explore"),
  );
  const sorted = [...galaxies].sort((a, b) => (a.id < b.id ? -1 : 1));
  const byId = new Map<string, GalaxyPlacement>();

  sorted.forEach((g, i) => {
    const rand = seededRandom(g.id);
    const w = galaxyWidth(g.storyCount);
    const h = w * ART_ASPECT;
    const cell = cells[i];
    // Leave room in the cell for the galaxy (any rotation) and its label.
    const slack = Math.max(0, CELL - h - 30) / 2;
    byId.set(g.id, {
      x: (cell % cols) * CELL + CELL / 2 + (rand() * 2 - 1) * slack,
      y: Math.floor(cell / cols) * CELL + CELL / 2 - 12 + (rand() * 2 - 1) * slack,
      width: w,
      height: h,
      rotationDeg: rand() * 360,
      flipped: rand() < 0.5,
    });
  });

  const starRand = seededRandom("stars");
  const stars = Array.from({ length: Math.round((width * height) / 9000) }, () => ({
    x: starRand() * width,
    y: starRand() * height,
    r: 0.5 + starRand() * 1.3,
    opacity: 0.25 + starRand() * 0.6,
  }));

  return { width, height, placements: galaxies.map((g) => byId.get(g.id)!), stars };
}

/** Fast repeatable random numbers in [0, 1) from a string seed (FNV-1a + mulberry32). */
function seededRandom(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(items: T[], rand: () => number) {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}
