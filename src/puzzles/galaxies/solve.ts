import { edgeNeighbours } from '../cells';
import { cellsAtDot, oppositeCell } from './dots';
import type { Dot } from './types';

/**
 * Finds out which dot every cell belongs to, as far as possible without guessing, or null where
 * it stays open. Everything it finds holds in every solution, so if nothing stays open there is
 * only one. The whole result is null if there is none.
 *
 * It keeps which dots each cell could belong to. A cell and the one opposite it always go
 * together, so both are ruled out or settled at once.
 */
export function solve(size: number, dots: readonly Dot[]): (number | null)[] | null {
  const cells = Array.from({ length: size * size }, (_, cell) => cell);
  const neighbours = cells.map((cell) => edgeNeighbours(size, cell));
  const centres = dots.map((dot) => cellsAtDot(size, dot));
  const opposites = dots.map((dot) => cells.map((cell) => oppositeCell(size, dot, cell)));
  const owners: (number | null)[] = cells.map(() => null);
  for (const [dot, centre] of centres.entries()) for (const cell of centre) owners[cell] = dot;

  const isFree = (cell: number, dot: number) => owners[cell] === null || owners[cell] === dot;
  /** For each dot, whether a cell could belong to it. */
  const possible = opposites.map((opposite, dot) =>
    cells.map((cell) => {
      const other = opposite[cell]!;
      return other !== null && isFree(cell, dot) && isFree(other, dot);
    }),
  );
  /** Whether what a dot could have has changed since its reach was last looked at. */
  const hasChanged = dots.map(() => true);

  function ruleOut(cell: number, dot: number): void {
    possible[dot]![cell] = false;
    possible[dot]![opposites[dot]![cell]!] = false;
    hasChanged[dot] = true;
  }

  /** Returns false if the cell or its opposite can't belong to the dot. */
  function settle(cell: number, dot: number): boolean {
    for (const each of [cell, opposites[dot]![cell]!]) {
      if (owners[each] === dot) continue;
      if (owners[each] !== null || !possible[dot]![each]) return false;
      owners[each] = dot;
      for (const other of dots.keys()) {
        if (other !== dot && possible[other]![each]) ruleOut(each, other);
      }
    }
    return true;
  }

  /** The cells that a dot's galaxy could spread to, without passing through a cell or its opposite. */
  function reach(dot: number, without: number | null = null): Set<number> {
    const opposite = without === null ? null : opposites[dot]![without];
    const reached = new Set(centres[dot]);
    for (const cell of reached) {
      for (const next of neighbours[cell]!) {
        if (possible[dot]![next] && next !== without && next !== opposite) reached.add(next);
      }
    }
    return reached;
  }

  /** Galaxies are in one piece. Returns whether that rules anything out, or null if it can't be. */
  function limitReach(): boolean | null {
    let isNew = false;
    for (const dot of dots.keys()) {
      if (!hasChanged[dot]) continue;
      hasChanged[dot] = false;
      const reached = reach(dot);
      for (const cell of cells) {
        if (!possible[dot]![cell] || reached.has(cell)) continue;
        if (owners[cell] === dot) return null;
        ruleOut(cell, dot);
        isNew = true;
      }
    }
    return isNew;
  }

  /** Every cell belongs to a dot, so one that only a single dot can have is its own. */
  function settleSingles(): boolean | null {
    let isNew = false;
    for (const cell of cells) {
      if (owners[cell] !== null) continue;
      const options = [...dots.keys()].filter((dot) => possible[dot]![cell]);
      if (options.length === 0) return null;
      if (options.length > 1) continue;
      if (!settle(cell, options[0]!)) return null;
      isNew = true;
    }
    return isNew;
  }

  /** Cells that a galaxy has to go through to get to one of its own belong to it too. */
  function connect(): boolean | null {
    for (const dot of dots.keys()) {
      const own = cells.filter((cell) => owners[cell] === dot);
      if (isJoined(own, dot)) continue;
      for (const cell of reach(dot)) {
        if (owners[cell] !== null) continue;
        const reached = reach(dot, cell);
        if (own.every((each) => reached.has(each))) continue;
        return settle(cell, dot) ? true : null;
      }
    }
    return false;
  }

  /** Whether the cells known to belong to a dot are in one piece already. */
  function isJoined(own: readonly number[], dot: number): boolean {
    const reached = new Set(centres[dot]);
    for (const cell of reached) {
      for (const next of neighbours[cell]!) if (owners[next] === dot) reached.add(next);
    }
    return reached.size === own.length;
  }

  // The simplest rule that gives something new comes first.
  for (;;) {
    const result = [limitReach, settleSingles, connect].reduce<boolean | null>(
      (found, rule) => (found === false ? rule() : found),
      false,
    );
    if (result === null) return null;
    if (!result) return owners;
  }
}
