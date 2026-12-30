import { findCrossings, mostBridges } from './links';
import type { Layout } from './types';

/** How few and how many bridges a link can still have. */
export interface Range {
  least: number;
  most: number;
}

/** What the solver needs again and again. Islands go by their place in the list here. */
interface Plan {
  numbers: number[];
  /** The links of each island. */
  linksOf: number[][];
  /** The two islands of each link. */
  endsOf: [number, number][];
  crossings: number[][];
}

/**
 * Solves as much as possible with what a person can see at one or two islands at a time:
 *
 * - Counting: what an island's other links can hold decides what is left for each of them.
 * - Crossing: a bridge rules out every link across it.
 * - Connecting: a link can't have a number of bridges that cuts some islands off from the
 *   others, given what follows directly at the two islands it joins.
 *
 * Whatever this finds holds in every solution, so if each link is left with one number, there
 * is only one solution and it takes no guessing. Returns null if the numbers contradict.
 * `connects` can turn off the last rule, to find out whether a puzzle needs it.
 */
export function solveByIslands(layout: Layout, connects = true): Range[] | null {
  const plan = createPlan(layout);
  const ranges: Range[] = layout.links.map(() => ({ least: 0, most: mostBridges }));
  do {
    if (!settleDirectly(plan, ranges)) return null;
  } while (connects && ruleOutCut(plan, ranges));
  return ranges;
}

/** Whether nothing is left open. */
export const isSolved = (ranges: readonly Range[] | null): boolean =>
  ranges !== null && ranges.every(({ least, most }) => least === most);

function createPlan({ size, islands, links }: Layout): Plan {
  const placeOf = new Map(islands.map(({ cell }, place) => [cell, place]));
  const endsOf = links.map(({ from, to }): [number, number] => [placeOf.get(from)!, placeOf.get(to)!]);
  return {
    numbers: islands.map(({ number }) => number),
    linksOf: islands.map((_, place) =>
      endsOf.flatMap((ends, link) => (ends.includes(place) ? [link] : [])),
    ),
    endsOf,
    crossings: findCrossings(size, links),
  };
}

/** Counts and crosses until that gives nothing new. Returns false on a contradiction. */
function settleDirectly(plan: Plan, ranges: Range[]): boolean {
  const waiting = new Set(plan.numbers.keys());
  for (const island of waiting) {
    waiting.delete(island);
    const changed = countAt(plan, ranges, island);
    if (!changed) return false;
    for (const link of changed) {
      for (const end of plan.endsOf[link]!) waiting.add(end);
      if (ranges[link]!.least === 0) continue;
      for (const other of plan.crossings[link]!) {
        if (ranges[other]!.least > 0) return false;
        if (ranges[other]!.most === 0) continue;
        ranges[other] = { least: 0, most: 0 };
        for (const end of plan.endsOf[other]!) waiting.add(end);
      }
    }
  }
  return true;
}

/** Narrows the links of one island. Returns those that changed, or null if nothing fits. */
function countAt({ numbers, linksOf }: Plan, ranges: Range[], island: number): number[] | null {
  const number = numbers[island]!;
  const links = linksOf[island]!;
  const least = links.reduce((sum, link) => sum + ranges[link]!.least, 0);
  const most = links.reduce((sum, link) => sum + ranges[link]!.most, 0);
  if (number < least || number > most) return null;
  return links.filter((link) => {
    const before = ranges[link]!;
    const after = {
      least: Math.max(before.least, number - (most - before.most)),
      most: Math.min(before.most, number - (least - before.least)),
    };
    ranges[link] = after;
    return after.least !== before.least || after.most !== before.most;
  });
}

/** Takes the first number of bridges from a link that would cut islands off, if there is any. */
function ruleOutCut(plan: Plan, ranges: Range[]): boolean {
  return ranges.some(({ least, most }, link) => {
    if (least === most) return false;
    if (cutsOff(plan, ranges, link, least)) ranges[link] = { least: least + 1, most };
    else if (cutsOff(plan, ranges, link, most)) ranges[link] = { least, most: most - 1 };
    else return false;
    return true;
  });
}

function cutsOff(plan: Plan, ranges: readonly Range[], link: number, bridges: number): boolean {
  const imagined = ranges.with(link, { least: bridges, most: bridges });
  return plan.endsOf[link]!.some((end) => !countAt(plan, imagined, end)) || !canConnect(plan, imagined);
}

/** Whether every island can be reached over bridges, and links that have room for them. */
function canConnect({ numbers, linksOf, endsOf }: Plan, ranges: readonly Range[]): boolean {
  const isFull = numbers.map(
    (number, island) =>
      linksOf[island]!.reduce((sum, link) => sum + ranges[link]!.least, 0) === number,
  );
  const reached = new Set([0]);
  for (const island of reached) {
    for (const link of linksOf[island]!) {
      const ends = endsOf[link]!;
      const { least, most } = ranges[link]!;
      const isOpen = most > 0 && !ends.some((end) => isFull[end]);
      if (least > 0 || isOpen) for (const end of ends) reached.add(end);
    }
  }
  return reached.size === numbers.length;
}
