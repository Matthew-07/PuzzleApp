import { describe, expect, it } from 'vitest';
import { parks, type ParksPuzzle } from '../src/puzzles/parks';
import { findVariant, scoreRanges, variants } from '../src/puzzles/parks/levels';
import prepared from '../src/puzzles/parks/prepared.json';
import type { PreparedList } from '../src/puzzles/prepared';
import { checkPuzzle, checkRoutes, countSmallest } from './parks-variants';

const list = prepared as unknown as PreparedList;
const requested = Number(process.env.PUZZLES_PER_VARIANT) || 0;

/** `count` of them, spread evenly from the first to the last. */
const spread = <T>(items: T[], count: number): T[] =>
  items.length <= count
    ? items
    : Array.from({ length: count }, (_, at) => items[Math.round((at * (items.length - 1)) / (count - 1))]!);

/** Checks the prepared puzzles of some variants. Files run in parallel, and scoring is slow. */
export function checkLevels(ids: string[]): void {
  describe.each(variants.filter(({ id }) => ids.includes(id)))('prepared puzzles for $id', (variant) => {
    const own = list[variant.id]!;
    const make = (seed: string) => parks.generate(variant.id, seed) as ParksPuzzle;

    it('are enough, all different, and within the range of the level', () => {
      expect(own.length).toBeGreaterThanOrEqual(100);
      expect(new Set(own.map(([seed]) => seed)).size).toBe(own.length);
      for (const [, score] of own) expect(findVariant(variant, score)).toBe(variant);
    });

    it('are valid', () => {
      for (const [index, [seed]] of spread(own, requested || 10).entries()) {
        const puzzle = make(seed);
        const { steps } = checkPuzzle(puzzle, variant);
        expect(countSmallest(puzzle)).toBeLessThanOrEqual(variant.size === 6 ? 1 : 0);
        if (index < 3) checkRoutes(puzzle, steps);
      }
    });

    // If this fails because the scores changed, run `npm run levels -- 200 new`.
    it('still have the scores in the list', () => {
      for (const [seed, score] of spread(own, 3)) {
        expect(parks.score(make(seed))).toBeCloseTo(score, 1);
      }
    });
  });

  it('covers every score from the easiest level up, without gaps', () => {
    const ranges = Object.values(scoreRanges);
    ranges.slice(1).forEach(({ from }, index) => expect(from).toBe(ranges[index]!.to));
  });
}
