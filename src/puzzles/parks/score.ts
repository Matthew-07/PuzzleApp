import type { Rated, Rating, Score } from '../types';
import { findCounting, findLinked } from './counting';
import { groupNumber } from './grid';
import { applyStep, simpleLevels } from './logic';
import { copyProgress, settle, startProgress, type Progress, type RuleSet } from './progress';
import { findSquares } from './squares';
import type { ParksStep, Technique } from './types';
import { findWhatIf } from './what-if';

/**
 * How difficult a puzzle is to carry out, for someone who knows every technique.
 *
 * Every number that decides it is here, all first guesses to be tuned by playing. One
 * point is a clear difference: because of `headroom`, any number of steps can't make a
 * puzzle as difficult as one step that is more than a point harder.
 */

/**
 * What the score tells apart. A region that lies in one row or column is a confinement to
 * the solver, but much easier to see than a row whose open cells are all in one region.
 */
export type Kind = Technique | 'regionInLine';

export const kindOf = ({ technique, groups }: ParksStep): Kind =>
  technique === 'confinement' && groups[0]!.kind === 'region' ? 'regionInLine' : technique;

/** Where each kind of step starts. Those that aren't listed need no thought. */
const base: Partial<Record<Kind, number>> = {
  blocking: 1,
  regionInLine: 1,
  confinement: 1.5,
  squeeze: 1.5,
  counting: 2,
  squares: 3,
  linked: 5.5,
  whatIf: 3,
};

/** Added when the reasoning starts from a row or column rather than a region. */
const fromLine: Partial<Record<Kind, number>> = {
  blocking: 0.5,
  confinement: 0.5,
  squeeze: 0.5,
  counting: 0.5,
};

const extra = {
  /** A region in one line, but only because of the crosses in the rest of it. */
  afterCrosses: 0.25,
  /** Blocking cells that don't touch, but share a row or column. */
  sharedLine: 0.25,
  sharedRegion: 0.5,
  /** The group keeps open cells, but they are too close together. */
  tooClose: 0.5,
  /** It only works because another group is partly filled. */
  reducedCapacity: 1.5,
  /** Counting groups that are only partly in the area. */
  perPiece: 1.5,
  /** Counting what groups can have at most, to see what another must have at least. */
  reversed: 0.5,
  /** Each group beyond two. */
  moreGroups: 0.5,
  /** Each square beyond two. */
  moreSquares: 0.25,
  /** Each linked count beyond two. */
  moreCounts: 0.5,
  /** Each piece to imagine. Pairs count half. */
  imagined: 0.75,
  /** Times 0 to 4 for how unnatural the idea is. */
  unnatural: 0.75,
};

/** Other options make a step easier to find, by at most this. */
const maxRelief = 0.6;
/** An option counts half as much for every bit that it is harder than the easiest one. */
const halfGap = 0.5;
/** Options harder than this no longer matter, so the slow ones needn't be looked for. */
const maxGap = 2;

/** How far above a step's own difficulty repetition can take the score. */
const headroom = 1;
/** How much of the way there each step takes it. Halved for each repeat of its kind. */
const share = 0.3;

type Parts = Rating['parts'];

export const sum = (parts: Parts) => parts.reduce((total, { value }) => total + value, 0);

/** What makes this step difficult, apart from how many others there are. */
export function rateStep(progress: Progress, step: ParksStep): Parts {
  const { technique, effort } = step;
  const kind = kindOf(step);
  const start = base[kind];
  if (start === undefined) return [];
  const parts: Parts = [{ reason: kind, value: start }];
  const add = (reason: keyof typeof extra, times = 1) => {
    if (times > 0) parts.push({ reason, value: extra[reason] * times });
  };

  if (kind === 'regionInLine' && !step.isWhole) add('afterCrosses');
  switch (technique) {
    case 'blocking':
      if (step.reach === 'line') add('sharedLine');
      if (step.reach === 'region') add('sharedRegion');
      if (effort === 2) add('tooClose');
      if (effort === 3) add('reducedCapacity');
      break;
    case 'squeeze':
      if (effort === 2) add('reducedCapacity');
      break;
    case 'counting': {
      const { isReversed, isPerPiece } = describeCounting(progress, step);
      if (isPerPiece) add('perPiece');
      if (isReversed) add('reversed');
      add('moreGroups', effort - 2);
      break;
    }
    case 'squares':
      add('moreSquares', step.squares.length - 2);
      break;
    case 'linked':
      add('moreCounts', step.counts.length - 2);
      break;
    case 'whatIf': {
      const imagined = step.whatIf!.forced.reduce((all, { isPair }) => all + (isPair ? 0.5 : 1), 0);
      add('imagined', imagined);
      add('unnatural', effort - imagined);
      break;
    }
  }
  const line = fromLine[kind];
  if (line && step.groups[0]!.kind !== 'region') parts.push({ reason: 'fromLine', value: line });
  return parts;
}

function describeCounting({ grid, needed }: Progress, { counts, groups }: ParksStep) {
  const { known, concluded } = counts[0]!;
  const numberOf = (group: ParksStep['groups'][number]) => groupNumber(grid.size, group);
  const before = new Map(known.map((bound) => [numberOf(bound.group), bound]));
  const isReversed = concluded.some(({ group, min }) => min > before.get(numberOf(group))!.min);
  const isPerPiece = groups.map(numberOf).some((group) => {
    const { min, max } = before.get(group)!;
    const relevant = isReversed ? max : min;
    return relevant > 0 && relevant < needed[group]!;
  });
  return { isReversed, isPerPiece };
}

/** A step that could be taken, and the position it leads to. */
export interface Option {
  step: ParksStep;
  difficulty: number;
  after: Progress;
}

/** Kinds of step with the least difficulty any of them can have, so later ones can wait. */
const tiers: { from: number; find: (progress: Progress) => ParksStep[] }[] = [
  { from: 0, find: findSimple },
  { from: 2, find: (progress) => [...findCounting(progress, Infinity), ...findSquares(progress)] },
  { from: 3, find: (progress) => [...findWhatIf(progress, Infinity), ...findLinked(progress)] },
];

export function findSimple(progress: Progress): ParksStep[] {
  return simpleLevels.flatMap((find) => find(progress));
}

/**
 * The steps that are at most `gap` harder than the easiest, or than `than` if given. Of
 * those that lead to the same position, only the easiest is included.
 */
export function findOptions(progress: Progress, gap: number, than = Infinity): Option[] {
  const options = new Map<string, Option>();
  let easiest = than;
  for (const { from, find } of tiers) {
    if (from > easiest + gap) break;
    for (const step of find(progress)) {
      const difficulty = sum(rateStep(progress, step));
      easiest = Math.min(easiest, difficulty);
      if (difficulty > easiest + gap) continue;
      const after = advance(progress, step);
      const key = keyOf(after);
      const same = options.get(key);
      if (!same || isEasier(step, difficulty, same)) options.set(key, { step, difficulty, after });
    }
  }
  return [...options.values()].filter(({ difficulty }) => difficulty <= easiest + gap);
}

/** Between equals, one with fewer cells to look at. */
function isEasier(step: ParksStep, difficulty: number, other: Option): boolean {
  return (difficulty - other.difficulty || step.evidence.length - other.step.evidence.length) < 0;
}

/** The position after a step and everything that follows from it without thought. */
export function advance(progress: Progress, step: ParksStep): Progress {
  const after = copyProgress(progress);
  applyStep(after, step);
  settle(after);
  return after;
}

const keyOf = ({ open }: Progress) => open.map(Number).join('');

/**
 * The route that always takes the easiest step. As deductions never undo each other, no
 * other route gets by with easier steps.
 */
export function findEasiestRoute(puzzle: RuleSet): ParksStep[] {
  const route: ParksStep[] = [];
  let progress = startProgress(puzzle);
  settle(progress);
  for (;;) {
    const options = findOptions(progress, 0);
    if (options.length === 0) return route;
    const easiest = options.reduce((best, option) =>
      isEasier(option.step, option.difficulty, best) ? option : best,
    );
    route.push(easiest.step);
    progress = easiest.after;
  }
}

/** Rates every step of a route in the position it comes in. */
export function rateRoute(puzzle: RuleSet, route: readonly ParksStep[]): Rated<ParksStep>[] {
  let progress = startProgress(puzzle);
  settle(progress);
  return route.map((step) => {
    const parts = rateStep(progress, step);
    const difficulty = sum(parts);
    const after = advance(progress, step);
    const others = findOptions(progress, maxGap, difficulty).filter(
      (option) => keyOf(option.after) !== keyOf(after) && isUseful(progress, option),
    );
    const gaps = others.map((option) => Math.max(0, option.difficulty - difficulty));
    const weight = gaps.reduce((all, gap) => all + 2 ** (-gap / halfGap), 0);
    const relief = maxRelief * (1 - 2 ** -weight);
    progress = after;
    const options = gaps.filter((gap) => gap <= halfGap).length;
    return { ...step, rating: { parts, options, relief, total: difficulty - relief } };
  });
}

/** Whether an option leads anywhere: to a piece, or to a cell no simple step gave before. */
function isUseful(before: Progress, { step, after }: Option): boolean {
  if (after.pieces.length > before.pieces.length) return true;
  const cellsOf = (progress: Progress) =>
    findSimple(progress).flatMap(({ placed, eliminated }) => [...placed, ...eliminated]);
  const known = new Set([...cellsOf(before), ...step.eliminated]);
  return cellsOf(after).some((cell) => !known.has(cell));
}

/**
 * Combines the steps, from the easiest to the hardest. Each one raises the score to at
 * least its own difficulty, and then some of the way to `headroom` above that. So the
 * hardest steps decide, and repetition matters less and less.
 */
export function scoreRoute(route: readonly Rated<ParksStep>[]): Score {
  const order = route.map((_, step) => step);
  order.sort((a, b) => route[a]!.rating.total - route[b]!.rating.total);
  const uses = new Map<Kind, number>();
  let total = 0;
  const build = order.map((step) => {
    const { rating } = route[step]!;
    const kind = kindOf(route[step]!);
    const used = uses.get(kind) ?? 0;
    uses.set(kind, used + 1);
    total = Math.max(total, rating.total);
    total += share * 2 ** -used * Math.max(0, rating.total + headroom - total);
    return { step, after: total };
  });
  return { total, build };
}
