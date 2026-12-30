import type { Rated, Rating, Score } from '../types';
import { findCounting, findLinked } from './counting';
import { groupNumber } from './grid';
import { applyStep, simpleLevels } from './logic';
import { copyProgress, settle, startProgress, type Progress, type RuleSet } from './progress';
import { findSquares } from './squares';
import type { Containment, Group, ParksStep, Technique } from './types';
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
export type Kind = Technique | 'regionInLine' | 'linesInRegions' | 'regionsInLines';

export function kindOf({ technique, groups, containment }: ParksStep): Kind {
  if (technique === 'confinement' && groups[0]!.kind === 'region') return 'regionInLine';
  if (!containment) return technique;
  const [inner, outer] = [containment.inner[0]!.kind, containment.outer[0]!.kind];
  // Regions that fit in lines can share them with others, which have to be looked past.
  if (inner === 'region') return 'regionsInLines';
  return outer === 'region' ? 'linesInRegions' : technique;
}

/** Where each kind of step starts. Those that aren't listed need no thought. */
const base: Partial<Record<Kind, number>> = {
  blocking: 1,
  regionInLine: 1,
  confinement: 1.25,
  squeeze: 1.5,
  counting: 2,
  linesInRegions: 1.25,
  regionsInLines: 1.75,
  squares: 3,
  linked: 5.5,
  whatIf: 3,
};

/** Added when the reasoning starts from a row or column rather than a region. */
const fromLine: Partial<Record<Kind, number>> = {
  // In recorded solves these took by far the longest to find of all the simple steps.
  blocking: 1.5,
  squeeze: 0.5,
  counting: 0.5,
};

const extra = {
  /** Blocking cells that don't touch, but share a row or column. */
  sharedLine: 0.25,
  /** The same, but with a row for some of the cells and a column for others. */
  sharedLines: 0.4,
  sharedRegion: 0.5,
  /** The group keeps open cells, but they are too close together. */
  tooClose: 0.5,
  /** The same, but only because the imagined piece takes up room in another group. */
  usesRoom: 1.5,
  /** It only works because another group is partly filled. */
  reducedCapacity: 1.5,
  /** Counting groups that are only partly in the area. */
  perPiece: 1.5,
  /** Counting what groups can have at most, to see what another must have at least. */
  reversed: 0.5,
  /** Each group beyond two, when counting per piece. */
  moreGroups: 0.5,
  // Counting whole groups is easiest by going through the lines one by one from an edge of
  // the board, until there have been as many regions as lines. These are what makes that
  // take longer, or makes it impossible.
  /** Each line beyond two. */
  moreLines: 0.2,
  /** Each time that one of the regions starts or stops from one line to the next. */
  changes: 0.15,
  /** How much the borders shift from line to line: times the share of cells that differ. */
  jagged: 1,
  /** Each time that a region comes back within a line, after another one. */
  returning: 0.1,
  // Regions that fit in lines are seen as one block instead. These make it stand out less.
  /** Each row or column across the lines that has cells both inside and outside the block. */
  mixed: 0.1,
  /** Each time that the regions don't touch, so that the block falls apart. */
  scattered: 0.3,
  /** The lines are next to each other, but don't start from an edge. */
  awayFromEdge: 0.4,
  /** Each interruption between the lines. */
  apart: 0.6,
  /** Each interruption by lines that have all their pieces, also on the way from the edge. */
  finishedLines: 0.1,
  /** Each region that would be in the way, if its cells weren't crossed out. At most three. */
  crossedOut: 0.25,
  /** Blocking a region only works because some of its cells are crossed out. */
  pastCrosses: 0.25,
  /** Counting rows in columns or the other way round, without any borders to go by. */
  linesOnly: 0.5,
  /** Each square beyond two. */
  moreSquares: 0.25,
  /** Each linked count beyond two. */
  moreCounts: 0.5,
  /** Each piece to imagine. Pairs count half. */
  imagined: 0.75,
  /** Times 0 to 4 for how unnatural the idea is, unless it is one of only two options. */
  unnatural: 0.75,
};

/**
 * All there is to check in a count adds less and less, and never more than this together.
 * Once it takes a careful look anyway, one more thing hardly matters.
 */
const maxChecks = 2;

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

  if (technique === 'confinement') {
    add('crossedOut', countInTheWay(progress, { inner: step.groups, outer: step.within }));
  }
  switch (technique) {
    case 'blocking':
      if (step.reach === 'line') add('sharedLine');
      if (step.reach === 'lines') add('sharedLines');
      if (step.reach === 'region') add('sharedRegion');
      // Rows and columns always need crosses for this, so `fromLine` already includes it.
      if (!step.isWhole && step.groups[0]!.kind === 'region') add('pastCrosses');
      if (effort === 2) add(step.usesRoom ? 'usesRoom' : 'tooClose');
      if (effort === 3) add('reducedCapacity');
      break;
    case 'squeeze':
      if (effort === 2) add('reducedCapacity');
      break;
    case 'counting': {
      if (step.containment) {
        const look = lookAt(progress, step.containment);
        // What there is to check. Without regions there are no borders.
        add('moreLines', look.lines - 2);
        if (kind === 'regionsInLines') {
          add('mixed', countMixed(progress, step.containment));
          add('scattered', countBlocks(progress, step.containment.inner) - 1);
        } else if (kind === 'linesInRegions') {
          add('changes', look.changes);
          add('jagged', look.jagged);
          add('returning', look.returning);
        }
        add('finishedLines', look.finishedBreaks);
        add('crossedOut', countInTheWay(progress, step.containment));
        const checks = sum(parts) - start;
        const reduced = maxChecks * (1 - Math.exp(-checks / maxChecks));
        if (checks > 0) parts.push({ reason: 'diminishing', value: reduced - checks });
        // Where the lines are decides how the count can be found at all, so it adds in full.
        if (look.breaks > 0 || !look.startsAtEdge) add('awayFromEdge');
        add('apart', look.breaks);
        if (kind === 'counting') add('linesOnly');
        return parts;
      }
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
      if (step.whatIf!.options > 2) add('unnatural', effort - imagined);
      break;
    }
  }
  const line = fromLine[kind];
  if (line && step.groups[0]!.kind !== 'region') parts.push({ reason: 'fromLine', value: line });
  return parts;
}

/** What there is to take in when going through the lines of a count one by one. */
function lookAt({ grid, open, needed }: Progress, { inner, outer, isWhole }: Containment) {
  const { size } = grid;
  const numberOf = (group: Group) => groupNumber(size, group);
  const [areInner, areOuter] = [inner, outer].map((groups) => new Set(groups.map(numberOf)));
  const isLines = inner[0]!.kind !== 'region';
  const lines = (isLines ? inner : outer).map(numberOf).sort((a, b) => a - b);
  const counted = isLines ? areOuter! : areInner!;

  // Lines that have all their pieces hardly interrupt.
  const first = lines[0]! - (lines[0]! % size);
  const isBetween = (from: number, to: number) =>
    needed.some((count, line) => line >= from && line < to && count > 0 && !lines.includes(line));
  const breaks = lines.filter((line, at) => at > 0 && isBetween(lines[at - 1]!, line)).length;
  const [start, end] = [lines[0]! - first, first + size - 1 - lines.at(-1)!];
  const startsAtEdge = !isBetween(first, lines[0]!) || !isBetween(lines.at(-1)!, first + size);
  const interruptions = lines.filter((line, at) => at > 0 && line > lines[at - 1]! + 1).length;
  const skipsFromEdge = startsAtEdge && start > 0 && end > 0;
  const finishedBreaks = interruptions - breaks + (skipsFromEdge ? 1 : 0);

  // Crosses can simplify the picture, but the borders under them are still there to go by.
  const isOpen = (cell: number) => open[cell]!;
  const shape = isWhole
    ? simplest(shapeOf(grid, lines, counted, isOpen), shapeOf(grid, lines, counted, () => true))
    : shapeOf(grid, lines, counted, isOpen);
  return { ...shape, lines: lines.length, breaks, finishedBreaks, startsAtEdge };
}

type Shape = Record<'changes' | 'jagged' | 'returning', number>;

function simplest(a: Shape, b: Shape): Shape {
  const weigh = (shape: Shape) =>
    (Object.keys(shape) as (keyof Shape)[]).reduce((all, key) => all + shape[key] * extra[key], 0);
  return weigh(a) <= weigh(b) ? a : b;
}

/** How the regions run through the lines, going by the visible cells only. */
function shapeOf(
  { size, groupCells, groupsOf }: Progress['grid'],
  lines: readonly number[],
  counted: ReadonlySet<number>,
  isVisible: (cell: number) => boolean,
): Shape {
  // The region of each visible cell, line by line.
  const rows = lines.map((line) =>
    groupCells[line]!.map((cell) => (isVisible(cell) ? groupsOf[cell]![2] : null)),
  );
  let [changes, shifted, returning] = [0, 0, 0];
  rows.forEach((row, at) => {
    const known = row.filter((region) => region !== null);
    const parts = known.filter((region, x) => region !== known[x - 1]);
    returning += parts.filter((region, x) => counted.has(region) && parts.indexOf(region) < x).length;
    const before = rows[at - 1];
    if (!before) return;
    for (const region of counted) if (row.includes(region) !== before.includes(region)) changes++;
    shifted += row.filter((region, x) => {
      const other = before[x]!;
      const areKnown = region !== null && other !== null;
      return areKnown && region !== other && (counted.has(region) || counted.has(other));
    }).length;
  });
  return {
    changes,
    jagged: lines.length > 1 ? shifted / (size * (lines.length - 1)) : 0,
    returning,
  };
}

/** How many rows or columns across the lines have open cells of these regions and of others. */
function countMixed({ grid, open }: Progress, { inner, outer }: Containment): number {
  const { size, groupCells, groupsOf } = grid;
  const block = new Set(inner.map((group) => groupNumber(size, group)));
  const across = outer[0]!.kind === 'row' ? 1 : 0;
  const [inside, outside] = [new Set<number>(), new Set<number>()];
  for (const line of outer) {
    for (const cell of groupCells[groupNumber(size, line)]!) {
      const groups = groupsOf[cell]!;
      if (open[cell]) (block.has(groups[2]) ? inside : outside).add(groups[across]);
    }
  }
  return [...inside].filter((line) => outside.has(line)).length;
}

/** How many separate blocks these regions form, going by the borders and not by crosses. */
function countBlocks({ grid }: Progress, regions: readonly Group[]): number {
  const { size, groupCells, groupsOf } = grid;
  const left = new Set(regions.map((group) => groupNumber(size, group)));
  let blocks = 0;
  for (const first of left) {
    blocks++;
    left.delete(first);
    const block = [first];
    for (const region of block) {
      for (const cell of groupCells[region]!) {
        const beside = [cell - size, cell + size];
        if (cell % size > 0) beside.push(cell - 1);
        if (cell % size < size - 1) beside.push(cell + 1);
        for (const other of beside) {
          const next = groupsOf[other]?.[2];
          if (next !== undefined && left.delete(next)) block.push(next);
        }
      }
    }
  }
  return blocks;
}

/** How many regions would break the rule if their cells weren't crossed out, up to three. */
function countInTheWay(
  { grid, needed }: Progress,
  { inner, outer }: Pick<Containment, 'inner' | 'outer'>,
): number {
  const areOuter = new Set(outer.map((group) => groupNumber(grid.size, group)));
  const regions = new Set<number>();
  for (const group of inner) {
    for (const cell of grid.groupCells[groupNumber(grid.size, group)]!) {
      const groups = grid.groupsOf[cell]!;
      // A finished region is seen to be out of the way by its pieces.
      if (!groups.some((other) => areOuter.has(other)) && needed[groups[2]]! > 0) {
        regions.add(groups[2]);
      }
    }
  }
  return Math.min(3, regions.size);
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
  { from: 1.25, find: (progress) => [...findCounts(progress), ...findSquares(progress)] },
  { from: 3, find: (progress) => [...findIdeas(progress), ...findLinked(progress)] },
];

/** Without those that force nothing, which are the same as blocking. */
function findIdeas(progress: Progress): ParksStep[] {
  return findWhatIf(progress, Infinity).filter(({ whatIf }) => whatIf!.forced.length > 0);
}

/** Without those of one group in one other, which are confinements. */
function findCounts(progress: Progress): ParksStep[] {
  return findCounting(progress, Infinity).filter(
    ({ containment }) => !containment || containment.inner.length + containment.outer.length > 2,
  );
}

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

/** The same for positions in which the same cells are left, however they were reached. */
export const keyOf = ({ open }: Progress) => open.map(Number).join('');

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
    const simple = simpleCells(progress);
    const others = findOptions(progress, maxGap, difficulty).filter(
      (option) => keyOf(option.after) !== keyOf(after) && isUseful(progress, simple, option),
    );
    const { options, relief, area } = relieve(progress, difficulty, others);
    progress = after;
    return { ...step, rating: { parts, options, relief, area, total: difficulty - relief - area } };
  });
}

export const countOpen = ({ open }: Progress) =>
  open.reduce((count, isOpen) => count + (isOpen ? 1 : 0), 0);

/** What comes off a step's difficulty for the others there are and for the area to search. */
export function relieve(progress: Progress, difficulty: number, others: readonly Option[]) {
  const gaps = others.map((option) => Math.max(0, option.difficulty - difficulty));
  const weight = gaps.reduce((all, gap) => all + 2 ** (-gap / halfGap), 0);
  const relief = maxRelief * (1 - 2 ** -weight);
  // Goes by the number of cells and not by the share of the board, so that sizes compare.
  const searched = Math.min(1, countOpen(progress) / largeArea) ** areaWeight;
  const area = (maxRelief - relief) * (1 - searched);
  return { options: gaps.filter((gap) => gap <= halfGap).length, relief, area };
}

/** The cells that simple steps settle from here. */
export function simpleCells(progress: Progress): Set<number> {
  return new Set(
    findSimple(progress).flatMap(({ placed, eliminated }) => [...placed, ...eliminated]),
  );
}

/** Whether an option leads anywhere: to a piece, or to a cell not in `simple` before it. */
export function isUseful(before: Progress, simple: Set<number>, { step, after }: Option): boolean {
  if (after.pieces.length > before.pieces.length) return true;
  return [...simpleCells(after)].some(
    (cell) => !simple.has(cell) && !step.eliminated.includes(cell),
  );
}

/** A step on a route, as far as the score is concerned. */
export interface Taken {
  kind: Kind;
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
  const uses = new Map<Kind, number>();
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

export function scoreRoute(route: readonly Rated<ParksStep>[]): Score {
  return addUp(route.map((step) => ({ kind: kindOf(step), difficulty: step.rating.total })));
}

/**
 * Turns points into the difficulty that players see. Most puzzles with one piece per group
 * have between 1 and 3 points, and the hardest with two have 9. This spreads the first over
 * 0 to 5 and has the others go on to 10, without changing the order.
 */
export function toDifficulty(points: number): number {
  return 4.5 * Math.log(Math.max(1, points));
}
