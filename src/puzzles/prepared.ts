/** Seeds of puzzles found beforehand, with their scores, for every variant of a puzzle. */
export type PreparedList = Record<string, [seed: string, score: number][]>;

/** Loaded only when needed. */
const lists: Record<string, () => Promise<unknown>> = {
  parks: () => import('./parks/prepared.json').then((module) => module.default),
};

export async function loadPrepared(puzzleId: string): Promise<PreparedList> {
  const load = lists[puzzleId];
  if (!load) throw new Error(`No puzzles prepared for ${puzzleId}`);
  return (await load()) as PreparedList;
}

/**
 * Picks a puzzle that wasn't played before. Once all have been, any but the last one can
 * come back. `chance` is from 0 up to 1.
 */
export function pickSeed(seeds: string[], played: string[], chance: number): string {
  const fresh = seeds.filter((seed) => !played.includes(seed));
  const others = seeds.filter((seed) => seed !== played.at(-1));
  const options = [fresh, others, seeds].find(({ length }) => length > 0);
  if (!options) throw new Error('There are no puzzles to pick from');
  return options[Math.floor(chance * options.length)]!;
}
