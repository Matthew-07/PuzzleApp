/** What can stand on an island. The drawings are in `drawings.tsx`. */
export interface Kind {
  /** An island gets one sight, some homes and some nature. Greenery fills what is left. */
  group: 'sight' | 'home' | 'nature' | 'greenery';
  /** Only on islands with at least this many cells. */
  from: number;
  /** How often it is picked, compared with others of its group. */
  weight: number;
  /** The room it takes, around the middle of its foot. Up is negative. */
  box: { left: number; top: number; right: number; bottom: number };
  /** How far up from the bottom it covers the ground. Above that it is only tall. */
  depth: number;
  /** How far the ground it covers stays away from the edge of the cells around the island. */
  inland: number;
}

const box = (left: number, top: number, right: number, bottom: number) => ({
  left: -left,
  top: -top,
  right,
  bottom,
});

/** Just inside the grass. */
const nearShore = 0.21;
/** Too far for islands that are one cell wide, where large things would fill the whole width. */
export const farInland = 0.36;

const all = {
  square: { group: 'sight', from: 6, weight: 5, box: box(0.3, 0.31, 0.3, 0.08), depth: 0.38, inland: farInland },
  market: { group: 'sight', from: 6, weight: 5, box: box(0.29, 0.29, 0.29, 0.09), depth: 0.32, inland: farInland },
  golf: { group: 'sight', from: 6, weight: 5, box: box(0.36, 0.42, 0.34, 0.03), depth: 0.36, inland: farInland },
  stones: { group: 'sight', from: 4, weight: 3, box: box(0.25, 0.3, 0.25, 0.06), depth: 0.3, inland: 0.3 },
  hall: { group: 'sight', from: 7, weight: 5, box: box(0.23, 0.4, 0.23, 0.03), depth: 0.3, inland: farInland },
  castle: { group: 'sight', from: 6, weight: 5, box: box(0.27, 0.46, 0.27, 0.04), depth: 0.3, inland: farInland },
  mountain: { group: 'sight', from: 6, weight: 5, box: box(0.36, 0.5, 0.36, 0.04), depth: 0.36, inland: farInland },
  church: { group: 'sight', from: 4, weight: 3, box: box(0.18, 0.4, 0.18, 0.04), depth: 0.12, inland: 0.28 },
  mill: { group: 'sight', from: 4, weight: 3, box: box(0.18, 0.38, 0.18, 0.07), depth: 0.12, inland: 0.28 },
  lighthouse: { group: 'sight', from: 4, weight: 3, box: box(0.13, 0.4, 0.13, 0.05), depth: 0.1, inland: 0.26 },
  camp: { group: 'sight', from: 4, weight: 3, box: box(0.24, 0.24, 0.24, 0.06), depth: 0.24, inland: 0.28 },
  monument: { group: 'sight', from: 4, weight: 3, box: box(0.18, 0.38, 0.18, 0.08), depth: 0.17, inland: 0.28 },
  fort: { group: 'sight', from: 4, weight: 3, box: box(0.21, 0.36, 0.21, 0.05), depth: 0.22, inland: 0.28 },
  observatory: { group: 'sight', from: 4, weight: 3, box: box(0.15, 0.28, 0.15, 0.04), depth: 0.12, inland: 0.28 },
  dish: { group: 'sight', from: 4, weight: 3, box: box(0.16, 0.34, 0.16, 0.05), depth: 0.12, inland: 0.28 },
  balloon: { group: 'sight', from: 4, weight: 3, box: box(0.13, 0.45, 0.13, 0.04), depth: 0.1, inland: 0.28 },

  cottage: { group: 'home', from: 1, weight: 7, box: box(0.17, 0.2, 0.2, 0.04), depth: 0.12, inland: nearShore },
  pair: { group: 'home', from: 2, weight: 3, box: box(0.24, 0.22, 0.22, 0.05), depth: 0.18, inland: nearShore },
  farmhouse: { group: 'home', from: 3, weight: 2, box: box(0.25, 0.2, 0.17, 0.05), depth: 0.12, inland: nearShore },
  house: { group: 'home', from: 5, weight: 3, box: box(0.17, 0.3, 0.25, 0.05), depth: 0.14, inland: 0.25 },
  terrace: { group: 'home', from: 6, weight: 3, box: box(0.21, 0.27, 0.2, 0.02), depth: 0.12, inland: 0.25 },
  hamlet: { group: 'home', from: 5, weight: 5, box: box(0.34, 0.4, 0.31, 0.06), depth: 0.3, inland: 0.25 },
  farm: { group: 'home', from: 3, weight: 5, box: box(0.4, 0.24, 0.45, 0.07), depth: 0.28, inland: 0.23 },
  lakeside: { group: 'home', from: 5, weight: 5, box: box(0.26, 0.42, 0.28, 0.06), depth: 0.34, inland: 0.25 },

  pond: { group: 'nature', from: 2, weight: 4, box: box(0.24, 0.22, 0.26, 0.03), depth: 0.25, inland: 0.23 },
  field: { group: 'nature', from: 3, weight: 2, box: box(0.23, 0.25, 0.25, 0.03), depth: 0.28, inland: 0.25 },
  orchard: { group: 'nature', from: 3, weight: 3, box: box(0.22, 0.29, 0.22, 0.03), depth: 0.27, inland: 0.23 },
  sheep: { group: 'nature', from: 2, weight: 3, box: box(0.2, 0.22, 0.24, 0.04), depth: 0.25, inland: nearShore },
  cows: { group: 'nature', from: 2, weight: 3, box: box(0.2, 0.23, 0.22, 0.05), depth: 0.25, inland: nearShore },
  highlands: { group: 'nature', from: 2, weight: 3, box: box(0.2, 0.23, 0.2, 0.05), depth: 0.25, inland: nearShore },
  horses: { group: 'nature', from: 2, weight: 3, box: box(0.21, 0.26, 0.23, 0.05), depth: 0.26, inland: nearShore },
  hives: { group: 'nature', from: 2, weight: 2, box: box(0.19, 0.2, 0.19, 0.04), depth: 0.18, inland: nearShore },
  hay: { group: 'nature', from: 2, weight: 2, box: box(0.19, 0.2, 0.18, 0.04), depth: 0.2, inland: nearShore },
  vineyard: { group: 'nature', from: 3, weight: 3, box: box(0.22, 0.25, 0.22, 0.03), depth: 0.27, inland: 0.23 },
  greenhouse: { group: 'nature', from: 3, weight: 2, box: box(0.17, 0.2, 0.23, 0.05), depth: 0.16, inland: nearShore },
  hill: { group: 'nature', from: 4, weight: 4, box: box(0.28, 0.38, 0.28, 0.03), depth: 0.24, inland: nearShore },
  flowers: { group: 'nature', from: 2, weight: 3, box: box(0.2, 0.21, 0.22, 0.05), depth: 0.25, inland: nearShore },
  wood: { group: 'nature', from: 2, weight: 4, box: box(0.25, 0.3, 0.24, 0.06), depth: 0.25, inland: nearShore },

  bushes: { group: 'greenery', from: 1, weight: 3, box: box(0.17, 0.17, 0.16, 0.03), depth: 0.18, inland: nearShore },
  thicket: { group: 'greenery', from: 1, weight: 3, box: box(0.1, 0.22, 0.17, 0.04), depth: 0.07, inland: nearShore },
  rocks: { group: 'greenery', from: 1, weight: 1, box: box(0.16, 0.14, 0.17, 0.02), depth: 0.12, inland: nearShore },
  pines: { group: 'greenery', from: 1, weight: 3, box: box(0.14, 0.27, 0.15, 0.04), depth: 0.1, inland: nearShore },
  cypresses: { group: 'greenery', from: 1, weight: 2, box: box(0.13, 0.27, 0.13, 0.03), depth: 0.07, inland: nearShore },
  palms: { group: 'greenery', from: 1, weight: 2, box: box(0.14, 0.26, 0.14, 0.03), depth: 0.08, inland: nearShore },
  birches: { group: 'greenery', from: 1, weight: 2, box: box(0.12, 0.25, 0.16, 0.04), depth: 0.08, inland: nearShore },
  blossom: { group: 'greenery', from: 1, weight: 2, box: box(0.12, 0.22, 0.12, 0.04), depth: 0.08, inland: nearShore },
  autumn: { group: 'greenery', from: 1, weight: 2, box: box(0.1, 0.22, 0.17, 0.04), depth: 0.07, inland: nearShore },
  blooms: { group: 'greenery', from: 1, weight: 2, box: box(0.13, 0.13, 0.13, 0.03), depth: 0.1, inland: nearShore },
  grass: { group: 'greenery', from: 1, weight: 2, box: box(0.13, 0.12, 0.13, 0.03), depth: 0.1, inland: nearShore },
  boulders: { group: 'greenery', from: 1, weight: 1, box: box(0.13, 0.1, 0.13, 0.03), depth: 0.09, inland: nearShore },
  log: { group: 'greenery', from: 1, weight: 1, box: box(0.14, 0.09, 0.14, 0.03), depth: 0.08, inland: nearShore },
  toadstools: { group: 'greenery', from: 1, weight: 1, box: box(0.1, 0.1, 0.12, 0.03), depth: 0.08, inland: nearShore },
  tree: { group: 'greenery', from: 1, weight: 4, box: box(0.1, 0.22, 0.09, 0.03), depth: 0.06, inland: nearShore },
  bush: { group: 'greenery', from: 1, weight: 5, box: box(0.05, 0.08, 0.05, 0.02), depth: 0.06, inland: nearShore },
  shrubs: { group: 'greenery', from: 1, weight: 2, box: box(0.05, 0.08, 0.15, 0.05), depth: 0.09, inland: nearShore },
} satisfies Record<string, Kind>;

export type KindName = keyof typeof all;

export const kinds: Readonly<Record<KindName, Kind>> = all;
