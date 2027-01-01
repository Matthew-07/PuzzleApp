import type { Rating, Score } from './types';

/** Scoring that works the same for every puzzle that rates its solving steps. */

/**
 * Steps are easier to find if there are more of them, or if there is less to search. Both
 * together take off at most this.
 */
const maxRelief = 0.6;
/** With this many open cells or more, the area to search takes nothing off. */
const largeArea = 100;
/** How much the area matters: halving it does as much as this many equally easy options. */
const areaWeight = 0.25;
/** An option counts half as much for every bit that it is harder than the easiest one. */
export const halfGap = 0.5;
/** Options harder than this no longer matter, so the slow ones needn't be looked for. */
export const maxGap = 2;

/** How far above a step's own difficulty repetition can take the score. */
const headroom = 1;
/** How much of the way there each step takes it. Halved for each repeat of its kind. */
const share = 0.3;

export type Parts = Rating['parts'];

export const sum = (parts: Parts) => parts.reduce((total, { value }) => total + value, 0);

/**
 * What comes off a step's difficulty for other steps, by how much harder each of them is, and
 * for how little of the board is left to search.
 */
export function relieveBy(
  harder: readonly number[],
  openCells: number,
): Pick<Rating, 'options' | 'relief' | 'area'> {
  const gaps = harder.map((gap) => Math.max(0, gap));
  const weight = gaps.reduce((all, gap) => all + 2 ** (-gap / halfGap), 0);
  const relief = maxRelief * (1 - 2 ** -weight);
  // Goes by the number of cells and not by the share of the board, so that sizes compare.
  const searched = Math.min(1, openCells / largeArea) ** areaWeight;
  const area = (maxRelief - relief) * (1 - searched);
  return { options: gaps.filter((gap) => gap <= halfGap).length, relief, area };
}

/** A step on a route, as far as the score is concerned. */
export interface Taken {
  kind: string;
  difficulty: number;
}

/**
 * Combines the steps, from the easiest to the hardest. Each one raises the score to at
 * least its own difficulty, and then some of the way to `headroom` above that. So the
 * hardest steps decide, and repetition matters less and less.
 */
export function addUp(route: readonly Taken[]): Score {
  const order = route.map((_, step) => step);
  order.sort((a, b) => route[a]!.difficulty - route[b]!.difficulty);
  const uses = new Map<string, number>();
  let total = 0;
  const build = order.map((step) => {
    const { kind, difficulty } = route[step]!;
    const used = uses.get(kind) ?? 0;
    uses.set(kind, used + 1);
    total = Math.max(total, difficulty);
    total += share * 2 ** -used * Math.max(0, difficulty + headroom - total);
    return { step, after: total };
  });
  return { total, build };
}

/**
 * Turns points into the difficulty that players see. Most Parks puzzles with one piece per group
 * have between 1 and 3 points, and the hardest with two have 9. This spreads the first over
 * 0 to 5 and has the others go on to 10, without changing the order.
 */
export function toDifficulty(points: number): number {
  return 4.5 * Math.log(Math.max(1, points));
}
