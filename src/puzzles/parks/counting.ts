import { describeGroup, groupNumber } from './grid';
import {
  blocks,
  commonCells,
  makeStep,
  openCells,
  waysFor,
  type Progress,
  type Way,
} from './progress';
import type { Bound, Containment, Count, ParksStep } from './types';

/**
 * The counting rule. Take some rows that need `total` pieces between them. Each region
 * must have at least `min` pieces there, because the rest of it has no room for more, and
 * can have at most `max`. Then a region can have no more than the total less what the
 * others must have, and no fewer than the total less what the others can have.
 *
 * It works for any two kinds of group. With one piece per group it comes down to "these
 * regions lie inside equally many rows", in either direction.
 */

const row = 0;
const column = 1;
const region = 2;

/** Which kind of group is counted, inside which other kind. Easiest to see first. */
const directions = [
  { counted: region, inside: row },
  { counted: region, inside: column },
  { counted: row, inside: region },
  { counted: column, inside: region },
  { counted: row, inside: column },
  { counted: column, inside: row },
];

type Direction = (typeof directions)[number];

/** A set of groups to count inside. `mask` has a bit for each group of that kind. */
interface Area {
  direction: Direction;
  mask: number;
}

interface NumericBound {
  group: number;
  min: number;
  max: number;
}

interface CountResult {
  area: Area;
  total: number;
  known: NumericBound[];
  concluded: NumericBound[];
}

/** The ways each unfinished group has left, taking account of any counts made so far. */
type WaysByGroup = Map<number, readonly Way[]>;

/** How a group's ways fall across the groups of one kind. */
export interface Spread {
  /** For each distinct way, the indices its pieces fall in. */
  indices: number[][];
  /** For each area mask, the least and most pieces inside it, or `unknown`. */
  bounds: Uint8Array;
}

const unknown = 255;

/** Most ways don't change from one step to the next, so their spreads are kept. */
const spreadsByWays = new WeakMap<readonly Way[], Spread[]>();

function spreadOf(progress: Progress, ways: readonly Way[], kind: number): Spread {
  let byKind = spreadsByWays.get(ways);
  if (!byKind) spreadsByWays.set(ways, (byKind = []));
  const cached = byKind[kind];
  if (cached) return cached;

  const { size, groupsOf } = progress.grid;
  const distinct = new Map<number, number[]>();
  for (const way of ways) {
    const indices = way.map((cell) => groupsOf[cell]![kind]! % size).sort((a, b) => a - b);
    distinct.set(
      indices.reduce((code, index) => code * size + index, 0),
      indices,
    );
  }
  const key = [...distinct.keys()].sort((a, b) => a - b).join();
  // The number of pieces is part of the key because codes don't show leading zeros.
  const fullKey = `${ways[0]?.length ?? 0}:${key}`;
  let spread = progress.spreads.get(fullKey);
  if (!spread) {
    spread = {
      indices: [...distinct.values()],
      bounds: new Uint8Array(1 << size).fill(unknown),
    };
    progress.spreads.set(fullKey, spread);
  }
  return (byKind[kind] = spread);
}

/** The least and most pieces inside an area, packed as `min * 16 + max`. */
function boundsInside({ indices, bounds }: Spread, mask: number): number {
  const cached = bounds[mask]!;
  if (cached !== unknown) return cached;
  let min = 15;
  let max = 0;
  for (const way of indices) {
    let count = 0;
    for (const index of way) count += (mask >> index) & 1;
    if (count < min) min = count;
    if (count > max) max = count;
  }
  return (bounds[mask] = min * 16 + max);
}

/** Applies the rule to an area. Returns null if it says nothing new. */
type Counter = (area: Area) => CountResult | null;

/**
 * Prepares for counting in many areas while each group keeps the same ways. Nearly all
 * areas say nothing new, so those are recognised without building anything.
 */
function counterFor(progress: Progress, ways: WaysByGroup): Counter {
  const { size } = progress.grid;
  const groupsFor = new Map<Direction, { group: number; spread: Spread }[]>();

  function prepare(direction: Direction) {
    const { counted, inside } = direction;
    const groups: { group: number; spread: Spread }[] = [];
    for (let group = counted * size; group < (counted + 1) * size; group++) {
      const own = ways.get(group);
      if (own) groups.push({ group, spread: spreadOf(progress, own, inside) });
    }
    groupsFor.set(direction, groups);
    return groups;
  }

  return (area) => {
    const { direction, mask } = area;
    const groups = groupsFor.get(direction) ?? prepare(direction);
    let total = 0;
    for (let rest = mask; rest; rest &= rest - 1) {
      total += progress.needed[direction.inside * size + 31 - Math.clz32(rest & -rest)]!;
    }
    let least = 0;
    let most = 0;
    let widest = 0;
    for (const { spread } of groups) {
      const packed = boundsInside(spread, mask);
      const min = packed >> 4;
      const max = packed & 15;
      least += min;
      most += max;
      if (max - min > widest) widest = max - min;
    }
    // Out of range means the position has no solution, so nothing useful can be said.
    if (least > total || most < total) return null;
    // The conclusions below only narrow a group's range if it is wider than one of these.
    if (widest <= most - total && widest <= total - least) return null;

    const known = groups.flatMap(({ group, spread }): NumericBound[] => {
      const packed = boundsInside(spread, mask);
      const max = packed & 15;
      return max > 0 ? [{ group, min: packed >> 4, max }] : [];
    });
    const concluded = known.flatMap(({ group, min, max }) => {
      const newMin = Math.max(min, total - (most - max));
      const newMax = Math.min(max, total - (least - min));
      return newMin > min || newMax < max ? [{ group, min: newMin, max: newMax }] : [];
    });
    return { area, total, known, concluded };
  };
}

function waysWithin(
  { grid }: Progress,
  ways: readonly Way[],
  { direction, mask }: Area,
  { min, max }: NumericBound,
): Way[] {
  return ways.filter((way) => {
    let count = 0;
    for (const cell of way) count += (mask >> (grid.groupsOf[cell]![direction.inside]! % grid.size)) & 1;
    return count >= min && count <= max;
  });
}

function startingWays(progress: Progress): WaysByGroup | null {
  const result: WaysByGroup = new Map();
  progress.needed.forEach((count, group) => {
    if (count > 0) result.set(group, waysFor(progress, group));
  });
  return [...result.values()].some((ways) => ways.length === 0) ? null : result;
}

/** Every area worth counting in, smallest first. */
function* areas({ grid, needed }: Progress): Generator<Area & { groupCount: number }> {
  const unfinished = [row, column, region].map((kind) => {
    let mask = 0;
    for (let index = 0; index < grid.size; index++) {
      if (needed[kind * grid.size + index]! > 0) mask |= 1 << index;
    }
    return mask;
  });
  for (const { mask, groupCount } of masksBySize(grid.size)) {
    for (const direction of directions) {
      const available = unfinished[direction.inside]!;
      if ((mask & available) === mask && mask !== available) yield { direction, mask, groupCount };
    }
  }
}

const masksCache = new Map<number, { mask: number; groupCount: number }[]>();

function masksBySize(size: number): { mask: number; groupCount: number }[] {
  let masks = masksCache.get(size);
  if (!masks) {
    masks = [];
    for (let mask = 1; mask < (1 << size) - 1; mask++) {
      let groupCount = 0;
      for (let rest = mask; rest; rest &= rest - 1) groupCount++;
      masks.push({ mask, groupCount });
    }
    masks.sort((a, b) => a.groupCount - b.groupCount || a.mask - b.mask);
    masksCache.set(size, masks);
  }
  return masks;
}

/** The groups that matter to the reasoning. */
function contributorsTo({ known, concluded }: CountResult): NumericBound[] {
  // A group can only have fewer because of the pieces that others must have. For it to
  // need more, every group that can have any there matters.
  const needsMore = concluded.some(
    ({ group, min }) => min > known.find((bound) => bound.group === group)!.min,
  );
  return needsMore ? known : known.filter((bound) => bound.min > 0);
}

function effortOf({ size }: Progress['grid'], result: CountResult): number {
  const { area } = result;
  let areaSize = 0;
  for (let index = 0; index < size; index++) areaSize += (area.mask >> index) & 1;
  return Math.max(contributorsTo(result).length, areaSize);
}

function describeCount({ grid }: Progress, { area, total, known, concluded }: CountResult): Count {
  const { size } = grid;
  const describe = ({ group, min, max }: NumericBound): Bound => ({
    group: describeGroup(size, group),
    min,
    max,
  });
  const within = Array.from({ length: size }, (_, index) => index)
    .filter((index) => (area.mask >> index) & 1)
    .map((index) => describeGroup(size, area.direction.inside * size + index));
  return { within, total, known: known.map(describe), concluded: concluded.map(describe) };
}

/** What follows for a group's own cells once it is limited to some of its ways. */
function effectOnGroup(progress: Progress, group: number, ways: readonly Way[]) {
  const used = new Set(ways.flat());
  return {
    placed: commonCells(ways),
    eliminated: openCells(progress, group).filter((cell) => !used.has(cell)),
  };
}

/** The step for a count, or null if it settles no cell. */
function createCountingStep(
  progress: Progress,
  ways: WaysByGroup,
  result: CountResult,
): ParksStep | null {
  const effects = result.concluded.map((bound) =>
    effectOnGroup(
      progress,
      bound.group,
      waysWithin(progress, ways.get(bound.group)!, result.area, bound),
    ),
  );
  const placed = [...new Set(effects.flatMap((effect) => effect.placed))];
  const eliminated = [...new Set(effects.flatMap((effect) => effect.eliminated))];
  if (placed.length + eliminated.length === 0) return null;
  const contributors = contributorsTo(result).map((bound) => bound.group);
  return makeStep(progress, 'counting', {
    effort: effortOf(progress.grid, result),
    groups: contributors,
    evidence: contributors.flatMap((group) => openCells(progress, group)),
    counts: [describeCount(progress, result)],
    containment: findContainment(progress, result),
    placed,
    eliminated,
  });
}

/**
 * Two ways to see a count at a glance: the counted groups that must be in the area need
 * all its pieces, or the area's open cells are all in groups that need no more than that.
 */
function findContainment(progress: Progress, { area, total, known }: CountResult) {
  const { grid, needed } = progress;
  const numbersIn = Array.from({ length: grid.size }, (_, index) => index)
    .filter((index) => (area.mask >> index) & 1)
    .map((index) => area.direction.inside * grid.size + index);
  const needs = (groups: number[]) => groups.reduce((sum, group) => sum + needed[group]!, 0);

  const whole = known.filter(({ group, min }) => min === needed[group]).map(({ group }) => group);
  const all = known.map(({ group }) => group);
  if (needs(whole) === total) return contain(progress, whole, numbersIn);
  if (needs(all) === total) return contain(progress, numbersIn, all);
  return null;
}

function contain({ grid }: Progress, inner: number[], outer: number[]): Containment {
  const isInside = (cell: number) => grid.groupsOf[cell]!.some((group) => outer.includes(group));
  const describe = (group: number) => describeGroup(grid.size, group);
  return {
    inner: inner.map(describe),
    outer: outer.map(describe),
    isWhole: inner.every((group) => grid.groupCells[group]!.every(isInside)),
  };
}

/** The area that a described count was made in. */
function areaOf({ within, known }: Count): Area {
  const kinds = ['row', 'column', 'region'];
  const counted = kinds.indexOf(known[0]!.group.kind);
  const inside = kinds.indexOf(within[0]!.kind);
  return {
    direction: directions.find((each) => each.counted === counted && each.inside === inside)!,
    mask: within.reduce((mask, { index }) => mask | (1 << index), 0),
  };
}

/** Makes the counts of an earlier counting or linked step again, in another position. */
export function repeatCounts(progress: Progress, step: ParksStep): ParksStep | null {
  const ways = startingWays(progress);
  if (!ways) return null;
  const chain = step.counts.map(areaOf);
  if (step.technique === 'counting') {
    const result = counterFor(progress, ways)(chain[0]!);
    return result && createCountingStep(progress, ways, result);
  }
  const group = groupNumber(progress.grid.size, step.groups[0]!);
  return ways.has(group) ? createLinkedStep(progress, ways, chain, group) : null;
}

/** Every single count that settles a cell. */
export function findCounting(progress: Progress, maxEffort: number): ParksStep[] {
  const ways = startingWays(progress);
  if (!ways) return [];
  const steps: ParksStep[] = [];
  const count = counterFor(progress, ways);
  for (const area of areas(progress)) {
    // Effort is never below the size of the area.
    if (area.groupCount > maxEffort) break;
    const result = count(area);
    if (!result) continue;
    const effort = effortOf(progress.grid, result);
    if (effort > maxEffort) continue;
    const step = createCountingStep(progress, ways, result);
    if (step) steps.push(step);
  }
  return steps;
}

/** How many counts may build on each other's conclusions. */
const maxDepth = 3;

/** A count that was made, and the earlier ones its bounds relied on. */
interface Link {
  area: Area;
  reliesOn: number[];
}

/**
 * Counts that settle nothing alone, such as "exactly one of this region's pieces is in
 * these columns", can do so together, or limit a region enough for blocking to work.
 * This looks for the shallowest chain that settles something for each group, then drops
 * every count it doesn't need.
 */
export function findLinked(progress: Progress): ParksStep[] {
  const start = startingWays(progress);
  if (!start) return [];
  const links: Link[] = [];
  const limitedBy = new Map<number, number[]>();
  let ways = start;

  for (let depth = 1; depth <= maxDepth; depth++) {
    const next: WaysByGroup = new Map(ways);
    const newLinks = new Map<number, number[]>();
    const count = counterFor(progress, ways);
    for (const area of areas(progress)) {
      const result = count(area);
      if (!result) continue;
      let link = -1;
      for (const bound of result.concluded) {
        const before = next.get(bound.group)!;
        const after = waysWithin(progress, before, area, bound);
        if (after.length === 0) return [];
        if (after.length === before.length) continue;
        next.set(bound.group, after);
        if (link === -1) {
          const reliesOn = result.known.flatMap(({ group }) => limitedBy.get(group) ?? []);
          link = links.push({ area, reliesOn: [...new Set(reliesOn)] }) - 1;
        }
        newLinks.set(bound.group, [...(newLinks.get(bound.group) ?? []), link]);
      }
    }
    if (newLinks.size === 0) return [];
    for (const [group, added] of newLinks) {
      limitedBy.set(group, [...(limitedBy.get(group) ?? []), ...added]);
    }
    ways = next;

    const steps: ParksStep[] = [];
    for (const group of newLinks.keys()) {
      if (!hasEffect(progress, group, ways.get(group)!)) continue;
      steps.push(shortestChain(progress, start, links, limitedBy.get(group)!, group));
    }
    if (steps.length > 0) return steps;
  }
  return [];
}

/** Everything that follows from limiting a group to these ways, including by blocking. */
function allEffects(progress: Progress, group: number, ways: readonly Way[]) {
  return {
    placed: commonCells(ways),
    eliminated: progress.open.flatMap((open, cell) =>
      open && blocks(progress, cell, group, ways) ? [cell] : [],
    ),
  };
}

function hasEffect(progress: Progress, group: number, ways: readonly Way[]): boolean {
  if (commonCells(ways).length > 0) return true;
  return progress.open.some((open, cell) => open && blocks(progress, cell, group, ways));
}

function shortestChain(
  progress: Progress,
  start: WaysByGroup,
  links: Link[],
  last: number[],
  group: number,
): ParksStep {
  // Collect what the conclusion relies on. Links only ever rely on earlier ones.
  const relevant = new Set(last);
  for (const link of relevant) for (const earlier of links[link]!.reliesOn) relevant.add(earlier);
  let chain = [...relevant].sort((a, b) => a - b).map((link) => links[link]!.area);

  // Leave out each count in turn, the latest and largest first, if it isn't missed.
  for (let index = chain.length - 1; index >= 0; index--) {
    const shorter = chain.filter((_, other) => other !== index);
    const { ways } = follow(progress, start, shorter);
    if (hasEffect(progress, group, ways.get(group)!)) chain = shorter;
  }

  return createLinkedStep(progress, start, chain, group);
}

function createLinkedStep(
  progress: Progress,
  start: WaysByGroup,
  chain: Area[],
  group: number,
): ParksStep {
  const { ways, results } = follow(progress, start, chain);
  return makeStep(progress, 'linked', {
    effort: results.reduce((sum, result) => sum + effortOf(progress.grid, result), 0),
    groups: [group],
    evidence: openCells(progress, group),
    counts: results.map((result) => describeCount(progress, result)),
    ...allEffects(progress, group, ways.get(group)!),
  });
}

/** Makes these counts in order, each using the conclusions of those before. */
function follow(progress: Progress, start: WaysByGroup, chain: Area[]) {
  const ways: WaysByGroup = new Map(start);
  const results: CountResult[] = [];
  for (const area of chain) {
    const result = counterFor(progress, ways)(area);
    if (!result) continue;
    results.push(result);
    for (const bound of result.concluded) {
      ways.set(bound.group, waysWithin(progress, ways.get(bound.group)!, area, bound));
    }
  }
  return { ways, results };
}
