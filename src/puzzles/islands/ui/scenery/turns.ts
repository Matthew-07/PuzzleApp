import type { Rng } from '../../../random';

/** Gives the options one by one in a random order, and then starts again. */
export function takeTurns<T>(options: readonly T[], rng: Rng): () => T {
  const order = rng.shuffle([...options]);
  let turn = 0;
  return () => order[turn++ % order.length]!;
}
