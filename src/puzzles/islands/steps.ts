import type { LogicStep } from '../types';
import { countCells, createLayout, type Cells, type IslandCache, type Known, type Layout } from './solve';
import type { IslandsPuzzle, IslandsState } from './types';

/**
 * - `fit`: what all islands that an area has room for have in common.
 * - `differ`: the same, without the sizes of the areas beside it.
 * - `twins`: two areas side by side with two cells each, one touching pair between them. One
 *   island has both cells and keeps the other away, so both far cells are filled.
 * - `block`: filling a cell would leave the area across the border no room.
 * - `room`: an area beside this one needs at least one cell, or a size of its own. What do the
 *   islands that leave it one have in common?
 * - `pair`: two areas share two sizes between them, so no area beside both can have those.
 */
export type Technique = 'fit' | 'differ' | 'twins' | 'block' | 'room' | 'pair';

export interface IslandsStep extends LogicStep<Technique> {
  /**
   * Whose islands have to be looked at. For `room` the one that needs it comes first, and then
   * the one that leaves it. Several areas that only need a `fit` can share a step.
   */
  areas: number[];
  /** Areas whose sizes matter as well. For `pair`, the one that they are taken from. */
  besides: number[];
  /** What the step finds out. */
  filled: number[];
  crossed: number[];
  sizes: { area: number; sizes: readonly number[] }[];
  /** How many islands the areas could still have, as a sign of how much there is to take in. */
  choices: number;
  /** Whether the step before makes this one obvious, so that both share a page. */
  isFollowing?: true;
}

/** Sizes as bits: an island of one cell is bit 1. */
type Sizes = number;

export interface Progress {
  layout: Layout;
  known: Known[];
  /** The sizes each area's island can have, as far as steps have shown. */
  sizes: Sizes[];
  /** The sizes that the board shows, so that nobody has to remember them. */
  shown: readonly (number | null)[];
}

const bitOf = (size: number): Sizes => 1 << size;
const isSingle = (bits: number) => bits !== 0 && (bits & (bits - 1)) === 0;
const onlySize = (sizes: Sizes) => 31 - Math.clz32(sizes);
const sizeLists: (readonly number[])[] = [];
export const listSizes = (sizes: Sizes): readonly number[] =>
  (sizeLists[sizes] ??= Array.from({ length: 13 }, (_, size) => size).filter(
    (size) => sizes & bitOf(size),
  ));

const countSizes = (sizes: Sizes): number => countCells(sizes);

/** How much there is still to find: open cells, and sizes that areas could have. */
export const countLeft = ({ known, sizes }: Progress): number =>
  known.reduce((count, each) => count + (each === null ? 1 : 0), 0) +
  sizes.reduce((count, each) => count + countSizes(each), 0);

export const copyProgress = ({ layout, known, sizes, shown }: Progress): Progress => ({
  layout,
  shown,
  known: [...known],
  sizes: [...sizes],
});

const shapes: IslandCache = new Map();

export function startProgress({ size, areas, numbers }: IslandsPuzzle): Progress {
  const layout = createLayout(size, areas, shapes);
  return {
    layout,
    known: areas.map(() => null),
    shown: numbers,
    sizes: numbers.map((number, area) =>
      number === null ? (bitOf(layout.cellsOf[area]!.length + 1) - 1) & ~1 : bitOf(number),
    ),
  };
}

/** The same from what is on the player's board. `shown` are the sizes that it makes certain. */
export function continueFrom(
  puzzle: IslandsPuzzle,
  { marks, sizes }: IslandsState,
  shown: readonly (number | null)[],
): Progress {
  const progress = { ...startProgress(puzzle), shown };
  marks.forEach((mark, cell) => {
    if (mark === 'filled') fill(progress, cell);
    else if (mark === 'cross') progress.known[cell] = false;
  });
  sizes.forEach((noted, area) => {
    if (noted.length === 0) return;
    progress.sizes[area]! &= noted.reduce((bits, size) => bits | bitOf(size), 0);
  });
  return progress;
}

export const countOpen = ({ layout, known }: Progress, area: number): number =>
  layout.cellsOf[area]!.filter((cell) => known[cell] === null).length;

export const isSolved = ({ known }: Progress) => !known.includes(null);

/** What the islands that an area can still have are like. */
interface Fits {
  count: number;
  /** The cells that are part of all of them, and of at least one. */
  always: Cells;
  ever: Cells;
  sizes: Sizes;
}

/** The same questions come back all the time, as most of a board stays the same. */
const remembered = new WeakMap<Cells[], Map<string, Fits>>();

function findFits(layout: Layout, area: number, inside: Cells, outside: Cells, sizes: Sizes): Fits {
  const islands = layout.islands[area]!;
  let answers = remembered.get(islands);
  if (!answers) remembered.set(islands, (answers = new Map()));
  const key = `${inside} ${outside} ${sizes}`;
  const answer = answers.get(key);
  if (answer) return answer;
  const fits: Fits = { count: 0, always: -1, ever: 0, sizes: 0 };
  for (const island of islands) {
    if ((island & inside) !== inside || island & outside) continue;
    const size = bitOf(countCells(island));
    if (!(sizes & size)) continue;
    fits.count++;
    fits.always &= island;
    fits.ever |= island;
    fits.sizes |= size;
  }
  answers.set(key, fits);
  return fits;
}

/** The cells of an area that are known to be filled, and those known to be empty. */
function marksIn({ layout, known }: Progress, area: number): [inside: Cells, outside: Cells] {
  let [inside, outside] = [0, 0];
  layout.cellsOf[area]!.forEach((cell, place) => {
    if (known[cell] === true) inside |= 1 << place;
    if (known[cell] === false) outside |= 1 << place;
  });
  return [inside, outside];
}

/** All that is known about an area, to tell whether two positions are the same there. */
export const describeArea = (progress: Progress, area: number): string =>
  `${marksIn(progress, area).join('-')}-${progress.sizes[area]!}`;

const fitsNow = (progress: Progress, area: number, sizes = progress.sizes[area]!): Fits =>
  findFits(progress.layout, area, ...marksIn(progress, area), sizes);

/** The sizes that areas beside this one are certain to have. */
function takenBeside({ layout, sizes }: Progress, area: number): Sizes {
  return layout.besides[area]!.reduce(
    (taken, other) => (isSingle(sizes[other]!) ? taken | sizes[other]! : taken),
    0,
  );
}

/** The sizes left to an area once those of its neighbours are out. */
const openSizes = (progress: Progress, area: number): Sizes =>
  isSingle(progress.sizes[area]!)
    ? progress.sizes[area]!
    : progress.sizes[area]! & ~takenBeside(progress, area);

function fill({ layout, known }: Progress, cell: number): void {
  known[cell] = true;
  for (const next of layout.across[cell]!) known[next] = false;
}

/**
 * Works out what needs no thought, as the board's automatic crosses do: cells that a finished
 * island leaves over or can't reach, and the size of an area with nothing left open.
 */
export function settle(progress: Progress): void {
  const { layout, known, sizes } = progress;
  layout.cellsOf.forEach((cells, area) => {
    const [inside] = marksIn(progress, area);
    if (inside) {
      const isFinished = isSingle(sizes[area]!) && countCells(inside) === onlySize(sizes[area]!);
      const { ever } = fitsNow(progress, area, -1);
      cells.forEach((cell, place) => {
        const isOut = isFinished ? !((inside >> place) & 1) : !((ever >> place) & 1);
        if (known[cell] === null && isOut) known[cell] = false;
      });
    }
    const filled = cells.filter((cell) => known[cell] === true).length;
    if (filled > 0 && cells.every((cell) => known[cell] !== null)) sizes[area] = bitOf(filled);
  });
}

export function applyStep(progress: Progress, { filled, crossed, sizes }: IslandsStep): void {
  for (const cell of filled) fill(progress, cell);
  for (const cell of crossed) progress.known[cell] = false;
  for (const { area, sizes: left } of sizes) {
    progress.sizes[area] = left.reduce((bits, size) => bits | bitOf(size), 0);
  }
}

/** The position after a step and everything that follows from it without thought. */
export function advance(progress: Progress, step: IslandsStep): Progress {
  const after = copyProgress(progress);
  applyStep(after, step);
  settle(after);
  return after;
}

/** Whether nothing is left of a step that isn't known already. */
export const isKnown = ({ known, sizes }: Progress, step: IslandsStep): boolean =>
  [...step.filled, ...step.crossed].every((cell) => known[cell] !== null) &&
  step.sizes.every(({ area, sizes: left }) => left.length >= listSizes(sizes[area]!).length);

const noFinds = { besides: [], filled: [], crossed: [], sizes: [] };

/** What all islands of an area have in common that isn't on the board yet. */
function commonCells({ layout, known }: Progress, area: number, { always, ever }: Fits) {
  const filled: number[] = [];
  const crossed: number[] = [];
  layout.cellsOf[area]!.forEach((cell, place) => {
    if (known[cell] !== null) return;
    if ((always >> place) & 1) filled.push(cell);
    else if (!((ever >> place) & 1)) crossed.push(cell);
  });
  return { filled, crossed };
}

/** Looks at one area by itself, and then with the sizes of the areas beside it. */
export function findInArea(progress: Progress, area: number): IslandsStep[] {
  const { sizes, layout } = progress;
  const all = sizes[area]!;

  function look(technique: Technique, left: Sizes, besides: number[]): IslandsStep {
    const fits = fitsNow(progress, area, left);
    const isSizeNew = isSingle(fits.sizes) && !isSingle(all);
    return {
      ...noFinds,
      technique,
      areas: [area],
      besides,
      ...commonCells(progress, area, fits),
      sizes: isSizeNew ? [{ area, sizes: [onlySize(fits.sizes)] }] : [],
      choices: fits.count,
    };
  }
  const findsOf = ({ filled, crossed, sizes: found }: IslandsStep) => [
    ...filled,
    ...crossed,
    ...found.map(() => -1),
  ];

  const alone = look('fit', all, []);
  const steps = findsOf(alone).length > 0 ? [alone] : [];
  const known = new Set(findsOf(alone));
  const taken = listSizes(fitsNow(progress, area).sizes & ~openSizes(progress, area));
  const without = (out: readonly number[]) => out.reduce((left, size) => left & ~bitOf(size), all);
  const lookWithout = (out: readonly number[]) =>
    look(
      'differ',
      without(out),
      out.map((size) => layout.besides[area]!.find((other) => sizes[other] === bitOf(size))!),
    );

  // First what one neighbour's size shows, then two, and so on, if it takes them all together.
  for (let count = 1; count <= taken.length; count++) {
    for (const out of combinations(taken, count)) {
      const step = lookWithout(out);
      const isNew = findsOf(step).some((each) => !known.has(each));
      if (!isNew) continue;
      steps.push(step);
      for (const each of findsOf(step)) known.add(each);
    }
  }
  return steps;
}

/** Every way to take this many items, in order. */
function combinations<Item>(items: readonly Item[], count: number): Item[][] {
  if (count === 0) return [[]];
  return items.flatMap((item, index) =>
    combinations(items.slice(index + 1), count - 1).map((rest) => [item, ...rest]),
  );
}

/** Cells outside this area that it can't do without, as they touch all it has left. */
export function findBlocks(progress: Progress, area: number): IslandsStep[] {
  const { layout, known } = progress;
  const [inside, outside] = marksIn(progress, area);
  const left = openSizes(progress, area);
  const touched = new Map<number, Cells>();
  layout.cellsOf[area]!.forEach((cell, place) => {
    for (const next of layout.across[cell]!) {
      if (known[next] === null) touched.set(next, (touched.get(next) ?? 0) | (1 << place));
    }
  });
  const isStuck = (bits: Cells, sizes: Sizes) =>
    bits & inside || findFits(layout, area, inside, outside | bits, sizes).count === 0;
  const crossed = [...touched].filter(([, bits]) => isStuck(bits, left)).map(([cell]) => cell);
  if (crossed.length === 0) return [];
  const byItself = crossed.filter((cell) => isStuck(touched.get(cell)!, progress.sizes[area]!));
  const choices = fitsNow(progress, area, left).count;
  const step = { ...noFinds, technique: 'block' as const, areas: [area], choices };
  return [
    ...(byItself.length > 0 ? [{ ...step, crossed: byItself }] : []),
    ...(byItself.length < crossed.length
      ? [{ ...step, crossed, besides: neighboursWithSizes(progress, area) }]
      : []),
  ];
}

const neighboursWithSizes = ({ layout, sizes }: Progress, area: number): number[] =>
  layout.besides[area]!.filter(
    (other) => isSingle(sizes[other]!) && sizes[other]! & sizes[area]!,
  );

/** Two areas side by side that share two sizes, which takes both from any area beside them. */
export function findPairs(progress: Progress, area: number): IslandsStep[] {
  const { layout } = progress;
  const sizesOf = (each: number) => fitsNow(progress, each, openSizes(progress, each)).sizes;
  const mine = sizesOf(area);
  if (listSizes(mine).length !== 2) return [];
  return layout.besides[area]!.flatMap((other) => {
    if (other < area || sizesOf(other) !== mine) return [];
    return layout.besides[area]!.flatMap((third): IslandsStep[] => {
      if (!layout.besides[other]!.includes(third)) return [];
      const before = sizesOf(third);
      if (isSingle(progress.sizes[third]!) || !(before & mine)) return [];
      const sizes = [{ area: third, sizes: listSizes(before & ~mine) }];
      return [{ ...noFinds, technique: 'pair', areas: [area, other], besides: [third], sizes, choices: 4 }];
    });
  });
}

/** Two areas with two open cells each, where the sizes 1 and 2 are still to be shared out. */
export function findTwins(progress: Progress, area: number): IslandsStep[] {
  const { layout, known } = progress;
  const openIn = (each: number) => layout.cellsOf[each]!.filter((cell) => known[cell] !== false);
  const isTwin = (each: number) => {
    const { count, sizes } = fitsNow(progress, each, openSizes(progress, each));
    // Two cells side by side can be filled in three ways, or two once one of them is.
    return openIn(each).length === 2 && count >= 2 && sizes === (bitOf(1) | bitOf(2));
  };
  if (!isTwin(area)) return [];
  const mine = openIn(area);
  return layout.besides[area]!.flatMap((other): IslandsStep[] => {
    if (other < area || !isTwin(other)) return [];
    const theirs = openIn(other);
    const near = mine.filter((cell) => layout.across[cell]!.some((next) => theirs.includes(next)));
    const nearThere = theirs.filter((cell) => layout.across[cell]!.some((next) => mine.includes(next)));
    if (near.length !== 1 || nearThere.length !== 1) return [];
    const far = [...mine, ...theirs].filter((cell) => cell !== near[0] && cell !== nearThere[0]);
    const filled = far.filter((cell) => known[cell] === null);
    if (filled.length === 0) return [];
    return [{ ...noFinds, technique: 'twins', areas: [area, other], filled, choices: 2 }];
  });
}

/** What is left for an area if its islands have to leave room for one in an area beside it. */
export function findRoom(progress: Progress, area: number): IslandsStep[] {
  const { layout } = progress;
  const [inside, outside] = marksIn(progress, area);
  const left = openSizes(progress, area);
  const before = findFits(layout, area, inside, outside, left);
  const islands = layout.islands[area]!.filter(
    (island) =>
      (island & inside) === inside && !(island & outside) && left & bitOf(countCells(island)),
  );
  return layout.besides[area]!.flatMap((other): IslandsStep[] => {
    const marked = marksIn(progress, other);
    const theirs = openSizes(progress, other);
    const around = touching(layout, area, other);
    /** The islands that leave the other area one, which may have to be of another size. */
    const look = (mustDiffer: boolean): Fits => {
      const fits: Fits = { count: 0, always: -1, ever: 0, sizes: 0 };
      for (const island of islands) {
        let touched = 0;
        for (const [place, bits] of around) if ((island >> place) & 1) touched |= bits;
        const size = bitOf(countCells(island));
        const sizes = mustDiffer ? theirs & ~size : theirs;
        if (touched & marked[0]) continue;
        if (findFits(layout, other, marked[0], marked[1] | touched, sizes).count === 0) continue;
        fits.count++;
        fits.always &= island;
        fits.ever |= island;
        fits.sizes |= size;
      }
      return fits;
    };
    const both = look(true);
    if (both.count === 0 || both.count === before.count) return [];
    const byCells = look(false);
    const isEnough = byCells.always === both.always && byCells.ever === both.ever;
    const known = commonCells(progress, area, before);
    return [byCells, ...(isEnough && byCells.sizes === both.sizes ? [] : [both])].flatMap(
      (fits, index): IslandsStep[] => {
        const found = commonCells(progress, area, fits);
        const isNew =
          found.filled.length > known.filled.length ||
          found.crossed.length > known.crossed.length ||
          fits.sizes !== before.sizes;
        if (!isNew) return [];
        return [
          {
            ...noFinds,
            technique: 'room',
            areas: [other, area],
            besides: index === 1 ? [area] : [],
            ...found,
            sizes: fits.sizes === before.sizes ? [] : [{ area, sizes: listSizes(fits.sizes) }],
            choices: before.count + fitsNow(progress, other, theirs).count,
          },
        ];
      },
    );
  });
}

type Touching = [place: number, touched: Cells][];

const rememberedBorders = new WeakMap<Layout, Map<number, Touching>>();

/** For each cell of an area at the border with another: its place, and what it touches there. */
function touching(layout: Layout, area: number, other: number): Touching {
  const { cellsOf, across } = layout;
  let borders = rememberedBorders.get(layout);
  if (!borders) rememberedBorders.set(layout, (borders = new Map()));
  const key = area * cellsOf.length + other;
  const border = borders.get(key);
  if (border) return border;
  const there = cellsOf[other]!;
  const found = cellsOf[area]!.flatMap((cell, place): Touching => {
    const bits = across[cell]!.reduce((all, next) => {
      const at = there.indexOf(next);
      return at === -1 ? all : all | (1 << at);
    }, 0);
    return bits ? [[place, bits]] : [];
  });
  borders.set(key, found);
  return found;
}
