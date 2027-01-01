import type { Progress } from '../src/puzzles/parks/progress';
import { addUp } from '../src/puzzles/score';
import { findOptions, keyOf, kindOf, type Option } from '../src/puzzles/parks/score';
import type { ParksStep } from '../src/puzzles/parks/types';

/** Steps that together explain a move, and how difficult they are as a score. */
export interface Match {
  steps: ParksStep[];
  difficulty: number;
}

/** A position that some steps lead to. */
interface Path extends Match {
  progress: Progress;
  ratings: number[];
}

/** People rarely keep more than this in mind without marking anything. */
const maxSteps = 3;
/** Positions to look at before settling for the best match so far. */
const maxPositions = 300;

/**
 * The easiest explanation for a move, going by the position it led to: one step, or a few
 * that were worked out before marking anything. A chain counts as difficult as a puzzle
 * with just those steps would. So one hard step only explains a move if no few simple ones
 * do so more easily.
 *
 * It can't tell what the player really saw, only what would have been the easiest to see.
 */
export function matchSteps(before: Progress, after: Progress): Match | null {
  const goal = before.open.flatMap((open, cell) => (open && !after.open[cell] ? [cell] : []));
  const isExplained = (progress: Progress) => goal.every((cell) => !progress.open[cell]);

  let best: Path | null = null;
  const paths: Path[] = [{ steps: [], ratings: [], difficulty: 0, progress: before }];
  const seen = new Set<string>();
  for (let count = 0; count < maxPositions && paths.length > 0; ) {
    // Further steps never make a chain easier, so nothing after the easiest path is missed.
    const next = paths.reduce((a, b) => (b.difficulty < a.difficulty ? b : a));
    paths.splice(paths.indexOf(next), 1);
    if (best && next.difficulty >= best.difficulty) break;
    const key = `${next.steps.length} ${keyOf(next.progress)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    count++;
    for (const option of findOptions(next.progress, Infinity)) {
      const path = extend(next, option);
      if (best && path.difficulty >= best.difficulty) continue;
      if (isExplained(path.progress)) best = path;
      else if (path.steps.length < maxSteps) paths.push(path);
    }
  }
  return best && { steps: best.steps, difficulty: best.difficulty };
}

function extend({ steps, ratings }: Path, { step, difficulty, after }: Option): Path {
  const all = { steps: [...steps, step], ratings: [...ratings, difficulty] };
  const taken = all.steps.map((each, at) => ({ kind: kindOf(each), difficulty: all.ratings[at]! }));
  return { ...all, progress: after, difficulty: addUp(taken).total };
}
