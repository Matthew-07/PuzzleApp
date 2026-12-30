import { createRng, type Rng } from '../random';
import { cellsTowards, countBridges, directions, findCrossings, findLinks } from './links';
import { isSolved, solveByIslands } from './solve';
import type { BridgesPuzzle, Link } from './types';

/** Many more don't fit, as islands only touch at corners. With fewer, the board looks empty. */
const percentIslands = 26;
/** How often two islands get a bridge that isn't needed to connect them, if there is room. */
const percentLoops = 50;
const percentDoubles = 45;
/** No part of the board this large is without an island, whichever way it is turned. */
const largestGap = [3, 4] as const;
/** On average it takes a few dozen, so this is never reached. */
const maxAttempts = 5000;

/**
 * Makes random networks until one looks good and has a single solution that can be found
 * without guessing. It must also take the rule that everything is connected. Most don't,
 * and are finished by counting alone.
 */
export function generatePuzzle(size: number, seed: string, version: number): BridgesPuzzle {
  const rng = createRng(`bridges/${version}/${size}/${seed}`);
  const paths = findPaths(size);
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const network = growNetwork(size, paths, rng);
    if (!network || !isSpreadOut(size, network.islands)) continue;
    const links = findLinks(size, network.islands);
    const solution = addBridges(size, links, network.joined, rng);
    const islands = network.islands.map((cell) => ({
      cell,
      number: countBridges(links, solution, cell),
    }));
    const layout = { size, islands, links };
    if (!isSolved(solveByIslands(layout)) || isSolved(solveByIslands(layout, false))) continue;
    return { ...layout, solution };
  }
  throw new Error(`Seed ${seed} gives no ${size}×${size} bridges`);
}

/** For each cell, the cells from there to the edge of the board in every direction. */
type Paths = number[][][];

const findPaths = (size: number): Paths =>
  Array.from({ length: size * size }, (_, cell) =>
    directions.map((direction) => cellsTowards(size, cell, direction)),
  );

/** Islands in order, and which of them are joined. */
interface Network {
  islands: number[];
  joined: Link[];
}

/**
 * Starts with one island and adds others, each joined to one that is there already. Returns
 * null if there is no room for enough of them.
 */
function growNetwork(size: number, paths: Paths, rng: Rng): Network | null {
  const wanted = Math.round((size * size * percentIslands) / 100);
  const islands = new Set([rng.int(size * size)]);
  const joined: Link[] = [];
  /** Cells with an island or a bridge. */
  const taken = new Set(islands);
  const isBesideIsland = (cell: number) =>
    paths[cell]!.some(([next]) => next !== undefined && islands.has(next));

  while (islands.size < wanted) {
    const options: { from: number; path: number[]; length: number }[] = [];
    for (const from of islands) {
      for (const path of paths[from]!) {
        for (const [index, cell] of path.entries()) {
          if (taken.has(cell)) break;
          if (!isBesideIsland(cell)) options.push({ from, path, length: index + 1 });
        }
      }
    }
    if (options.length === 0) return null;
    // The shorter of two, as long bridges leave less room for others.
    const [a, b] = [rng.pick(options), rng.pick(options)];
    const { from, path, length } = a.length <= b.length ? a : b;
    const to = path[length - 1]!;
    islands.add(to);
    joined.push({ from: Math.min(from, to), to: Math.max(from, to) });
    for (const cell of path.slice(0, length)) taken.add(cell);
  }
  return { islands: [...islands].sort((a, b) => a - b), joined };
}

/** Whether the islands reach every side of the board and leave no large part of it empty. */
function isSpreadOut(size: number, islands: readonly number[]): boolean {
  const all = new Set(islands);
  const hasIsland = (top: number, left: number, height: number, width: number) => {
    for (let row = top; row < top + height; row++) {
      for (let column = left; column < left + width; column++) {
        if (all.has(row * size + column)) return true;
      }
    }
    return false;
  };
  const fillsAll = (height: number, width: number) => {
    for (let top = 0; top + height <= size; top++) {
      for (let left = 0; left + width <= size; left++) {
        if (!hasIsland(top, left, height, width)) return false;
      }
    }
    return true;
  };
  const [short, long] = largestGap;
  return (
    hasIsland(0, 0, 1, size) &&
    hasIsland(size - 1, 0, 1, size) &&
    hasIsland(0, 0, size, 1) &&
    hasIsland(0, size - 1, size, 1) &&
    fillsAll(short, long) &&
    fillsAll(long, short)
  );
}

/** The number of bridges for each link: those of the network, some more, and some doubled. */
function addBridges(size: number, links: readonly Link[], joined: readonly Link[], rng: Rng): number[] {
  const crossings = findCrossings(size, links);
  const bridges = links.map(({ from, to }) =>
    joined.some((link) => link.from === from && link.to === to) ? 1 : 0,
  );
  for (const link of rng.shuffle([...links.keys()])) {
    const hasRoom = bridges[link] === 0 && crossings[link]!.every((other) => bridges[other] === 0);
    if (hasRoom && rng.int(100) < percentLoops) bridges[link] = 1;
  }
  return bridges.map((each) => (each > 0 && rng.int(100) < percentDoubles ? 2 : each));
}
