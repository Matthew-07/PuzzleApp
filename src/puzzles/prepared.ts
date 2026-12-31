/** Seeds of puzzles found beforehand, with their scores, for every variant of a puzzle. */
export type PreparedList = Record<string, [seed: string, score: number][]>;

/** Only for puzzles that need them. Loaded when needed. */
const lists: Record<string, () => Promise<unknown>> = {
  parks: () => import('./parks/prepared.json').then((module) => module.default),
};

/** Null for puzzles that are made from any seed. */
export async function loadPrepared(puzzleId: string): Promise<PreparedList | null> {
  return ((await lists[puzzleId]?.()) ?? null) as PreparedList | null;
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

export type FindScore = (variantId: string, seed: string) => number | undefined;

/** The scores that were worked out beforehand. Other puzzles have none. */
export async function loadScores(puzzleId: string): Promise<FindScore> {
  const prepared = (await loadPrepared(puzzleId)) ?? {};
  const scores = new Map(
    Object.entries(prepared).flatMap(([variantId, puzzles]) =>
      puzzles.map(([seed, score]) => [`${variantId} ${seed}`, score] as const),
    ),
  );
  return (variantId, seed) => scores.get(`${variantId} ${seed}`);
}
