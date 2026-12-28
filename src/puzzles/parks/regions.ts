import type { Rng } from '../random';
import { findSolutions } from './exhaustive';
import { edgeNeighbours } from './grid';

export interface RegionRules {
  size: number;
  k: number;
  /**
   * How many regions may be as small as possible: one cell for one piece, or a straight
   * line of three for two. These give their pieces away, so harder puzzles avoid them.
   */
  maxGiveaways: number;
}

/** The fewest connected cells that can hold k pieces: a line with gaps between them. */
function smallestRegion(k: number): number {
  return 2 * k - 1;
}

/**
 * Divides the grid into connected regions holding k pieces each. Every piece first grows
 * its own patch, then neighbouring patches are joined in groups of k. Returns null if
 * the patches can't be grouped.
 */
export function createRegions(
  size: number,
  k: number,
  solution: number[],
  rng: Rng,
): number[] | null {
  const patches = growRegions(size, solution.map((cell) => [cell]), rng);
  if (k === 1) return patches;

  const adjacent = solution.map(() => new Set<number>());
  patches.forEach((patch, cell) => {
    for (const next of edgeNeighbours(size, cell)) {
      if (patches[next] !== patch) adjacent[patch]!.add(patches[next]!);
    }
  });
  const regionOf = groupPatches(adjacent.map((others) => rng.shuffle([...others])), k);
  return regionOf && patches.map((patch) => regionOf[patch]!);
}

/** Beyond this many tries it is quicker to grow new patches. */
const maxGroupingTries = 2000;

/** Splits patches into connected groups of k. Returns the group of each patch. */
function groupPatches(adjacent: number[][], k: number): number[] | null {
  const groupOf: number[] = new Array(adjacent.length).fill(-1);
  const freeAround = (patch: number) => adjacent[patch]!.filter((next) => groupOf[next] === -1);
  let tries = 0;

  function extend(members: number[], group: number): boolean {
    if (++tries > maxGroupingTries) return false;
    if (members.length === k) return startGroup(group + 1);
    for (const next of new Set(members.flatMap(freeAround))) {
      groupOf[next] = group;
      if (extend([...members, next], group)) return true;
      groupOf[next] = -1;
    }
    return false;
  }

  /** Starts from the patch with the fewest free neighbours, so none gets stranded. */
  function startGroup(group: number): boolean {
    let start = -1;
    let fewest = Infinity;
    groupOf.forEach((taken, patch) => {
      if (taken !== -1) return;
      const free = freeAround(patch).length;
      if (free < fewest) {
        fewest = free;
        start = patch;
      }
    });
    if (start === -1) return true;
    groupOf[start] = group;
    if (extend([start], group)) return true;
    groupOf[start] = -1;
    return false;
  }

  return startGroup(0) ? groupOf : null;
}

/**
 * Grows each seed into a connected region until the grid is full. `seeds` holds the
 * starting cells of each region. If those aren't connected, the region may not be either.
 */
export function growRegions(size: number, seeds: number[][], rng: Rng): number[] {
  const regions: number[] = new Array(size * size).fill(-1);
  const borders: number[][] = seeds.map(() => []);

  function claim(region: number, cell: number): void {
    regions[cell] = region;
    borders[region]!.push(...edgeNeighbours(size, cell).filter((next) => regions[next] === -1));
  }
  seeds.forEach((cells, region) => cells.forEach((cell) => claim(region, cell)));

  // Regions with more weight grow more often, so sizes vary within a puzzle.
  const weights = seeds.map(() => 1 + rng.int(8));
  for (;;) {
    const tickets: number[] = [];
    borders.forEach((border, region) => {
      const free = border.filter((cell) => regions[cell] === -1);
      borders[region] = free;
      if (free.length > 0) tickets.push(...new Array<number>(weights[region]!).fill(region));
    });
    if (tickets.length === 0) return regions;
    const region = rng.pick(tickets);
    claim(region, rng.pick(borders[region]!));
  }
}

export function countGiveaways(regions: number[], { size, k }: RegionRules): number {
  return regionSizes(regions, size).filter((count) => count <= smallestRegion(k)).length;
}

/**
 * Moves border cells between regions until `solution` is the only solution. Returns the
 * adjusted regions, or null if it runs out of moves.
 *
 * Each move takes a piece of some other solution, one that isn't in the intended
 * solution, and gives its cell to a neighbouring region. That region then has too many
 * pieces in the other solution, which rules it out. New ones can appear, so repeat.
 */
export function makeUnique(
  original: number[],
  solution: number[],
  rules: RegionRules,
  maxMoves: number,
  rng: Rng,
): number[] | null {
  const { size, k, maxGiveaways } = rules;
  const regions = [...original];
  const intended = new Set(solution);

  for (let moves = 0; ; moves++) {
    const other = findSolutions({ size, k, regions }, 2).find((found) =>
      found.some((cell) => !intended.has(cell)),
    );
    if (!other) return regions;
    if (moves === maxMoves) return null;

    const sizes = regionSizes(regions, size);
    const giveawaysAllowed = countGiveaways(regions, rules) < maxGiveaways;
    const options: { cell: number; to: number }[] = [];
    for (const cell of other) {
      if (intended.has(cell)) continue;
      if (sizes[regions[cell]!] === smallestRegion(k) + 1 && !giveawaysAllowed) continue;
      if (!isConnectedWithout(regions, size, cell)) continue;
      for (const next of edgeNeighbours(size, cell)) {
        if (regions[next] !== regions[cell]) options.push({ cell, to: regions[next]! });
      }
    }
    if (options.length === 0) return null;
    const { cell, to } = rng.pick(options);
    regions[cell] = to;
  }
}

function regionSizes(regions: number[], size: number): number[] {
  const sizes: number[] = new Array(size).fill(0);
  for (const region of regions) sizes[region]!++;
  return sizes;
}

/** Whether a cell's connected region stays in one piece, and not empty, if the cell leaves. */
export function isConnectedWithout(regions: number[], size: number, removed: number): boolean {
  const region = regions[removed];
  const links = edgeNeighbours(size, removed).filter((next) => regions[next] === region).length;
  if (links <= 1) return links === 1;

  const rest = regions.flatMap((id, cell) => (id === region && cell !== removed ? [cell] : []));
  const reached = new Set([rest[0]!]);
  for (const cell of reached) {
    for (const next of edgeNeighbours(size, cell)) {
      if (next !== removed && regions[next] === region) reached.add(next);
    }
  }
  return reached.size === rest.length;
}
