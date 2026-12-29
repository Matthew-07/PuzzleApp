import { describe, expect, it } from 'vitest';
import samples from '../src/samples/samples.json';
import { describeSample } from '../src/samples/samples';

/** Each file that uses this runs in its own process, as scoring takes a while. */
export function checkSamples(variants: string[]): void {
  describe('the test puzzles', () => {
    it.each(variants)('are up to date for %s', (id) => {
      const own = samples.filter(({ variant }) => variant === id);
      expect(own.length).toBeGreaterThan(20);
      // If this fails because the scores changed, run `npm run samples`.
      for (const at of [0, 0.25, 0.5, 0.75, 1]) {
        const sample = own[Math.round(at * (own.length - 1))]!;
        expect(describeSample(sample.variant, sample.seed)).toEqual(sample);
      }
    });
  });
}
