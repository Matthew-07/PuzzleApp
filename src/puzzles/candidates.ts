/**
 * The core of the solvers for number puzzles: which digits each cell can still have, and the
 * deductions that follow from rows, columns and boxes alone. Generators run this up to
 * thousands of times for one board, so it avoids making objects on the way.
 */
import type { Peers } from './numbers';
import type { Rng } from './random';

/** For each cell, the digits it can still have: bit 0 for 1, bit 1 for 2 and so on. */
export type Candidates = Uint16Array;

export interface NumberGrid {
  size: number;
  /** All digits, as bits. */
  all: number;
  rows: readonly (readonly number[])[];
  columns: readonly (readonly number[])[];
  /** Rows, columns and boxes. Each has every digit once. */
  groups: readonly (readonly number[])[];
  /** Cells that share a group. */
  peers: Peers;
}

const upTo = (length: number) => Array.from({ length }, (_, index) => index);

export function createNumberGrid(
  size: number,
  boxes: readonly (readonly number[])[] = [],
): NumberGrid {
  const rows = upTo(size).map((row) => upTo(size).map((column) => row * size + column));
  const columns = upTo(size).map((column) => upTo(size).map((row) => row * size + column));
  const groups = [...rows, ...columns, ...boxes];
  const none = upTo(size * size).map(() => []);
  return { size, all: (1 << size) - 1, rows, columns, groups, peers: addPeers(none, groups) };
}

/** The boxes of a board, each with so many rows and columns. */
export function findBoxes(size: number, rows: number, columns: number): number[][] {
  return upTo(size).map((box) => {
    const top = Math.floor(box / rows) * rows;
    const left = (box % rows) * columns;
    return upTo(size).map(
      (index) => (top + Math.floor(index / columns)) * size + left + (index % columns),
    );
  });
}

/** Peers that are also those in the same group, such as a cage that can't repeat a digit. */
export function addPeers(peers: Peers, groups: readonly (readonly number[])[]): Peers {
  const sets = peers.map((each) => new Set(each));
  for (const group of groups) {
    for (const cell of group) {
      for (const other of group) if (other !== cell) sets[cell]!.add(other);
    }
  }
  return sets.map((each) => [...each].sort((a, b) => a - b));
}

export const bitOf = (digit: number) => 1 << (digit - 1);

const bitCounts = Uint8Array.from({ length: 1 << 9 }, (_, bits) => {
  let count = 0;
  for (let rest = bits; rest; rest &= rest - 1) count++;
  return count;
});
export const countBits = (bits: number): number => bitCounts[bits]!;

/** In ascending order. */
export const digitsOf = (bits: number): number[] =>
  upTo(9).flatMap((index) => (bits & (1 << index) ? [index + 1] : []));

/** All digits in every cell, except where one is given. */
export function startCandidates(
  { size, all }: NumberGrid,
  givens?: readonly (number | null)[],
): Candidates {
  return Uint16Array.from({ length: size * size }, (_, cell) => {
    const given = givens?.[cell] ?? null;
    return given === null ? all : bitOf(given);
  });
}

/**
 * Removes candidates and returns whether it did. Only what no solution has may go. Where it
 * sees that there is no solution, it leaves a cell without any.
 */
export type Deduction = (candidates: Candidates) => boolean;

export interface SolveResult {
  isSolved: boolean;
  /** How often each deduction found something, in the order they were given. */
  used: number[];
}

/**
 * Applies deductions until none finds anything, always starting again with the first. So list
 * them from easy to hard. `known` has to be one of them. If this solves a board, that is its
 * only solution.
 */
export function solveWith(candidates: Candidates, deductions: readonly Deduction[]): SolveResult {
  const used = deductions.map(() => 0);
  for (let index = 0; index < deductions.length; ) {
    if (deductions[index]!(candidates)) {
      used[index]!++;
      index = 0;
    } else index++;
  }
  let isSolved = true;
  for (let cell = 0; cell < candidates.length; cell++) {
    if (bitCounts[candidates[cell]!] !== 1) isSolved = false;
  }
  return { isSolved, used };
}

export interface GroupDeductions {
  /** The digit of a cell goes from the rest of its groups. */
  known: Deduction;
  /** A digit with one place left in a group is there. */
  onlyPlace: Deduction;
  /** If one group only has a digit where it overlaps another, it goes from the rest of that. */
  overlap: Deduction;
  /** If some cells of a group have only as many digits, those go from the rest of it. */
  sharedDigits(count: 2 | 3): Deduction;
  /** If some digits of a group have only as many places, nothing else goes there. */
  sharedPlaces(count: 2 | 3): Deduction;
  /** If some rows have a digit only in as many columns, it goes from the rest of those. */
  fish(count: 2 | 3): Deduction;
}

/** `known` and `onlyPlace` find all there is at once, the others stop after the first find. */
export function groupDeductions(grid: NumberGrid): GroupDeductions {
  const { size, all, groups, rows, columns } = grid;

  function known(candidates: Candidates): boolean {
    let isChanged = false;
    for (let index = 0; index < groups.length; index++) {
      const group = groups[index]!;
      let settled = 0;
      for (let at = 0; at < size; at++) {
        const cell = group[at]!;
        const digits = candidates[cell]!;
        if (bitCounts[digits] !== 1) continue;
        if (settled & digits) {
          // Twice in one group, so there is no solution.
          candidates[cell] = 0;
          isChanged = true;
        }
        settled |= digits;
      }
      for (let at = 0; at < size; at++) {
        const cell = group[at]!;
        const digits = candidates[cell]!;
        if (bitCounts[digits]! < 2 || !(digits & settled)) continue;
        candidates[cell] = digits & ~settled;
        isChanged = true;
      }
    }
    return isChanged;
  }

  function onlyPlace(candidates: Candidates): boolean {
    let isChanged = false;
    for (let index = 0; index < groups.length; index++) {
      const group = groups[index]!;
      let once = 0;
      let twice = 0;
      for (let at = 0; at < size; at++) {
        const digits = candidates[group[at]!]!;
        twice |= once & digits;
        once |= digits;
      }
      const isImpossible = once !== all;
      once &= ~twice;
      for (let at = 0; at < size; at++) {
        const cell = group[at]!;
        const digits = candidates[cell]!;
        const single = digits & once;
        // With a digit that has no place, or two in one cell, there is no solution.
        const next = isImpossible || bitCounts[single]! > 1 ? 0 : single || digits;
        if (next === digits) continue;
        candidates[cell] = next;
        isChanged = true;
      }
    }
    return isChanged;
  }

  const overlaps = groups.flatMap((from) =>
    groups.flatMap((to) => {
      const both = from.filter((cell) => to.includes(cell));
      if (from === to || both.length < 2) return [];
      const outside = (group: readonly number[]) => group.filter((cell) => !both.includes(cell));
      return [{ both, restOfFrom: outside(from), restOfTo: outside(to) }];
    }),
  );

  function overlap(candidates: Candidates): boolean {
    for (let index = 0; index < overlaps.length; index++) {
      const { both, restOfFrom, restOfTo } = overlaps[index]!;
      let confined = 0;
      for (let at = 0; at < both.length; at++) confined |= candidates[both[at]!]!;
      for (let at = 0; at < restOfFrom.length; at++) confined &= ~candidates[restOfFrom[at]!]!;
      if (confined && removeFrom(candidates, restOfTo, confined)) return true;
    }
    return false;
  }

  function sharedDigits(count: 2 | 3): Deduction {
    const cells: number[] = [];
    const sets: number[] = [];
    return (candidates) => {
      for (let index = 0; index < groups.length; index++) {
        const group = groups[index]!;
        cells.length = sets.length = 0;
        for (let at = 0; at < size; at++) {
          const digits = candidates[group[at]!]!;
          if (bitCounts[digits]! < 2 || bitCounts[digits]! > count) continue;
          cells.push(group[at]!);
          sets.push(digits);
        }
        const isFound = someClosed(sets, count, (shared, a, b, c) => {
          let isChanged = false;
          for (let at = 0; at < size; at++) {
            const cell = group[at]!;
            if (cell === cells[a] || cell === cells[b] || cell === cells[c]) continue;
            if (!(candidates[cell]! & shared)) continue;
            candidates[cell]! &= ~shared;
            isChanged = true;
          }
          return isChanged;
        });
        if (isFound) return true;
      }
      return false;
    };
  }

  function sharedPlaces(count: 2 | 3): Deduction {
    const digits: number[] = [];
    const sets: number[] = [];
    return (candidates) => {
      for (let index = 0; index < groups.length; index++) {
        const group = groups[index]!;
        digits.length = sets.length = 0;
        for (let digit = 1; digit <= all; digit <<= 1) {
          const places = placesOf(candidates, group, digit);
          if (bitCounts[places]! < 2 || bitCounts[places]! > count) continue;
          digits.push(digit);
          sets.push(places);
        }
        const isFound = someClosed(sets, count, (shared, a, b, c) => {
          const keep = digits[a]! | digits[b]! | (c < 0 ? 0 : digits[c]!);
          let isChanged = false;
          for (let at = 0; at < size; at++) {
            const cell = group[at]!;
            if (!(shared & (1 << at)) || !(candidates[cell]! & ~keep)) continue;
            candidates[cell]! &= keep;
            isChanged = true;
          }
          return isChanged;
        });
        if (isFound) return true;
      }
      return false;
    };
  }

  function fish(count: 2 | 3): Deduction {
    const lines: number[] = [];
    const sets: number[] = [];
    const findAlong = (
      candidates: Candidates,
      along: NumberGrid['rows'],
      across: NumberGrid['rows'],
      digit: number,
    ) => {
      lines.length = sets.length = 0;
      for (let line = 0; line < size; line++) {
        const places = placesOf(candidates, along[line]!, digit);
        if (bitCounts[places]! < 2 || bitCounts[places]! > count) continue;
        lines.push(line);
        sets.push(places);
      }
      return someClosed(sets, count, (shared, a, b, c) => {
        let isChanged = false;
        for (let at = 0; at < size; at++) {
          if (!(shared & (1 << at))) continue;
          for (let line = 0; line < size; line++) {
            if (line === lines[a] || line === lines[b] || line === lines[c]) continue;
            const cell = across[at]![line]!;
            if (!(candidates[cell]! & digit)) continue;
            candidates[cell]! &= ~digit;
            isChanged = true;
          }
        }
        return isChanged;
      });
    };
    return (candidates) => {
      for (let digit = 1; digit <= all; digit <<= 1) {
        if (findAlong(candidates, rows, columns, digit)) return true;
        if (findAlong(candidates, columns, rows, digit)) return true;
      }
      return false;
    };
  }

  return { known, onlyPlace, overlap, sharedDigits, sharedPlaces, fish };
}

function removeFrom(candidates: Candidates, cells: readonly number[], digits: number): boolean {
  let isChanged = false;
  for (let at = 0; at < cells.length; at++) {
    if (!(candidates[cells[at]!]! & digits)) continue;
    candidates[cells[at]!]! &= ~digits;
    isChanged = true;
  }
  return isChanged;
}

/** Where in a group a digit can still go, as bits. */
function placesOf(candidates: Candidates, group: readonly number[], digit: number): number {
  let places = 0;
  for (let at = 0; at < group.length; at++) if (candidates[group[at]!]! & digit) places |= 1 << at;
  return places;
}

/**
 * Looks for two or three sets that have only as many things between them, until `use` does
 * something with one. It gets those things and which sets they are, the third being -1 for two.
 */
function someClosed(
  sets: readonly number[],
  count: 2 | 3,
  use: (shared: number, a: number, b: number, c: number) => boolean,
): boolean {
  for (let a = 0; a < sets.length; a++) {
    for (let b = a + 1; b < sets.length; b++) {
      const two = sets[a]! | sets[b]!;
      if (bitCounts[two]! > count) continue;
      if (count === 2) {
        if (use(two, a, b, -1)) return true;
        continue;
      }
      for (let c = b + 1; c < sets.length; c++) {
        const three = two | sets[c]!;
        if (bitCounts[three] === 3 && use(three, a, b, c)) return true;
      }
    }
  }
  return false;
}

/** A random full board, on which every group has all digits. */
export function randomDigits(grid: NumberGrid, rng: Rng): number[] {
  const { known, onlyPlace } = groupDeductions(grid);
  const order = rng.shuffle(upTo(grid.size * grid.size));

  function finish(candidates: Candidates): Candidates | null {
    if (solveWith(candidates, [known, onlyPlace]).isSolved) return candidates;
    if (candidates.includes(0)) return null;
    let next = -1;
    for (const cell of order) {
      const count = countBits(candidates[cell]!);
      if (count > 1 && (next < 0 || count < countBits(candidates[next]!))) next = cell;
    }
    for (const digit of rng.shuffle(digitsOf(candidates[next]!))) {
      const attempt = candidates.slice();
      attempt[next] = bitOf(digit);
      const finished = finish(attempt);
      if (finished) return finished;
    }
    return null;
  }

  const digits = finish(startCandidates(grid));
  if (!digits) throw new Error(`There is no full board of ${grid.size}×${grid.size}`);
  return [...digits].map((bits) => digitsOf(bits)[0]!);
}
