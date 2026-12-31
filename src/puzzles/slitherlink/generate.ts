import { createRng, type Rng } from '../random';
import { findLayout, line, linesAround, open, solve } from './solve';
import type { SlitherlinkPuzzle } from './types';

/** How often a cell is added that touches only one other, which makes the loop long and winding. */
const percentThin = 88;
/** Once this much of the board is inside, no more cells are added that shorten the loop. */
const percentInside = 60;
/** Two or three are normal, so this is never reached. */
const maxAttempts = 1000;

/**
 * Makes a random loop, and then takes away numbers while it can still be solved.
 *
 * That happens in two stages: first while the simplest rules are enough, and then a few more
 * that take looking at corners. Without the first stage, those simple rules can't draw a single
 * line on about half of the boards, which would be a hard start.
 */
export function generatePuzzle(size: number, seed: string, version: number): SlitherlinkPuzzle {
  const rng = createRng(`slitherlink/${version}/${size}/${seed}`);
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const inside = growInside(size, rng);
    const solution = linesAround(size, (cell) => inside[cell]!);
    const lines = new Set(solution);
    const numbers: (number | null)[] = findLayout(size).cells.map(
      (around) => around.filter((edge) => lines.has(edge)).length,
    );
    if (!isSolved(solve(size, numbers, false))) continue;
    hideNumbers(size, numbers, false, numbers.length, rng);
    hideNumbers(size, numbers, true, Math.floor(size / 2), rng);

    const start = solve(size, numbers, false)!;
    if (isSolved(start) || !start.includes(line)) continue;
    return { size, numbers, solution };
  }
  throw new Error(`Seed ${seed} gives no ${size}×${size} loop`);
}

const isSolved = (edges: Int8Array | null) => edges !== null && !edges.includes(open);

/** Takes away numbers in random order, up to a limit, while the puzzle can still be solved. */
function hideNumbers(
  size: number,
  numbers: (number | null)[],
  withCorners: boolean,
  most: number,
  rng: Rng,
): void {
  let hidden = 0;
  for (const cell of rng.shuffle([...numbers.keys()])) {
    if (hidden === most) return;
    const number = numbers[cell]!;
    if (number === null) continue;
    numbers[cell] = null;
    if (isSolved(solve(size, numbers, withCorners))) hidden++;
    else numbers[cell] = number;
  }
}

/** The cells around one, clockwise from above. Every other one shares an edge with it. */
const around = [
  [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1],
] as const;

/**
 * Picks the cells inside the loop, starting with one and adding others. They stay in one piece
 * without holes and never touch at a corner only, so there is always a single loop around them.
 */
function growInside(size: number, rng: Rng): boolean[] {
  const inside: boolean[] = new Array(size * size).fill(false);
  inside[rng.int(inside.length)] = true;

  /** How many edges a cell shares with the inside, or 0 if it can't be added. */
  const touching = (cell: number): number => {
    const [x, y] = [cell % size, Math.floor(cell / size)];
    const ring = around.map(([right, down]) => {
      const [column, row] = [x + right, y + down];
      const isOnBoard = column >= 0 && column < size && row >= 0 && row < size;
      return isOnBoard && inside[row * size + column]!;
    });
    let [groups, edges] = [0, 0];
    for (const [place, isTaken] of ring.entries()) {
      if (!isTaken) continue;
      const after = ring[(place + 1) % 8];
      if (!after) groups++;
      if (place % 2 === 0) edges++;
      // Touches it only at a corner.
      else if (!after && !ring[place - 1]) return 0;
    }
    // Between two groups it would close a ring, with a hole in the middle.
    return groups === 1 ? edges : 0;
  };

  for (let count = 1; ; count++) {
    const thin: number[] = [];
    const thick: number[] = [];
    for (const [cell, isTaken] of inside.entries()) {
      const edges = isTaken ? 0 : touching(cell);
      if (edges > 0) (edges === 1 ? thin : thick).push(cell);
    }
    const isFull = count * 100 >= size * size * percentInside;
    const options = isFull || thick.length === 0 ? thin : thick;
    const next = thin.length > 0 && rng.int(100) < percentThin ? thin : options;
    if (next.length === 0) return inside;
    inside[rng.pick(next)] = true;
  }
}
