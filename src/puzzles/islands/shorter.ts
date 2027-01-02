import { sum } from '../score';
import type { Rated } from '../types';
import {
  covers,
  difficultyOf,
  findAgain,
  findOptions,
  pruneRoute,
  rateAmong,
  type Option,
} from './rate';
import {
  advance,
  countLeft,
  describeArea,
  findInArea,
  isKnown,
  isSolved,
  type IslandsStep,
  type Progress,
} from './steps';

/** How much harder than the hardest step that a puzzle needs any other may be. */
const tolerance = 0.5;
/**
 * How much harder it may be to find all that an area's neighbours tell about it, instead of a
 * part. In recorded solves, players nearly always did that in one go.
 */
export const finishing = 2;
/** But no more than this beyond the limit for other steps. */
const leeway = 0.5;
/** A step that is this many points harder has to find twice as much. */
const pointsPerDoubling = 2;

/** Whether the second step goes by more neighbours of the same area, and finds all that the first does. */
export const isPartOf = (half: IslandsStep, whole: IslandsStep): boolean =>
  half.technique === 'differ' &&
  whole.technique === 'differ' &&
  half.areas[0] === whole.areas[0] &&
  half.besides.length < whole.besides.length &&
  half.filled.every((cell) => whole.filled.includes(cell)) &&
  half.crossed.every((cell) => whole.crossed.includes(cell)) &&
  half.sizes.length <= whole.sizes.length;

/** What can be taken, without steps that stop halfway through an area. */
function leaveOutHalves(options: readonly Option[], hardest: number): Option[] {
  const isHalfOf = (half: Option, whole: Option) =>
    isPartOf(half.step, whole.step) &&
    whole.difficulty <= Math.min(half.difficulty + finishing, hardest + leeway);
  const isPossible = ({ difficulty }: Option) => difficulty <= hardest;
  return options.filter(
    (option) =>
      (isPossible(option) || options.some((half) => isPossible(half) && isHalfOf(half, option))) &&
      !(isPossible(option) && options.some((whole) => isHalfOf(option, whole))),
  );
}

/**
 * What is obvious after something changed: areas that only have one island left that fits. Only
 * those where the change itself shows it, so not what follows from these in turn.
 */
function findFollowing(before: Progress, after: Progress): IslandsStep[] {
  return after.layout.cellsOf.flatMap((_, area) => {
    if (describeArea(before, area) === describeArea(after, area)) return [];
    const step = findInArea(after, area).find(({ technique }) => technique === 'fit');
    return step?.choices === 1 && step.filled.length > 0 ? [{ ...step, isFollowing: true }] : [];
  });
}

const advanceAll = (progress: Progress, steps: readonly IslandsStep[]) => steps.reduce(advance, progress);

/** Always takes what finds the most for its difficulty, or all single areas at once. */
function findDirectRoute(start: Progress, hardest: number): IslandsStep[] {
  const route: IslandsStep[] = [];
  let progress = start;
  while (!isSolved(progress)) {
    const options = findOptions(progress);
    const least = options[0]?.difficulty;
    if (least === undefined) break;
    const before = progress;
    const possible = leaveOutHalves(options, Math.max(hardest, least));
    const fits = possible.filter(({ step }) => step.technique === 'fit');
    const choices = [fits, ...possible.map((option) => [option])]
      .filter((taken) => taken.length > 0)
      .map((taken) => {
        const steps = taken.map(({ step }) => step);
        const reached = advanceAll(before, steps);
        const following = findFollowing(before, reached);
        const after = advanceAll(reached, following);
        const harder = Math.max(...taken.map(({ difficulty }) => difficulty)) - least;
        const worth = (countLeft(before) - countLeft(after)) / 2 ** (harder / pointsPerDoubling);
        return { steps: [...steps, ...following], after, worth };
      });
    const best = choices.reduce((a, b) => (b.worth > a.worth ? b : a));
    route.push(...best.steps);
    progress = best.after;
  }
  return route;
}

const findHardest = (route: readonly Rated<IslandsStep>[]) =>
  Math.max(0, ...route.map(({ rating }) => sum(rating.parts)));

/**
 * A route with fewer pages than the easiest one, to read through. Its steps can be a little
 * harder than necessary. The score doesn't use it: players take easy steps first, even if they
 * find little.
 */
export function findShortRoute(
  start: Progress,
  easiest: readonly Rated<IslandsStep>[],
): Rated<IslandsStep>[] {
  const hardest = findHardest(easiest) + tolerance;
  const direct = condense(start, pruneRoute(start, findDirectRoute(start, hardest)));
  // Now and then, finding a lot at first leaves only steps that are much harder.
  return findHardest(direct) <= hardest + leeway ? direct : condense(start, easiest);
}

/**
 * Puts more on a page: all areas that only need a look at themselves, and what becomes obvious
 * right after a step.
 */
function condense(start: Progress, steps: readonly IslandsStep[]): Rated<IslandsStep>[] {
  let left = [...steps];
  const route: Rated<IslandsStep>[] = [];
  let progress = start;
  for (;;) {
    left = left.filter((step) => !isKnown(progress, step));
    const first = left[0];
    if (!first) return route;
    const before = progress;
    const options = findOptions(before);
    /** The same step from here, where it may have less left to find, or null if it isn't there. */
    const renew = (step: IslandsStep): Option | null => {
      const found = findAgain(before, step)
        .filter((each) => each.technique === step.technique && covers(before, each, step))
        .map((each) => ({ step: each, difficulty: difficultyOf(before, each) }));
      return found.length > 0 ? found.reduce((a, b) => (b.difficulty < a.difficulty ? b : a)) : null;
    };
    const taken =
      first.technique === 'fit'
        ? left.flatMap((step) => (step.technique === 'fit' ? (renew(step) ?? []) : []))
        : [renew(first) ?? { step: first, difficulty: difficultyOf(before, first) }];
    // What takes longest to find is what counts.
    const main = taken.reduce((a, b) => (b.difficulty > a.difficulty ? b : a));
    const all = [main, ...taken.filter((each) => each !== main)].map(({ step }) => step);
    const step: IslandsStep = {
      ...main.step,
      areas: all.length > 1 ? [...new Set(all.flatMap(({ areas }) => areas))] : main.step.areas,
      filled: all.flatMap(({ filled }) => filled),
      crossed: all.flatMap(({ crossed }) => crossed),
      sizes: all.flatMap(({ sizes }) => sizes),
    };
    const reached = advance(before, step);
    const following = findFollowing(before, reached);
    const rating = rateAmong(before, main, options);
    route.push({ ...step, rating }, ...following.map((each) => ({ ...each, rating })));
    progress = advanceAll(reached, following);
  }
}
