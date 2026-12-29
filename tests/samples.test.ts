import { describe, expect, it } from 'vitest';
import { parks } from '../src/puzzles/parks';
import samples from '../src/samples/samples.json';
import { describeSample } from '../src/samples/samples';

describe('the test puzzles', () => {
  it.each(parks.variants.map(({ id }) => id))('are up to date for %s', (id) => {
    const own = samples.filter(({ variant }) => variant === id);
    expect(own.length).toBeGreaterThan(20);
    // If this fails because the scores changed, run `npm run samples`.
    for (const at of [0, 0.25, 0.5, 0.75, 1]) {
      const sample = own[Math.round(at * (own.length - 1))]!;
      expect(describeSample(sample.variant, sample.seed)).toEqual(sample);
    }
  });
});
