import { edgeNeighbours } from '../../../cells';
import { createRng, type Rng } from '../../../random';
import { boxOf, createGround, overlaps } from './ground';
import { farInland, kinds, type Kind, type KindName } from './kinds';

/** One thing on an island: where its foot is, in cells, and a number that decides its details. */
export interface Item {
  kind: KindName;
  x: number;
  y: number;
  seed: number;
}

/** A thing that may appear, as soon as all of its cells are on one island. */
interface Idea extends Item {
  cells: readonly number[];
}

/** What stands on the islands of a board, for the cells that are filled in. */
export type Scene = (isLand: (cell: number) => boolean) => Item[];

type Group = Kind['group'];

/** Free space around anything but greenery. */
const gap = 0.12;
/** How far apart things of the same group are, in cells. This decides how many there are. */
const spacing: Record<Group, number> = { sight: 3.2, home: 2.2, nature: 2.1, greenery: 0.5 };
/** Things of the same kind are further apart. */
const repeat: Record<Group, number> = { sight: 9, home: 3, nature: 3, greenery: 0 };
/** How many places to look at for each idea. The first that fits is taken. */
const tries = 20;

const names = Object.keys(kinds) as KindName[];
const byGroup = (group: Group) => names.filter((name) => kinds[name].group === group);
const large = byGroup('sight').filter((name) => kinds[name].inland === farInland);
const small = byGroup('sight').filter((name) => !large.includes(name));
const estates = byGroup('home').filter((name) => kinds[name].from >= 5 || name === 'farm');
const huts = byGroup('home').filter((name) => !estates.includes(name));

/** Greenery that would look bare on its own, on an island of one cell. */
const plain: readonly KindName[] = ['tree', 'bush'];
const clumps = byGroup('greenery').filter((name) => !plain.includes(name));

/**
 * Decides what could stand on the areas of a board, before anything is filled in. An island then
 * shows the ideas that it has room for. So the same island always looks the same, and what it
 * shows hardly changes while it grows. This doesn't know the solution, so it can't give it away.
 */
export function createScene(size: number, areas: readonly number[]): Scene {
  const rng = createRng(`scenery/${size}/${areas.join()}`);
  // Areas take turns with most kinds, so that a board has many different ones.
  const nextLarge = takeTurns(large, rng);
  const nextSmall = takeTurns(small, rng);
  const nextNature = takeTurns(byGroup('nature'), rng);
  const nextClump = takeTurns(clumps, rng);
  const several = (next: () => KindName) => Array.from({ length: 6 }, next);
  const plan = new Map(
    [...new Set(areas)].map((area) => {
      const cells = [...areas.keys()].filter((cell) => areas[cell] === area);
      return [area, createIdeas(size, cells, nextLarge(), nextSmall(), several(nextNature), several(nextClump), rng)];
    }),
  );
  return (isLand) =>
    findIslands(size, areas, isLand).flatMap((cells) => {
      const [first] = cells;
      return choose(plan.get(areas[first!]!)!, cells);
    });
}

/** Goes through the ideas for an area, and keeps those that fit an island and each other. */
function choose(ideas: readonly Idea[], island: ReadonlySet<number>): Item[] {
  return spread(
    ideas.filter(
      ({ kind, cells }) =>
        island.size >= kinds[kind].from && cells.every((cell) => island.has(cell)),
    ),
  );
}

/** Leaves out what is too close to something before it. */
function spread(ideas: readonly Idea[]): Idea[] {
  const kept: Idea[] = [];
  for (const idea of ideas) {
    if (!kept.some((other) => isTooClose(idea, other))) kept.push(idea);
  }
  return kept;
}

function isTooClose(a: Item, b: Item): boolean {
  const { group } = kinds[a.kind];
  const isGreenery = group === 'greenery';
  if (overlaps(boxOf(a), boxOf(b), isGreenery ? 0.02 : gap)) return true;
  if (kinds[b.kind].group !== group) return false;
  const least = a.kind === b.kind ? Math.max(repeat[group], spacing[group]) : spacing[group];
  return Math.hypot(a.x - b.x, a.y - b.y) < least;
}

function createIdeas(
  size: number,
  area: readonly number[],
  largeSight: KindName,
  smallSight: KindName,
  nature: readonly KindName[],
  greenery: readonly KindName[],
  rng: Rng,
): Idea[] {
  const isIn = new Set(area);
  const plotsOf = (offsets: readonly number[], width: number) =>
    area
      .filter((cell) => (cell % size) + width <= size)
      .map((cell) => offsets.map((offset) => cell + offset))
      .filter((plot) => plot.every((cell) => isIn.has(cell)));
  const single = plotsOf([0], 1);
  const pairs = [...plotsOf([0, 1], 2), ...plotsOf([0, size], 1)];
  const blocks = plotsOf([0, 1, size, size + 1], 2);

  /** One idea for each plot, in a random order. */
  const fill = (plots: readonly number[][], options: readonly KindName[]) =>
    rng.shuffle(plots.flatMap((plot) => findPlace(plot, options) ?? []));

  /** Somewhere on the plot by chance, or null if nothing fits. */
  function findPlace(plot: readonly number[], options: readonly KindName[]): Idea | null {
    const ground = createGround(size, area[0]!, new Set(plot));
    const tickets = options.flatMap((name) => new Array<KindName>(kinds[name].weight).fill(name));
    const [first, last] = [plot[0]!, plot.at(-1)!];
    const between = (from: number, to: number) => from + ((to - from) * rng.int(1000)) / 1000;
    for (let attempt = 0; attempt < tries; attempt++) {
      const kind = rng.pick(tickets);
      const { box, depth, inland } = kinds[kind];
      const x = between((first % size) + inland - box.left, (last % size) + 1 - inland - box.right);
      const top = Math.floor(first / size) + inland + depth;
      const bottom = Math.floor(last / size) + 1 - inland;
      const y = between(top, bottom) - box.bottom;
      const idea = { kind, x, y, seed: rng.int(1_000_000), cells: plot };
      if (top <= bottom && ground.holds(idea)) return idea;
    }
    return null;
  }

  // Nothing within a spread gets in the way of the rest of it. So as an island grows, things
  // mostly only make room for more important ones.
  return [
    ...fill(blocks, [largeSight]),
    ...fill([...single, ...pairs], [smallSight]),
    ...spread(fill([...single, ...pairs, ...blocks], estates)),
    ...spread(fill([...single, ...single, ...pairs], [...huts, ...nature])),
    ...spread([
      ...fill(single, greenery),
      ...fill([...single, ...single, ...pairs], [...greenery, ...plain]),
    ]),
    // So that no island stays empty.
    ...fill(single, clumps),
  ];
}

/** Gives the options one by one in a random order, and then starts again. */
function takeTurns<T>(options: readonly T[], rng: Rng): () => T {
  const order = rng.shuffle([...options]);
  let turn = 0;
  return () => order[turn++ % order.length]!;
}

/** Filled cells of one area that are joined by their edges. */
function findIslands(
  size: number,
  areas: readonly number[],
  isLand: (cell: number) => boolean,
): Set<number>[] {
  const islands: Set<number>[] = [];
  const seen = new Set<number>();
  for (const start of areas.keys()) {
    if (!isLand(start) || seen.has(start)) continue;
    const cells = new Set([start]);
    for (const cell of cells) {
      seen.add(cell);
      for (const next of edgeNeighbours(size, cell)) {
        if (isLand(next) && areas[next] === areas[cell]) cells.add(next);
      }
    }
    islands.push(cells);
  }
  return islands;
}
