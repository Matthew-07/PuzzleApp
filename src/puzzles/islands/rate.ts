import { sum, type Parts } from '../score';
import type { Rated, Score } from '../types';
import {
  advance,
  countOpen,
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

/*
 * The points say how long a step takes to find: one more point is twice as long. They come from
 * recorded solves. For each move these tell which steps there were to choose from, which one the
 * player saw first, and how long that took.
 */

/** What each kind of step takes by itself. */
const base: Record<Technique, number> = {
  fit: 3,
  differ: 3.4,
  twins: 3.9,
  block: 4.15,
  room: 3.9,
  // Too rare in recorded solves to tell, but it compares two areas as well.
  pair: 3.9,
};

const extra = {
  /** Each doubling of the open cells in the area. */
  cells: 0.3,
  /** Each halving of the area by cells that are settled already. */
  settled: -1.15,
  /** Each area beside it, as all of them could matter. */
  neighbours: 0.33,
  /** Each neighbour beyond the first whose size is needed. */
  moreSizes: 1.6,
  /** Each of those sizes that was worked out, but that the board doesn't show. */
  hiddenSizes: 1.2,
  /** Each of those neighbours that is finished, and stands out. */
  finished: -1.15,
  /** Each doubling of the cells that the other area has left, if there are two to compare. */
  otherArea: 1.05,
  /** A part of the island is there already. */
  started: -0.2,
  /** The island takes up all that is left. */
  fillsAll: -0.25,
};

/** The area whose island a step is about, which for some kinds isn't the first. */
const mainArea = ({ technique, areas }: IslandsStep) => areas[technique === 'room' ? 1 : 0]!;
const otherArea = ({ technique, areas }: IslandsStep) => areas[technique === 'room' ? 0 : 1];

/** What makes this step difficult, apart from how many others there are. */
export function rateStep(progress: Progress, step: IslandsStep): Parts {
  const { layout, known, sizes, shown } = progress;
  const area = mainArea(step);
  const other = otherArea(step);
  const cells = layout.cellsOf[area]!;
  const open = Math.max(1, countOpen(progress, area));
  const inside = cells.filter((cell) => known[cell] === true).length;
  const left = listSizes(sizes[area]!);
  const isFinished = (each: number) => countOpen(progress, each) === 0;
  const count = (isIt: (each: number) => boolean) => step.besides.filter(isIt).length;

  const values: Record<keyof typeof extra, number> = {
    cells: Math.log2(open),
    settled: Math.log2(cells.length / open),
    neighbours: layout.besides[area]!.length,
    moreSizes: Math.max(0, step.besides.length - 1),
    hiddenSizes: count(
      (each) => shown[each] === null && listSizes(sizes[each]!).length === 1 && !isFinished(each),
    ),
    finished: count(isFinished),
    otherArea:
      // A step that joins several areas only looks at one of them at a time.
      other === undefined || step.technique === 'fit'
        ? 0
        : Math.log2(
            Math.max(1, layout.cellsOf[other]!.filter((cell) => known[cell] !== false).length),
          ),
    started: inside > 0 ? 1 : 0,
    fillsAll: left.length === 1 && left[0] === open + inside ? 1 : 0,
  };
  return [
    { reason: step.technique, value: base[step.technique] },
    ...Object.entries(extra).flatMap(([reason, value]) => {
      const times = values[reason as keyof typeof extra];
      return times === 0 ? [] : [{ reason, value: value * times }];
    }),
  ];
}

/** Browsers can differ in the last digits, and a seed has to give the same puzzle in all of them. */
export const round = (value: number) => Math.round(value * 1e6) / 1e6;

export const difficultyOf = (progress: Progress, step: IslandsStep) => round(sum(rateStep(progress, step)));

export interface Option {
  step: IslandsStep;
  difficulty: number;
}

/** With what it finds out, to tell which options are different. */
export interface Found extends Option {
  key: string;
}

const finders = [findInArea, findTwins, findBlocks, findRoom, findPairs];

const resultOf = ({ filled, crossed, sizes }: IslandsStep) =>
  `${filled} ${crossed} ${sizes.map(({ area, sizes: left }) => `${area}:${left}`)}`;

/** The steps that start from one area. They depend on nothing more than two borders away. */
export function findFrom(progress: Progress, area: number): Found[] {
  if (countOpen(progress, area) === 0) return [];
  return finders
    .flatMap((find) => find(progress, area))
    .map((step) => ({ step, difficulty: difficultyOf(progress, step), key: resultOf(step) }));
}

/** From the easiest to the hardest. Of those that find the same, only the easiest. */
export function mergeOptions(found: readonly Found[][]): Found[] {
  const options = new Map<string, Found>();
  for (const option of found.flat()) {
    const same = options.get(option.key);
    if (!same || option.difficulty < same.difficulty) options.set(option.key, option);
  }
  return [...options.values()].sort((a, b) => a.difficulty - b.difficulty);
}

/** All steps that can be taken here. */
export const findOptions = (progress: Progress): Option[] =>
  mergeOptions(progress.layout.cellsOf.map((_, area) => findFrom(progress, area)));

/**
 * What the steps that can be taken make up for together. Every one of them could be seen first,
 * so each makes the wait shorter. But in recorded solves others helped less than that would
 * say, so their speeds add up as squares: two that are equally easy take off half a point. Easier
 * ones count as equally easy, as this step isn't found any sooner for how easy they are.
 */
export function reliefAmong(difficulty: number, options: readonly Option[]): number {
  const squares = options.reduce(
    (all, each) => all + 4 ** Math.min(0, difficulty - each.difficulty),
    0,
  );
  return round(Math.log2(Math.max(1, squares)) / 2);
}

/** Options up to this much harder are shown as about as easy. */
const halfAsFast = 1;

/** Rates a step among all that can be taken. */
export function rateAmong(progress: Progress, { step, difficulty }: Option, options: Option[]) {
  const relief = reliefAmong(difficulty, options);
  return {
    parts: rateStep(progress, step),
    options: options.filter((each) => each.step !== step && each.difficulty <= difficulty + halfAsFast)
      .length,
    relief,
    area: 0,
    total: difficulty - relief,
  };
}

/** Always takes the easiest step, until the goal is reached or nothing is left to find. */
export function findRoute(
  start: Progress,
  isDone: (progress: Progress) => boolean = isSolved,
): { steps: Rated<IslandsStep>[]; end: Progress } {
  const steps: Rated<IslandsStep>[] = [];
  let progress = start;
  while (!isDone(progress)) {
    const options = findOptions(progress);
    const easiest = options[0];
    if (!easiest) break;
    steps.push({ ...easiest.step, rating: rateAmong(progress, easiest, options) });
    progress = advance(progress, easiest.step);
  }
  return { steps, end: progress };
}

interface Limited<Step> {
  step: Step;
  maxDifficulty: number;
}

/**
 * Leaves out the steps that a route can do without. Going backwards, each is dropped if those
 * after it still hold, without getting harder, and still reach the goal. Ratings stay as they
 * were, among all that could be found on the way there.
 */
export function pruneRoute<Step extends IslandsStep>(
  start: Progress,
  route: readonly Step[],
  isDone: (progress: Progress) => boolean = isSolved,
): Step[] {
  const before: Progress[] = [];
  let progress = start;
  const limited = route.map((step): Limited<Step> => {
    before.push(progress);
    const maxDifficulty = difficultyOf(progress, step);
    progress = advance(progress, step);
    return { step, maxDifficulty };
  });
  let kept: Limited<Step>[] = [];
  for (let index = route.length - 1; index >= 0; index--) {
    if (!replay(before[index]!, kept, isDone)) kept = [limited[index]!, ...kept];
  }
  const shorter = replay(start, kept, isDone) ?? [...route];
  return shorter.length < route.length ? pruneRoute(start, shorter, isDone) : shorter;
}

/** Takes these steps again from another position. Null if they no longer reach the goal. */
function replay<Step extends IslandsStep>(
  from: Progress,
  steps: readonly Limited<Step>[],
  isDone: (progress: Progress) => boolean,
): Step[] | null {
  const taken: Step[] = [];
  let progress = from;
  for (const { step, maxDifficulty } of steps) {
    if (isDone(progress)) break;
    if (isKnown(progress, step)) continue;
    const found = findAgain(progress, step).find(
      (each) =>
        covers(progress, each, step) &&
        difficultyOf(progress, each) <= maxDifficulty,
    );
    if (!found) return null;
    taken.push({ ...step, ...found });
    progress = advance(progress, found);
  }
  return isDone(progress) ? taken : null;
}

/** Whether a step finds all that another one did, except for what is known by now. */
export function covers({ known, sizes }: Progress, found: IslandsStep, step: IslandsStep): boolean {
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

export function findAgain(progress: Progress, step: IslandsStep): IslandsStep[] {
  const find = {
    fit: findInArea,
    differ: findInArea,
    twins: findTwins,
    block: findBlocks,
    room: findRoom,
    pair: findPairs,
  }[step.technique];
  return find(progress, mainArea(step));
}

/**
 * Areas that only need a look at themselves, one after the other, become one step as long as
 * none of them needs what another one shows. Taken apart they would fill many pages.
 */
export function joinFits(
  start: Progress,
  route: readonly Rated<IslandsStep>[],
): Rated<IslandsStep>[] {
  const joined: Rated<IslandsStep>[] = [];
  let progress = start;
  let before = start;
  for (const step of route) {
    const last = joined.at(-1);
    const again =
      last?.technique === 'fit' && step.technique === 'fit'
        ? findInArea(before, step.areas[0]!).find((each) => covers(progress, each, step))
        : undefined;
    if (last && again?.technique === 'fit') {
      // The one that takes longest to find is the first, and the one that counts.
      const [harder, easier] = last.rating.total < step.rating.total ? [step, last] : [last, step];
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

/** How many points a step has that usually takes a second to find. */
const oneSecond = 2.73;
/**
 * A wait that is long enough to feel stuck, in seconds. In recorded solves about as many were
 * longer than this as the score expects.
 */
const longWait = 40;
/** How much luck there is: the higher, the more often a step takes far longer than usual. */
const spread = 0.6;

/** How likely it is that finding a step with these points takes a long time. */
export const chanceOfWait = (points: number) =>
  round((1 + (spread * longWait) / 2 ** (points - oneSecond)) ** (-1 / spread));

/**
 * How often to expect a long wait. Easy steps hardly add to it, no matter how many there are:
 * a puzzle that only takes long isn't difficult.
 */
export function scoreRoute(route: readonly Rated<IslandsStep>[]): Score {
  const order = route.map((_, step) => step);
  order.sort((a, b) => route[a]!.rating.total - route[b]!.rating.total);
  let total = 0;
  const build = order.map((step) => {
    total = round(total + chanceOfWait(route[step]!.rating.total));
    return { step, after: total };
  });
  return { total, build };
}

export function begin(puzzle: IslandsPuzzle): Progress {
  const progress = startProgress(puzzle);
  settle(progress);
  return progress;
}

/**
 * What `expectWaits` would say, going by the easiest steps alone. About eight times as fast,
 * but only good enough to compare boards that are much alike, and mostly too high.
 */
export const estimateWaits = (puzzle: IslandsPuzzle): number =>
  round(
    findRoute(begin(puzzle)).steps.reduce((all, { rating }) => all + chanceOfWait(rating.total), 0),
  );
