import type { Rng } from '../random';
import { findSolutions } from './exhaustive';
import { edgeNeighbours } from './grid';

export interface RegionRules {
  size: number;
  k: number;
  /**
   * How many regions may have no cells beyond their k pieces. Such a region gives its
   * pieces away, so harder puzzles avoid them.
   */
  maxGiveaways: number;
}

/**
 * Grows each seed into a connected region until the grid is full. `seeds` holds the
 * starting cells of each region, which must already be connected.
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
  return regionSizes(regions, size).filter((count) => count === k).length;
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
      if (sizes[regions[cell]!] === k + 1 && !giveawaysAllowed) continue;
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
