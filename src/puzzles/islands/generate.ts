import { edgeNeighbours, isConnected } from '../cells';
import { createRng, type Rng } from '../random';
import { countDemanding } from './explain';
import {
  countCells,
  createLayout,
  largestArea,
  solveByAreas,
  solveByComparing,
  type IslandCache,
  type Known,
  type Layout,
} from './solve';
import type { IslandsPuzzle } from './types';

/** Smaller areas give their islands away, and larger ones leave few borders to go by. */
const averageArea = 6.5;
/** A single cell would always be an island. */
const smallestArea = 2;
/**
 * Usually enough, and otherwise it is quicker to start again. Large boards need more: with 600,
 * some seeds of 12×12 never gave a puzzle.
 */
const maxChanges = (size: number) => (size > 10 ? 2500 : 600);
/** Around 60 on the largest board, so this is never reached. */
const maxAttempts = 2000;

/** How many times to hide the numbers of one board before making another. */
const maxHidings = 6;

/** What solving a puzzle may take. */
type Solve = (layout: Layout, numbers: readonly (number | null)[]) => Known[] | null;

/** Looks at two areas together only where single ones don't lead on. */
const solveHard: Solve = (layout, numbers) => solveByComparing(layout, numbers)?.known ?? null;

/**
 * How many demanding steps a hard puzzle takes, at least. In recorded solves these made boards
 * slow, while other ways of comparing two areas hardly did. About half of the boards that need
 * areas to be compared at all have this many.
 */
const minDemanding = (size: number) => size / 2 - 3;

/** A board that follows the rules, but may have other solutions. */
interface Board {
  areas: number[];
  filled: boolean[];
}

/**
 * Random boards nearly always have many solutions. So this makes one, changes it cell by cell
 * until it can be solved with all numbers given, and then hides those that aren't needed.
 */
export function generatePuzzle(
  { size, isHard }: { size: number; isHard: boolean },
  seed: string,
  version: number,
): IslandsPuzzle {
  const rng = createRng(`islands/${version}/${isHard ? 'hard-' : ''}${size}/${seed}`);
  const solve = isHard ? solveHard : solveByAreas;
  const cache: IslandCache = new Map();
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const areas = createAreas(size, rng);
    const filled = areas && placeIslands(createLayout(size, areas, cache), rng);
    const board = filled && makeUnique(size, { areas, filled }, solve, cache, rng);
    if (!board) continue;
    const layout = createLayout(size, board.areas, cache);
    // Which numbers are hidden matters as much as the board, and is much quicker to try again.
    for (let hiding = 0; hiding < (isHard ? maxHidings : 1); hiding++) {
      const puzzle = {
        size,
        areas: board.areas,
        numbers: hideNumbers(layout, countIslands(board), solve, isHard, rng),
        solution: board.filled.flatMap((each, cell) => (each ? [cell] : [])),
      };
      if (!isHard || countDemanding(puzzle) >= minDemanding(size)) return puzzle;
    }
  }
  throw new Error(`Seed ${seed} gives no ${size}×${size} islands`);
}

/** Divides the grid into areas of random sizes. Returns null if some cells or areas are left over. */
function createAreas(size: number, rng: Rng): number[] | null {
  const cellCount = size * size;
  const areas: number[] = new Array(cellCount).fill(-1);
  const starts = Array.from({ length: cellCount }, (_, cell) => cell);
  const count = Math.round(cellCount / averageArea);
  const members = rng.shuffle(starts).slice(0, count).map((cell, area) => {
    areas[cell] = area;
    return { size: 1, wanted: smallestArea + rng.int(largestArea - smallestArea + 1) };
  });
  for (;;) {
    const options: { cell: number; area: number }[] = [];
    areas.forEach((taken, cell) => {
      if (taken !== -1) return;
      for (const next of edgeNeighbours(size, cell)) {
        const area = areas[next]!;
        if (area === -1 || members[area]!.size === largestArea) continue;
        // Mostly those that are still smaller than they would like to be.
        const weight = members[area]!.size < members[area]!.wanted ? 8 : 1;
        for (let ticket = 0; ticket < weight; ticket++) options.push({ cell, area });
      }
    });
    if (options.length === 0) {
      const isDone = !areas.includes(-1) && members.every((each) => each.size >= smallestArea);
      return isDone ? areas : null;
    }
    const { cell, area } = rng.pick(options);
    areas[cell] = area;
    members[area]!.size++;
  }
}

/** Beyond this many steps it is quicker to try other areas. Some have no islands that fit. */
const maxPlacingSteps = 300;

/** Picks an island for every area, preferring large ones. Returns null if it finds none. */
function placeIslands(layout: Layout, rng: Rng): boolean[] | null {
  const { cellsOf, besides, across, islands } = layout;
  const filled: boolean[] = across.map(() => false);
  const sizes: number[] = cellsOf.map(() => 0);
  let steps = 0;

  function placeNext(): boolean {
    if (++steps > maxPlacingSteps) return false;
    let area = -1;
    let options: number[] = [];
    // The area with the fewest islands left first, so that none is left without.
    for (const [candidate, cells] of cellsOf.entries()) {
      if (sizes[candidate]) continue;
      const taken = new Set(besides[candidate]!.map((other) => sizes[other]));
      const blocked = cells.reduce(
        (bits, cell, place) =>
          across[cell]!.some((next) => filled[next]) ? bits | (1 << place) : bits,
        0,
      );
      const fitting = islands[candidate]!.filter(
        (island) => !(island & blocked) && !taken.has(countCells(island)),
      );
      if (fitting.length === 0) return false;
      if (area === -1 || fitting.length < options.length) {
        area = candidate;
        options = fitting;
      }
    }
    if (area === -1) return true;

    const cells = cellsOf[area]!;
    const inOrder = options
      .map((island) => ({ island, rank: rng.int(1000) - 100 * countCells(island) }))
      .sort((a, b) => a.rank - b.rank);
    for (const { island } of inOrder) {
      const draw = (isFilled: boolean) =>
        cells.forEach((cell, place) => {
          if ((island >> place) & 1) filled[cell] = isFilled;
        });
      sizes[area] = countCells(island);
      draw(true);
      if (placeNext()) return true;
      sizes[area] = 0;
      draw(false);
      if (steps > maxPlacingSteps) return false;
    }
    return false;
  }

  return placeNext() ? filled : null;
}

/** The size of each area's island. */
function countIslands({ areas, filled }: Board): number[] {
  const counts: number[] = new Array(Math.max(...areas) + 1).fill(0);
  areas.forEach((area, cell) => {
    if (filled[cell]) counts[area]!++;
  });
  return counts;
}

/**
 * Changes one cell at a time, in or near what can't be solved yet, and keeps every change
 * that doesn't leave more cells open. Returns null if that takes too long.
 */
function makeUnique(
  size: number,
  start: Board,
  solve: Solve,
  cache: IslandCache,
  rng: Rng,
): Board | null {
  const findOpen = (board: Board): number[] =>
    // Never null, because the board itself is a solution.
    solve(createLayout(size, board.areas, cache), countIslands(board))!.flatMap((each, cell) =>
      each === null ? [cell] : [],
    );

  let board = start;
  let open = findOpen(board);
  for (let change = 0; open.length > 0; change++) {
    if (change === maxChanges(size)) return null;
    const near = rng.pick(open);
    const cell = rng.int(3) > 0 ? near : rng.pick(edgeNeighbours(size, near));
    const from = board.areas[cell]!;
    const to = rng.pick([from, ...edgeNeighbours(size, cell).map((next) => board.areas[next]!)]);
    const isFilled = rng.int(2) === 1;
    if (to === from && isFilled === board.filled[cell]) continue;

    const changed = {
      areas: board.areas.with(cell, to),
      filled: board.filled.with(cell, isFilled),
    };
    if (!followsRules(size, changed, [from, to])) continue;
    const stillOpen = findOpen(changed);
    if (stillOpen.length > open.length) continue;
    board = changed;
    open = stillOpen;
  }
  return board;
}

/** Whether a board is still right after something changed in these areas. */
function followsRules(size: number, board: Board, changed: readonly number[]): boolean {
  const { areas, filled } = board;
  for (const area of new Set(changed)) {
    const cells = areas.flatMap((each, cell) => (each === area ? [cell] : []));
    const island = cells.filter((cell) => filled[cell]);
    if (cells.length < smallestArea || cells.length > largestArea || island.length === 0) return false;
    if (!isConnected(size, cells) || !isConnected(size, island)) return false;
  }
  const counts = countIslands(board);
  return areas.every((area, cell) =>
    edgeNeighbours(size, cell).every((next) => {
      const other = areas[next]!;
      return other === area || (counts[other] !== counts[area] && !(filled[cell] && filled[next]));
    }),
  );
}

/**
 * Hides numbers in random order while the puzzle can still be solved. At most half, unless it
 * should be hard.
 */
function hideNumbers(
  layout: Layout,
  counts: readonly number[],
  solve: Solve,
  isHard: boolean,
  rng: Rng,
): (number | null)[] {
  const numbers: (number | null)[] = [...counts];
  const most = isHard ? counts.length : Math.floor(counts.length / 2);
  let hidden = 0;
  for (const area of rng.shuffle([...counts.keys()])) {
    if (hidden === most) break;
    numbers[area] = null;
    if (solve(layout, numbers)!.includes(null)) numbers[area] = counts[area]!;
    else hidden++;
  }
  return numbers;
}
