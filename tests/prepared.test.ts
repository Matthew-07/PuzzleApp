import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadGame, loadVariant, startNewGame } from '../src/game/store';
import { findLogic } from '../src/puzzles/logic';
import { nonograms } from '../src/puzzles/nonograms';
import { parks } from '../src/puzzles/parks';
import { gradedVariants } from '../src/puzzles/parks/graded';
import { loadPrepared, pickSeed } from '../src/puzzles/prepared';
import { getValue, setValue } from '../src/storage/db';

// The worker needs a browser.
vi.mock('../src/puzzles/worker-client', () => ({
  generate: (puzzleId: string, variantId: string, seed: string) =>
    Promise.resolve(findLogic(puzzleId).generate(variantId, seed)),
}));

describe('pickSeed', () => {
  it('only gives puzzles that were not played, as long as there are any', () => {
    for (const chance of [0, 0.5, 0.999]) {
      expect(pickSeed(['a', 'b', 'c'], ['c', 'a'], chance)).toBe('b');
    }
    expect(pickSeed(['a', 'b', 'c'], [], 0.999)).toBe('c');
  });

  it('starts again after the last one, but not with the same puzzle', () => {
    for (const chance of [0, 0.999]) {
      expect(pickSeed(['a', 'b', 'c'], ['b', 'c', 'a'], chance)).not.toBe('a');
    }
    expect(pickSeed(['a'], ['a'], 0)).toBe('a');
    expect(() => pickSeed([], [], 0)).toThrow('no puzzles');
  });
});

describe('startNewGame', () => {
  beforeEach(() => setValue('played:parks', undefined));

  it('starts a listed puzzle, and remembers it and the variant', async () => {
    const { seed, variantId } = await startNewGame(parks, 'k1-easy-6');
    const listed = (await loadPrepared('parks'))![variantId]!.map(([each]) => each);
    expect(listed).toContain(seed);
    expect(await loadGame('parks')).toMatchObject({ seed, variantId });
    expect(await loadVariant(parks)).toBe('k1-easy-6');

    const next = await startNewGame(parks, 'k1-easy-6');
    expect(next.seed).not.toBe(seed);
    expect(await getValue('played:parks')).toEqual({ 'k1-easy-6': [seed, next.seed] });
  });

  it('takes any seed for puzzles without a list', async () => {
    const { seed } = await startNewGame(nonograms, '10x10');
    expect(await loadGame('nonograms')).toMatchObject({ seed, variantId: '10x10' });
    expect(await loadVariant(nonograms)).toBe('10x10');
    expect((await startNewGame(nonograms, '10x10')).seed).not.toBe(seed);
    expect(await getValue('played:nonograms')).toBeUndefined();
  });

  it('goes on from a variant that is no longer offered with the closest level', async () => {
    const ids = parks.variants.map(({ id }) => id);
    for (const { id } of gradedVariants) expect(ids).toContain(parks.replaced[id]);
    expect((await startNewGame(parks, 'hard-9-k1')).variantId).toBe('k1-hard-9');
    await setValue('variant:parks', 'easy-7-k1');
    expect(await loadVariant(parks)).toBe('k1-easy-7');
  });
});
