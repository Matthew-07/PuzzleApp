import { parks } from '../puzzles/parks';
import { nameStep } from '../puzzles/parks/ui/describe';

/**
 * Puzzles to try out while tuning the difficulty score, found by `scripts/samples.ts`.
 * Temporary: to remove it, delete this folder and that script, and what refers to them.
 */
export interface Sample {
  variant: string;
  seed: string;
  score: number;
  /** The kind of step that decides the score of the easiest route. */
  hardest: string;
  /** How many of each kind of step the easiest route has. */
  steps: Record<string, number>;
}

export function describeSample(variant: string, seed: string): Sample {
  const puzzle = parks.generate(variant, seed);
  const { easiest, score } = parks.explain(puzzle);
  const steps: Record<string, number> = {};
  for (const step of easiest) steps[nameStep(step)] = (steps[nameStep(step)] ?? 0) + 1;
  const last = score.build.at(-1);
  return {
    variant,
    seed,
    score: Math.round(parks.score(puzzle) * 100) / 100,
    hardest: last ? nameStep(easiest[last.step]!) : '',
    steps,
  };
}
