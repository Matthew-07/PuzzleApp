import { describe, expect, it } from 'vitest';
import { matchSteps } from '../scripts/match-steps';
import { parks } from '../src/puzzles/parks';
import { settle, startProgress, type Progress } from '../src/puzzles/parks/progress';
import { addUp } from '../src/puzzles/score';
import { advance, findOptions, keyOf, kindOf, type Option } from '../src/puzzles/parks/score';

const start = (seed: string) => {
  const progress = startProgress(parks.generate('medium-8-k1', seed));
  settle(progress);
  return progress;
};
const rate = (options: Option[]) =>
  addUp(options.map(({ step, difficulty }) => ({ kind: kindOf(step), difficulty }))).total;
/** Whether the steps, taken in order, settle everything that changed. */
function explains(before: Progress, after: Progress, steps: Option['step'][]): boolean {
  const reached = steps.reduce(advance, before);
  return before.open.every((open, cell) => !open || after.open[cell] || !reached.open[cell]);
}

describe('matchSteps', () => {
  it('explains any single step, at least as easily as it was made', () => {
    for (const seed of ['match', 'steps', 'moves']) {
      const before = start(seed);
      for (const option of findOptions(before, Infinity)) {
        const match = matchSteps(before, option.after)!;
        expect(explains(before, option.after, match.steps)).toBe(true);
        expect(match.difficulty).toBeLessThanOrEqual(rate([option]));
      }
    }
  });

  it('finds simple steps that were combined, rather than one hard step', () => {
    let combined = 0;
    for (const seed of ['match', 'steps', 'moves']) {
      const before = start(seed);
      for (const first of findOptions(before, 0.5)) {
        for (const second of findOptions(first.after, 0.5)) {
          const match = matchSteps(before, second.after)!;
          expect(explains(before, second.after, match.steps)).toBe(true);
          expect(match.difficulty).toBeLessThanOrEqual(rate([first, second]));
          if (match.steps.length > 1) combined++;
        }
      }
    }
    expect(combined).toBeGreaterThan(5);
  });

  it('has nothing to explain a move that would take far more steps', () => {
    const before = start('match');
    const { easiest } = parks.explain(parks.generate('medium-8-k1', 'match'));
    const solved = easiest.reduce<Progress>(advance, before);
    expect(solved.open.some(Boolean)).toBe(false);
    if (easiest.length > 6) expect(matchSteps(before, solved)).toBeNull();
    expect(keyOf(before)).toBe(keyOf(start('match')));
  });
});
