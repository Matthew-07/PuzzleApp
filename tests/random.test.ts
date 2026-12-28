import { describe, expect, it } from 'vitest';
import { createRng } from '../src/puzzles/random';

const draw = (seed: string) => {
  const rng = createRng(seed);
  return Array.from({ length: 20 }, () => rng.int(1000));
};

describe('createRng', () => {
  it('repeats for the same seed and differs for another', () => {
    expect(draw('a')).toEqual(draw('a'));
    expect(draw('a')).not.toEqual(draw('b'));
  });

  it('spreads evenly over the range', () => {
    const rng = createRng('spread');
    const counts = new Array(6).fill(0);
    for (let i = 0; i < 60_000; i++) counts[rng.int(6)]++;
    for (const count of counts) expect(Math.abs(count - 10_000)).toBeLessThan(500);
  });

  it('shuffles without losing anything', () => {
    const items = Array.from({ length: 30 }, (_, i) => i);
    const shuffled = createRng('shuffle').shuffle([...items]);
    expect(shuffled).not.toEqual(items);
    expect(shuffled.sort((a, b) => a - b)).toEqual(items);
  });
});
