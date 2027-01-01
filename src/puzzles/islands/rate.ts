import { addUp, maxGap, relieveBy, sum, type Parts } from '../score';
import type { Rated, Score } from '../types';
import {
  advance,
  findBlocks,
  findInArea,
  findPairs,
  findRoom,
  findTwins,
  isKnown,
  isSolved,
  listSizes,
  settle,
  startProgress,
  type IslandsStep,
  type Progress,
  type Technique,
} from './steps';
import type { IslandsPuzzle } from './types';

/** Where each kind of step starts. */
const base: Record<Technique, number> = {
  fit: 1,
  differ: 1.25,
  twins: 1.5,
  block: 1.75,
  room: 2,
  pair: 3,
};

const extra = {
  /** Each doubling of the islands that the areas could still have, beyond four. */
  choices: 0.1,
  /** The area has no number, so all its sizes have to be thought of. */
  openSize: 0.25,
  /** Nothing on the board changes, so the size has to be remembered or written down. */
  onlySize: 0.5,
  /** Each neighbour beyond the first whose size is needed. */
  moreNeighbours: 0.25,
  /** The areas only look like twins because of crossed-out cells. */
  pastCrosses: 0.25,
};

/** What makes this step difficult, apart from how many others there are. */
export function rateStep(progress: Progress, step: IslandsStep): Parts {
  const { layout, sizes } = progress;
  const { technique, areas, besides, filled, crossed, choices } = step;
  const parts = [{ reason: technique as string, value: base[technique] }];
  const add = (reason: string, value: number) => {
    if (value > 0) parts.push({ reason, value });
  };
  if (technique !== 'twins' && technique !== 'pair') {
    add('choices', extra.choices * Math.max(0, Math.log2(choices / 4)));
    add('openSize', listSizes(sizes[areas[0]!]!).length > 1 ? extra.openSize : 0);
  }
  if (technique === 'twins' && areas.some((area) => layout.cellsOf[area]!.length > 2)) {
    add('pastCrosses', extra.pastCrosses);
  }
  add('onlySize', filled.length + crossed.length === 0 ? extra.onlySize : 0);
  add('moreNeighbours', extra.moreNeighbours * (besides.length - 1));
  return parts;
}

export interface Option {
  step: IslandsStep;
  difficulty: number;
}

/** Easiest first. The slower ones are only looked for if nothing easier is enough. */
const tiers: { from: number; find: (progress: Progress, area: number) => IslandsStep[] }[] = [
  { from: base.fit, find: findInArea },
  { from: base.twins, find: findTwins },
  { from: base.block, find: findBlocks },
  { from: base.room, find: findRoom },
  { from: base.pair, find: findPairs },
];

/** What a step finds out, to tell which ones are different. */
export const resultOf = ({ filled, crossed, sizes }: IslandsStep) =>
  `${filled} ${crossed} ${sizes.map(({ area, sizes: left }) => `${area}:${left}`)}`;

/**
 * The steps that can be taken here, from the easiest up to `gap` harder than that, or than
 * `than` if it is given. Of those that find the same, only the easiest.
 */
export function findOptions(progress: Progress, gap: number, than = Infinity): Option[] {
  const options = new Map<string, Option>();
  let easiest = than;
  for (const { from, find } of tiers) {
    if (from > easiest + gap) break;
    for (const area of progress.layout.cellsOf.keys()) {
      for (const step of find(progress, area)) {
        const difficulty = sum(rateStep(progress, step));
        easiest = Math.min(easiest, difficulty);
        const key = resultOf(step);
        const same = options.get(key);
        if (!same || difficulty < same.difficulty) options.set(key, { step, difficulty });
      }
    }
  }
  return [...options.values()]
    .filter(({ difficulty }) => difficulty <= easiest + gap)
    .sort((a, b) => a.difficulty - b.difficulty);
}

/** Always takes the easiest step, until the goal is reached or nothing is left to find. */
export function findRoute(
  start: Progress,
  isDone: (progress: Progress) => boolean = isSolved,
): { steps: IslandsStep[]; end: Progress } {
  const steps: IslandsStep[] = [];
  let progress = start;
  while (!isDone(progress)) {
    const easiest = findOptions(progress, 0)[0];
    if (!easiest) break;
    steps.push(easiest.step);
    progress = advance(progress, easiest.step);
  }
  return { steps, end: progress };
}

/** Sums of the same parts can differ by this much. */
const rounding = 1e-9;

interface Limited {
  step: IslandsStep;
  maxDifficulty: number;
}

/**
 * Leaves out the steps that a route can do without. Going backwards, each is dropped if those
 * after it still hold, without getting harder, and still reach the goal.
 */
export function pruneRoute(
  start: Progress,
  route: readonly IslandsStep[],
  isDone: (progress: Progress) => boolean = isSolved,
): IslandsStep[] {
  const before: Progress[] = [];
  let progress = start;
  const limited = route.map((step): Limited => {
    before.push(progress);
    const maxDifficulty = sum(rateStep(progress, step));
    progress = advance(progress, step);
    return { step, maxDifficulty };
  });
  let kept: Limited[] = [];
  for (let index = route.length - 1; index >= 0; index--) {
    if (!replay(before[index]!, kept, isDone)) kept = [limited[index]!, ...kept];
  }
  const shorter = replay(start, kept, isDone) ?? [...route];
  return shorter.length < route.length ? pruneRoute(start, shorter, isDone) : shorter;
}

/** Takes these steps again from another position. Null if they no longer reach the goal. */
function replay(
  from: Progress,
  steps: readonly Limited[],
  isDone: (progress: Progress) => boolean,
): IslandsStep[] | null {
  const taken: IslandsStep[] = [];
  let progress = from;
  for (const { step, maxDifficulty } of steps) {
    if (isDone(progress)) break;
    if (isKnown(progress, step)) continue;
    const found = findAgain(progress, step).find(
      (each) =>
        covers(progress, each, step) &&
        sum(rateStep(progress, each)) <= maxDifficulty + rounding,
    );
    if (!found) return null;
    taken.push(found);
    progress = advance(progress, found);
  }
  return isDone(progress) ? taken : null;
}

/** Whether a step finds all that another one did, except for what is known by now. */
function covers({ known, sizes }: Progress, found: IslandsStep, step: IslandsStep): boolean {
  return (
    step.filled.every((cell) => known[cell] !== null || found.filled.includes(cell)) &&
    step.crossed.every((cell) => known[cell] !== null || found.crossed.includes(cell)) &&
    step.sizes.every(({ area, sizes: left }) => {
      const before = listSizes(sizes[area]!);
      const after = found.sizes.find((each) => each.area === area)?.sizes ?? before;
      return before.filter((size) => after.includes(size)).every((size) => left.includes(size));
    })
  );
}

function findAgain(progress: Progress, { technique, areas }: IslandsStep): IslandsStep[] {
  const area = areas[technique === 'room' ? 1 : 0]!;
  const find = {
    fit: findInArea,
    differ: findInArea,
    twins: findTwins,
    block: findBlocks,
    room: findRoom,
    pair: findPairs,
  }[technique];
  return find(progress, area);
}

/**
 * Areas that only need a look at themselves, one after the other, become one step as long as
 * none of them needs what another one shows. Taken apart they would fill many pages.
 */
export function joinFits(start: Progress, route: readonly IslandsStep[]): IslandsStep[] {
  const joined: IslandsStep[] = [];
  let progress = start;
  let before = start;
  for (const step of route) {
    const last = joined.at(-1);
    const again =
      last?.technique === 'fit' && step.technique === 'fit'
        ? findInArea(before, step.areas[0]!).find((each) => covers(progress, each, step))
        : undefined;
    if (last && again?.technique === 'fit') {
      const [harder, easier] = [last, again].sort(
        (a, b) => sum(rateStep(before, b)) - sum(rateStep(before, a)),
      ) as [IslandsStep, IslandsStep];
      joined[joined.length - 1] = {
        ...harder,
        areas: [...new Set([...harder.areas, ...easier.areas])],
        filled: [...last.filled, ...again.filled],
        crossed: [...last.crossed, ...again.crossed],
        sizes: [...last.sizes, ...again.sizes],
      };
    } else {
      before = progress;
      joined.push(step);
    }
    progress = advance(progress, step);
  }
  return joined;
}

export function rateRoute(start: Progress, route: readonly IslandsStep[]): Rated<IslandsStep>[] {
  let progress = start;
  return route.map((step) => {
    const parts = rateStep(progress, step);
    const difficulty = sum(parts);
    const others = findOptions(progress, maxGap, difficulty).filter(
      (option) => resultOf(option.step) !== resultOf(step) && isUseful(progress, option.step),
    );
    const open = progress.known.filter((each) => each === null).length;
    const rest = relieveBy(others.map((option) => option.difficulty - difficulty), open);
    progress = advance(progress, step);
    return { ...step, rating: { parts, ...rest, total: difficulty - rest.relief - rest.area } };
  });
}

/** Whether a step fills a cell, settles a size, or makes that possible right after it. */
function isUseful(progress: Progress, step: IslandsStep): boolean {
  if (step.filled.length + step.sizes.length > 0) return true;
  const { areaOf } = progress.layout;
  const areas = new Set(step.crossed.map((cell) => areaOf[cell]!));
  const count = (at: Progress) =>
    [...areas].reduce(
      (all, area) =>
        all +
        findInArea(at, area).reduce(
          (found, { filled, sizes }) => found + filled.length + sizes.length,
          0,
        ),
      0,
    );
  return count(advance(progress, step)) > count(progress);
}

export const scoreRoute = (route: readonly Rated<IslandsStep>[]): Score =>
  addUp(route.map(({ technique, rating }) => ({ kind: technique, difficulty: rating.total })));

export function begin(puzzle: IslandsPuzzle): Progress {
  const progress = startProgress(puzzle);
  settle(progress);
  return progress;
}
