import { createRng, type Rng } from '../random';
import { gradePuzzle } from './grade';
import { solveLogically } from './logic';
import { countGiveaways, growRegions, makeUnique, type RegionRules } from './regions';
import type { ParksPuzzle, ParksVariant } from './types';

/** Far more than any variant needs; it only stops an impossible request looping forever. */
const maxAttempts = 50_000;

/** Beyond this it is quicker to start again. */
const maxRepairMoves = 60;

/**
 * Tries boards until one has a single solution and exactly the requested difficulty.
 * Each attempt has its own seed. Attempts are counted rather than timed, so the result
 * doesn't depend on the speed of the device.
 */
export function generatePuzzle(
  variant: ParksVariant,
  seed: string,
  version: number,
): { puzzle: ParksPuzzle; attempts: number } {
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const rng = createRng(`parks/${version}/${variant.id}/${seed}/${attempt}`);
    const puzzle = tryPuzzle(variant, rng);
    if (puzzle && gradePuzzle(solveLogically(puzzle)) === variant.difficulty) {
      return { puzzle, attempts: attempt };
    }
  }
  throw new Error(`No ${variant.id} puzzle found in ${maxAttempts} attempts`);
}

/** Makes a board with one solution, of any difficulty. Returns null if repair fails. */
function tryPuzzle({ size, k, difficulty }: ParksVariant, rng: Rng): ParksPuzzle | null {
  const rules: RegionRules = { size, k, maxGiveaways: difficulty === 'easy' ? 1 : 0 };
  const solution = placePieces(size, k, rng);
  const grown = growRegions(size, seedRegions(solution, k), rng);
  if (countGiveaways(grown, rules) > rules.maxGiveaways) return null;
  const regions = makeUnique(grown, solution, rules, maxRepairMoves, rng);
  return regions && { size, k, regions, solution };
}

/** The starting cells of each region. */
function seedRegions(solution: number[], k: number): number[][] {
  if (k !== 1) throw new Error('Generating with more than one piece per region comes in step 3');
  return solution.map((cell) => [cell]);
}

/** Puts k pieces in every row and column with none touching, in ascending order. */
export function placePieces(size: number, k: number, rng: Rng): number[] {
  const perColumn: number[] = new Array(size).fill(0);
  const rows: number[][] = [];

  function fillRow(row: number): boolean {
    if (row === size) return true;
    const above = rows[row - 1] ?? [];
    const free: number[] = [];
    for (let column = 0; column < size; column++) {
      const touching = above.some((other) => Math.abs(other - column) <= 1);
      if (perColumn[column]! < k && !touching) free.push(column);
    }
    return choose(row, rng.shuffle(free), []);
  }

  /** Extends `chosen` to k columns, then moves on to the next row. */
  function choose(row: number, free: number[], chosen: number[]): boolean {
    if (chosen.length < k) {
      return free.some((column, index) => {
        const rest = free.slice(index + 1).filter((other) => Math.abs(other - column) > 1);
        return choose(row, rest, [...chosen, column]);
      });
    }
    rows.push(chosen);
    for (const column of chosen) perColumn[column]!++;
    if (fillRow(row + 1)) return true;
    for (const column of chosen) perColumn[column]!--;
    rows.pop();
    return false;
  }

  if (!fillRow(0)) throw new Error(`${k} per row does not fit a ${size}×${size} grid`);
  return rows
    .flatMap((columns, row) => columns.map((column) => row * size + column))
    .sort((a, b) => a - b);
}
