import type { Grid } from './grid';
import type { Wall } from './types';

/** Whether a cell has a bulb. Walls have none. */
export type Known = 'bulb' | 'none' | 'open';

export const isSolved = (known: readonly Known[] | null): boolean =>
  known !== null && !known.includes('open');

/**
 * Finds out as much as possible without guessing. Everything it finds holds in every solution,
 * so finishing also proves that there is only one. Returns null if there is none.
 *
 * With `onlyDirect` it doesn't imagine or compare anything, but only goes by what is there.
 */
export function solve(
  { isWall, sees, beside }: Grid,
  walls: readonly Wall[],
  onlyDirect = false,
): Known[] | null {
  const known = isWall.map((wall): Known => (wall ? 'none' : 'open'));
  /** Walls need no light. */
  const isLit = [...isWall];
  const numbers = isWall.map((): number | null => null);
  for (const { cell, number } of walls) numbers[cell] = number;
  const numbered = walls.flatMap(({ cell, number }) => (number === null ? [] : [cell]));
  const pairs = numbered.flatMap((one) =>
    numbered
      .filter((other) => other !== one && beside[one]!.some((cell) => beside[other]!.includes(cell)))
      .map((other) => ({ one, other })),
  );

  const openBeside = (wall: number) => beside[wall]!.filter((cell) => known[cell] === 'open');
  /** How many bulbs a number still needs. */
  const missing = (wall: number) =>
    numbers[wall]! - beside[wall]!.filter((cell) => known[cell] === 'bulb').length;

  /** Returns whether a bulb can be there. */
  function place(cell: number): boolean {
    if (known[cell] !== 'open') return known[cell] === 'bulb';
    known[cell] = 'bulb';
    isLit[cell] = true;
    for (const seen of sees[cell]!) {
      // No bulb there yet, or this cell would have been lit.
      known[seen] = 'none';
      isLit[seen] = true;
    }
    return true;
  }

  function ruleOut(cells: readonly number[]): void {
    for (const cell of cells) known[cell] = 'none';
  }

  /** The places from which a cell can still be lit, itself included, but no more than two. */
  function findPlaces(cell: number, isGone?: readonly boolean[]): number[] {
    const places: number[] = [];
    const isPlace = (each: number) => known[each] === 'open' && !isGone?.[each];
    if (isPlace(cell)) places.push(cell);
    for (const seen of sees[cell]!) {
      if (places.length === 2) break;
      if (isPlace(seen)) places.push(seen);
    }
    return places;
  }

  /** Goes on until nothing follows any more. Returns false if a rule can't be met. */
  function applyDirect(): boolean {
    for (let hasChanged = true; hasChanged; ) {
      hasChanged = false;
      for (const wall of numbered) {
        const [open, need] = [openBeside(wall), missing(wall)];
        if (need < 0 || need > open.length) return false;
        if (open.length === 0) continue;
        if (need === 0) ruleOut(open);
        else if (need < open.length) continue;
        else if (!open.every(place)) return false;
        hasChanged = true;
      }
      for (let cell = 0; cell < known.length; cell++) {
        if (isLit[cell]) continue;
        const [only, another] = findPlaces(cell);
        if (only === undefined) return false;
        if (another !== undefined) continue;
        place(only);
        hasChanged = true;
      }
    }
    return true;
  }

  /**
   * Whether a bulb would leave a cell dark for good, or a number short. This takes in the cells
   * that it lights and the numbers it completes, but nothing that follows from there.
   */
  function isBlocked(bulb: number): boolean {
    const isGone = isWall.map(() => false);
    const lights = isWall.map(() => false);
    for (const cell of [bulb, ...sees[bulb]!]) isGone[cell] = lights[cell] = true;
    for (const wall of beside[bulb]!) {
      if (numbers[wall] !== null && missing(wall) === 1) {
        for (const cell of beside[wall]!) isGone[cell] = true;
      }
    }
    return (
      numbered.some((wall) => {
        const left = openBeside(wall).filter((cell) => !isGone[cell]).length;
        return left < missing(wall) - (beside[wall]!.includes(bulb) ? 1 : 0);
      }) ||
      known.some((_, cell) => !isLit[cell] && !lights[cell] && findPlaces(cell, isGone).length === 0)
    );
  }

  function ruleOutBlocked(): boolean {
    const blocked = known.findIndex((each, cell) => each === 'open' && isBlocked(cell));
    if (blocked < 0) return false;
    ruleOut([blocked]);
    return true;
  }

  /**
   * Two numbers with cells in common: if one needs at least as many bulbs there as the other can
   * have, the other has no more elsewhere, and all the first one's other cells have bulbs.
   */
  function compareNumbers(): boolean {
    return pairs.some(({ one, other }) => {
      const [cells, others] = [openBeside(one), openBeside(other)];
      const own = cells.filter((cell) => !others.includes(cell));
      const rest = others.filter((cell) => !cells.includes(cell));
      const isShared = own.length < cells.length;
      if (!isShared || own.length + rest.length === 0) return false;
      if (missing(one) - own.length !== missing(other)) return false;
      ruleOut(rest);
      // One of them may light another. Then there is no solution, which the next round finds.
      own.forEach(place);
      return true;
    });
  }

  while (applyDirect()) {
    if (onlyDirect || !known.includes('open')) return known;
    if (!ruleOutBlocked() && !compareNumbers()) return known;
  }
  return null;
}
