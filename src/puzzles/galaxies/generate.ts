import { edgeNeighbours } from '../cells';
import { cellsOfEdge } from '../edges';
import { createRng, type Rng } from '../random';
import { cellsAtDot, findOpenEdges, oppositeCell } from './dots';
import { solve } from './solve';
import type { Dot, GalaxiesPuzzle } from './types';

/** Galaxies stop growing somewhere between these sizes, unless there is no room before. */
const smallestTarget = 5;
const largestTarget = 12;
/** How often a galaxy mostly grows along thin arms, which makes it wind. */
const percentWinding = 75;
/** How far from a cell its galaxy can have its centre, in half cells. */
const centreReach = 5;
/** Enough to know whether a centre has a lot of room. */
const mostRoom = 24;
/** Usually ten to thirty are enough, and otherwise it is quicker to start again. */
const maxRepairs = 300;
/** Nearly always the first, so this is never reached. */
const maxAttempts = 500;

/** A board divided into galaxies, which may have other solutions. */
interface Division {
  /** The dot that each cell belongs to. */
  owners: number[];
  dots: Dot[];
}

/** A cell without a galaxy, while a board is being divided. */
const nobody = -1;

/**
 * Divides the board into random galaxies, changes those that are small or plain, and then
 * changes some more where it can't be solved yet.
 */
export function generatePuzzle(size: number, seed: string, version: number): GalaxiesPuzzle {
  const rng = createRng(`galaxies/${version}/${size}/${seed}`);
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const empty = { owners: new Array<number>(size * size).fill(nobody), dots: [] };
    const division = repair(size, enliven(size, fill(size, empty, rng), rng), rng);
    if (!division) continue;
    const { owners, dots } = division;
    const solution = [...findOpenEdges(size, dots)].filter((edge) => {
      const [a, b] = cellsOfEdge(size, edge);
      return owners[a!] !== owners[b!];
    });
    return { size, dots: sortDots(dots), solution };
  }
  throw new Error(`Seed ${seed} gives no ${size}×${size} galaxies`);
}

/** Row by row, so that the order says nothing about how they were made. */
const sortDots = (dots: readonly Dot[]): Dot[] =>
  [...dots].sort((a, b) => a.y - b.y || a.x - b.x);

/** Gives every cell that is still free to a new galaxy. Doesn't change what it gets. */
function fill(size: number, from: Division, rng: Rng): Division {
  const owners = [...from.owners];
  const dots = [...from.dots];
  const isFree = (cell: number | null) => cell !== null && owners[cell] === nobody;
  for (;;) {
    const start = pickHemmedIn(size, owners, rng);
    if (start === null) return { owners, dots };
    const { dot, path } = pickCentre(size, start, isFree, rng);
    const own: number[] = [];
    const add = (cell: number) => {
      for (const each of [cell, oppositeCell(size, dot, cell)!]) {
        if (owners[each] !== nobody) continue;
        owners[each] = dots.length;
        own.push(each);
      }
    };
    for (const cell of [...cellsAtDot(size, dot), ...path]) add(cell);

    const target = smallestTarget + rng.int(largestTarget - smallestTarget + 1);
    const isWinding = rng.int(100) < percentWinding;
    while (own.length < target) {
      const options = own.flatMap((cell) =>
        edgeNeighbours(size, cell).flatMap((next) => {
          if (!isFree(next) || !isFree(oppositeCell(size, dot, next))) return [];
          const touching = edgeNeighbours(size, next).filter((each) => owners[each] === dots.length);
          return new Array<number>(isWinding && touching.length === 1 ? 5 : 1).fill(next);
        }),
      );
      if (options.length === 0) break;
      add(rng.pick(options));
    }
    dots.push(dot);
  }
}

/** A free cell, first those with hardly any free cells beside them, or few would be left alone. */
function pickHemmedIn(size: number, owners: readonly number[], rng: Rng): number | null {
  const byRoom: number[][] = [[], [], []];
  owners.forEach((owner, cell) => {
    if (owner !== nobody) return;
    const room = edgeNeighbours(size, cell).filter((next) => owners[next] === nobody).length;
    byRoom[Math.min(room, 2)]!.push(cell);
  });
  const cells = byRoom.find((each) => each.length > 0);
  return cells ? rng.pick(cells) : null;
}

/**
 * Picks a centre for the galaxy of a cell, preferring those with a lot of room. Also returns a way
 * from the centre to the cell, which together with its opposite keeps the galaxy in one piece.
 */
function pickCentre(
  size: number,
  start: number,
  isFree: (cell: number | null) => boolean,
  rng: Rng,
): { dot: Dot; path: number[] } {
  const [startX, startY] = [2 * (start % size) + 1, 2 * Math.floor(start / size) + 1];
  const inside = (value: number) => Math.max(1, Math.min(2 * size - 1, value));
  const options: { dot: Dot; path: number[]; weight: number }[] = [];
  for (let y = inside(startY - centreReach); y <= inside(startY + centreReach); y++) {
    for (let x = inside(startX - centreReach); x <= inside(startX + centreReach); x++) {
      const dot = { x, y };
      const centre = cellsAtDot(size, dot);
      if (!centre.every(isFree) || !isFree(oppositeCell(size, dot, start))) continue;
      /** For each cell that can be reached, the one before it. */
      const before = new Map<number, number | null>(centre.map((cell) => [cell, null]));
      for (const cell of before.keys()) {
        if (before.size >= mostRoom) break;
        for (const next of rng.shuffle(edgeNeighbours(size, cell))) {
          if (before.has(next) || !isFree(next) || !isFree(oppositeCell(size, dot, next))) continue;
          before.set(next, cell);
        }
      }
      if (!before.has(start)) continue;
      const path: number[] = [];
      for (let cell: number | null = start; cell !== null; cell = before.get(cell)!) path.push(cell);
      options.push({ dot, path, weight: Math.min(before.size, 10) ** 2 });
    }
  }
  let ticket = rng.int(options.reduce((sum, { weight }) => sum + weight, 0));
  return options.find(({ weight }) => (ticket -= weight) < 0)!;
}

/** Gives the cells of some neighbouring galaxies to new ones, starting with the one of a cell. */
function redivide(size: number, { owners, dots }: Division, cell: number, count: number, rng: Rng) {
  const gone = new Set([owners[cell]!]);
  while (gone.size < count) {
    const beside = owners.flatMap((owner, each) =>
      gone.has(owner)
        ? edgeNeighbours(size, each).flatMap((next) => (gone.has(owners[next]!) ? [] : [owners[next]!]))
        : [],
    );
    if (beside.length === 0) break;
    gone.add(rng.pick(beside));
  }
  const kept = [...dots.keys()].filter((dot) => !gone.has(dot));
  const numbers = new Map(kept.map((dot, index) => [dot, index]));
  const rest = {
    owners: owners.map((owner) => numbers.get(owner) ?? nobody),
    dots: kept.map((dot) => dots[dot]!),
  };
  return fill(size, rest, rng);
}

/** How dull a galaxy is by its number of cells. Larger ones only are if they fill a rectangle. */
const dullBySize = [0, 14, 9, 6, 4];
const dullRectangle = 4;
/** Beyond this it is mostly a large empty area. */
const largest = 16;

/** How dull each galaxy is, and all of them together. */
function rate(size: number, { owners, dots }: Division): { each: number[]; total: number } {
  const each = dots.map((_, dot) => {
    const own = owners.flatMap((owner, cell) => (owner === dot ? [cell] : []));
    const columns = own.map((cell) => cell % size);
    const rows = own.map((cell) => Math.floor(cell / size));
    const width = Math.max(...columns) - Math.min(...columns) + 1;
    const height = Math.max(...rows) - Math.min(...rows) + 1;
    const isPlain = own.length > 3 && own.length === width * height;
    return (
      (dullBySize[own.length] ?? 0) +
      (isPlain ? dullRectangle : 0) +
      Math.max(0, own.length - largest)
    );
  });
  return { each, total: each.reduce((sum, dullness) => sum + dullness, 0) };
}

/** Replaces dull galaxies. Without this a third would be pairs of cells. */
function enliven(size: number, start: Division, rng: Rng): Division {
  let division = start;
  let rating = rate(size, division);
  for (let change = 0; change < 2 * size * size && rating.total > 0; change++) {
    const cells = division.owners.flatMap((owner, cell) =>
      new Array<number>(rating.each[owner]!).fill(cell),
    );
    const changed = redivide(size, division, rng.pick(cells), 2 + rng.int(3), rng);
    const next = rate(size, changed);
    // Now and then a step back, to get out of dead ends.
    if (next.total > rating.total + (rng.int(8) === 0 ? 2 : 0)) continue;
    division = changed;
    rating = next;
  }
  return division;
}

/**
 * Replaces galaxies where it can't be solved, and keeps every change that doesn't leave more cells
 * open or make it much duller. Returns null if that takes too long.
 */
function repair(size: number, start: Division, rng: Rng): Division | null {
  const findOpen = ({ dots }: Division): number[] =>
    // Never null, because the division itself is a solution.
    solve(size, dots)!.flatMap((owner, cell) => (owner === null ? [cell] : []));
  const mostDull = rate(size, start).total + 6;
  let division = start;
  let open = findOpen(division);
  for (let change = 0; open.length > 0; change++) {
    if (change === maxRepairs) return null;
    const changed = redivide(size, division, rng.pick(open), 2 + rng.int(2), rng);
    if (rate(size, changed).total > mostDull) continue;
    const stillOpen = findOpen(changed);
    if (stillOpen.length > open.length) continue;
    division = changed;
    open = stillOpen;
  }
  return division;
}
