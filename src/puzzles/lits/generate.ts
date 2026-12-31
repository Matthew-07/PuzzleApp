import { isConnected } from '../cells';
import { createRng, type Rng } from '../random';
import { clash, findPlaces, type Places } from './pieces';
import { isWithin, noArea, placesWithin, solve } from './solve';
import type { LitsPuzzle } from './types';

/** Four cells would give the piece away. */
const smallestArea = 5;
const largestArea = 12;
/** From here on, other areas are more likely to get the next cell. */
const largeArea = 8;
/** Usually enough, and otherwise it is quicker to start again. */
const maxChanges = 200;
/** At most 60 in 900 puzzles, so this is never reached. */
const maxAttempts = 5000;

/** A board that can be solved, but where some cells may not belong to an area yet. */
interface Board {
  areas: number[];
  /** Where the piece of each area lies. */
  pieces: readonly number[];
  /** What `findOthers` gives for each area, once that has been needed. */
  others: (Others | undefined)[];
}

/**
 * Random areas around random pieces practically never leave one solution. So this starts with
 * areas that are nothing but their pieces, and adds the other cells one by one, always so that
 * the puzzle can still be solved.
 */
export function generatePuzzle(
  { size, areaCount }: { size: number; areaCount: number },
  seed: string,
  version: number,
): LitsPuzzle {
  const rng = createRng(`lits/${version}/${size}/${seed}`);
  const places = findPlaces(size);
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const pieces = placePieces(places, areaCount, rng);
    const board = pieces && fillBoard(places, pieces, rng);
    if (!board) continue;
    // The rule that everything is connected would be pointless.
    if (!solve(places, board.areas, { connects: false })!.includes(null)) continue;
    return {
      size,
      areas: board.areas,
      solution: board.pieces.flatMap((place) => places.cells[place]!).sort((a, b) => a - b),
    };
  }
  throw new Error(`Seed ${seed} gives no ${size}×${size} LITS`);
}

/** Tries to place this many pieces that follow the rules, each touching an earlier one. */
function placePieces(places: Places, count: number, rng: Rng): number[] | null {
  const { cells, through, beside } = places;
  const pieces = [rng.int(cells.length)];
  const filled = new Set(cells[pieces[0]!]!);
  while (pieces.length < count) {
    const edge = through.flatMap((_, cell) =>
      !filled.has(cell) && beside[cell]!.some((next) => filled.has(next)) ? [cell] : [],
    );
    const options = [...new Set(edge.flatMap((cell) => through[cell]!))];
    let place: number;
    do {
      if (options.length === 0) return null;
      const index = rng.int(options.length);
      place = options[index]!;
      options[index] = options.at(-1)!;
      options.pop();
    } while (!isAllowed(places, place, pieces, filled));
    pieces.push(place);
    for (const cell of cells[place]!) filled.add(cell);
  }
  return pieces;
}

/** Whether a piece follows the rules beside others, apart from being connected to them. */
function isAllowed(
  places: Places,
  place: number,
  others: readonly number[],
  filled: ReadonlySet<number>,
): boolean {
  return (
    !places.cells[place]!.some((cell) => filled.has(cell)) &&
    !others.some((other) => clash(places, place, other)) &&
    !places.squares[place]!.some((square) => square.every((cell) => filled.has(cell)))
  );
}

/**
 * Gives every cell to an area. When no more fit, it frees some cells near one that is left
 * over, or moves a piece there, and goes on. Returns null if that takes too long.
 */
function fillBoard(places: Places, pieces: readonly number[], rng: Rng): Board | null {
  const start = places.beside.map((_, cell) =>
    pieces.findIndex((place) => places.cells[place]!.includes(cell)),
  );
  let board: Board = { areas: start, pieces, others: [] };
  addCells(places, board, rng);
  for (let change = 0; ; change++) {
    const open = findOpenCells(board);
    if (open.length === 0) return board;
    if (change === maxChanges) return null;
    const cell = rng.pick(open);
    const changed =
      rng.int(2) === 0 ? movePiece(places, board, cell, rng) : freeCells(places, board, cell, rng);
    if (!changed) continue;
    addCells(places, changed, rng, cell);
    if (changed.areas[cell] !== noArea && countMissing(changed) <= countMissing(board)) board = changed;
  }
}

function measureAreas({ areas, pieces }: Board): number[] {
  const sizes = pieces.map(() => 0);
  for (const area of areas) if (area !== noArea) sizes[area]!++;
  return sizes;
}

/** Cells without an area, or if there are none, those of areas that are too small. */
function findOpenCells(board: Board): number[] {
  const sizes = measureAreas(board);
  const cells = [...board.areas.keys()];
  const free = cells.filter((cell) => board.areas[cell] === noArea);
  return free.length > 0 ? free : cells.filter((cell) => sizes[board.areas[cell]!]! < smallestArea);
}

/** How far a board is from being finished. */
function countMissing(board: Board): number {
  const free = board.areas.filter((area) => area === noArea).length;
  return measureAreas(board).reduce((sum, size) => sum + Math.max(0, smallestArea - size), free);
}

/**
 * Gives cells to areas beside them for as long as the board can still be solved. If `first` is
 * given, it stops when that cell turns out not to work for any area.
 */
function addCells(places: Places, board: Board, rng: Rng, first?: number): void {
  const { areas, pieces, others } = board;
  const sizes = measureAreas(board);
  const within = placesWithin(places, areas);
  // A cell that doesn't work for an area won't do so later either, when the area is larger.
  const failed = new Set<number>();
  for (;;) {
    const options = listOptions(places, areas, sizes, failed, first);
    if (options.length === 0) return;
    const option = rng.pick(options);
    const [cell, area] = [Math.floor(option / sizes.length), option % sizes.length];
    areas[cell] = area;
    const added = places.through[cell]!.filter((place) => isWithin(areas, places.cells[place]!, area));
    const before = within[area]!;
    within[area] = [...before, ...added];
    others[area] ??= findOthers(places, pieces, area);
    // The board could be solved before, so it is enough to find out that the new cell is empty.
    const works =
      !added.some((place) => canMove(places, others[area]!, place)) &&
      solve(places, areas, { until: cell, within })![cell] === false;
    if (works) {
      sizes[area]!++;
      continue;
    }
    areas[cell] = noArea;
    within[area] = before;
    failed.add(option);
    if (cell !== first) continue;
    const isStuck = places.beside[cell]!.every(
      (next) => areas[next] !== noArea && failed.has(cell * sizes.length + areas[next]!),
    );
    if (isStuck) return;
  }
}

/** Ways to give a cell to an area, as numbers. Better ones are there more often. */
function listOptions(
  places: Places,
  areas: readonly number[],
  sizes: readonly number[],
  failed: ReadonlySet<number>,
  first: number | undefined,
): number[] {
  const options: number[] = [];
  areas.forEach((taken, cell) => {
    if (taken !== noArea) return;
    for (const next of places.beside[cell]!) {
      const area = areas[next]!;
      if (area === noArea || sizes[area]! >= largestArea) continue;
      const option = cell * sizes.length + area;
      if (failed.has(option)) continue;
      // Small areas first, but above all the cell that was left over before.
      const weight =
        cell === first ? 200 : sizes[area]! < smallestArea ? 20 : sizes[area]! < largeArea ? 4 : 1;
      for (let ticket = 0; ticket < weight; ticket++) options.push(option);
    }
  });
  return options;
}

/** All pieces but one. */
interface Others {
  pieces: number[];
  filled: ReadonlySet<number>;
  /** Which connected part each filled cell belongs to, counted from 0. */
  partOf: ReadonlyMap<number, number>;
  partCount: number;
}

function findOthers(places: Places, pieces: readonly number[], area: number): Others {
  const others = pieces.filter((_, other) => other !== area);
  const filled = new Set(others.flatMap((place) => places.cells[place]!));
  const partOf = new Map<number, number>();
  let partCount = 0;
  for (const start of filled) {
    if (partOf.has(start)) continue;
    const part = new Set([start]);
    for (const cell of part) {
      partOf.set(cell, partCount);
      for (const next of places.beside[cell]!) if (filled.has(next)) part.add(next);
    }
    partCount++;
  }
  return { pieces: others, filled, partOf, partCount };
}

/**
 * Whether the piece that is missing among the others could lie here. If this isn't its place in
 * the solution, there would be a second one. This is much quicker to find out than by solving
 * the board, and is often the reason why a cell can't be added.
 */
function canMove(places: Places, { pieces, filled, partOf, partCount }: Others, place: number): boolean {
  if (!isAllowed(places, place, pieces, filled)) return false;
  const joined = new Set<number>();
  for (const cell of places.cells[place]!) {
    for (const next of places.beside[cell]!) if (partOf.has(next)) joined.add(partOf.get(next)!);
  }
  return joined.size === partCount;
}

const distance = (size: number, a: number, b: number): number =>
  Math.max(Math.abs((a % size) - (b % size)), Math.abs(Math.floor(a / size) - Math.floor(b / size)));

/** Takes cells near this one out of their areas, and also others of the areas beside it. */
function freeCells(places: Places, { areas, pieces, others }: Board, near: number, rng: Rng): Board {
  const reach = 1 + rng.int(2);
  const affected = new Set(places.beside[near]!.map((cell) => areas[cell]!));
  const kept = areas.map((area, cell) => {
    const isFreed =
      distance(places.size, cell, near) <= reach || (affected.has(area) && rng.int(3) === 0);
    return isFreed ? noArea : area;
  });
  return joinToPieces(places, { areas: kept, pieces, others });
}

/** Moves the piece of an area near this cell, if it finds another place for it. */
function movePiece(places: Places, board: Board, near: number, rng: Rng): Board | null {
  const { size, cells, through } = places;
  const close = (reach: number) =>
    [...board.areas.keys()].filter((cell) => distance(size, cell, near) <= reach);
  const candidates = close(1).map((cell) => board.areas[cell]!).filter((area) => area !== noArea);
  if (candidates.length === 0) return null;
  const area = rng.pick(candidates);
  const areas = board.areas.map((each) => (each === area ? noArea : each));
  const others = board.pieces.filter((_, other) => other !== area);
  const filled = new Set(others.flatMap((place) => cells[place]!));
  const options = close(2)
    .filter((cell) => areas[cell] === noArea)
    .flatMap((cell) => through[cell]!);
  for (let tries = 0; tries < 8 && options.length > 0; tries++) {
    const place = rng.pick(options);
    if (place === board.pieces[area] || !isAllowed(places, place, others, filled)) continue;
    if (!isConnected(size, [...filled, ...cells[place]!])) continue;
    for (const cell of cells[place]!) areas[cell] = area;
    const moved = joinToPieces(places, { areas, pieces: board.pieces.with(area, place), others: [] });
    if (solve(places, moved.areas)?.includes(null) === false) return moved;
    areas.forEach((each, cell) => {
      if (each === area) areas[cell] = noArea;
    });
  }
  return null;
}

/** Makes sure that areas have their pieces, and frees cells that aren't joined to them. */
function joinToPieces(places: Places, { areas, pieces, others }: Board): Board {
  const joined = areas.map(() => noArea);
  pieces.forEach((place, area) => {
    const reached = new Set(places.cells[place]!);
    for (const cell of reached) {
      joined[cell] = area;
      for (const next of places.beside[cell]!) if (areas[next] === area) reached.add(next);
    }
  });
  return { areas: joined, pieces, others };
}
