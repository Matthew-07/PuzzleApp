import { describe, expect, it } from 'vitest';
import { randomSeed, seedCharacters } from '../src/game/seed';

describe('randomSeed', () => {
  it('is easy to copy by hand, and different every time', () => {
    expect(seedCharacters).not.toMatch(/[aeioumvljzsbq012589]/);
    const seeds = Array.from({ length: 200 }, randomSeed);
    for (const seed of seeds) {
      expect(seed).toMatch(new RegExp(`^[${seedCharacters}]{3}-[${seedCharacters}]{3}$`));
    }
    expect(new Set(seeds).size).toBeGreaterThan(195);
  });
});
