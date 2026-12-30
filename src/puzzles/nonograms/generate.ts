import { createRng } from '../random';
import { findClues, solveByLines } from './lines';
import type { NonogramPuzzle } from './types';

/** With fewer, most grids have several solutions. With more, the clues give too much away. */
const percentFilled = 55;
/** About half of the grids will do, so this is never reached. */
const maxAttempts = 1000;

/**
 * Fills cells at random until the grid can be solved one line at a time. That way it has
 * only one solution, and never needs a guess.
 */
export function generatePuzzle(size: number, seed: string, version: number): NonogramPuzzle {
  const rng = createRng(`nonograms/${version}/${size}/${seed}`);
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const filled = Array.from({ length: size * size }, () => rng.int(100) < percentFilled);
    const clues = findClues(filled, size);
    if (solveByLines(clues.rows, clues.columns).includes(null)) continue;
    return { size, ...clues, solution: filled.flatMap((each, cell) => (each ? [cell] : [])) };
  }
  throw new Error(`Seed ${seed} gives no ${size}×${size} nonogram`);
}
