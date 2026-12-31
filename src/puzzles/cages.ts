/**
 * Cages: connected cells whose digits make a number. Dividing a board into random ones, and
 * what follows from them for a solver.
 */
import { bitOf, type Candidates, type Deduction } from './candidates';
import { edgeNeighbours, isConnected } from './cells';
import type { Peers } from './numbers';
import type { Rng } from './random';

export type Operation = '+' | '−' | '×' | '÷';

export interface Cage {
  /** In ascending order, so that the first is where its number goes. At most five. */
  cells: number[];
  /** − and ÷ are only for two cells, the larger digit first. */
  operation: Operation;
  target: number;
}

/** What digits make. For ÷ this may not be a whole number. */
export function calculate(operation: Operation, digits: readonly number[]): number {
  if (operation === '+') return digits.reduce((sum, digit) => sum + digit, 0);
  if (operation === '×') return digits.reduce((product, digit) => product * digit, 1);
  const [high, low] = [Math.max(...digits), Math.min(...digits)];
  return operation === '−' ? high - low : high / low;
}

export interface CageOptions {
  /** How often each number of cells is wanted, starting with one. It ends with the largest. */
  weights: readonly number[];
  /** Whether a cage can have the same digit twice. */
  mayRepeat: boolean;
}

/** Whether a cell can join others, going by its digit. */
const canJoin = (
  solution: readonly number[],
  cells: readonly number[],
  cell: number,
  mayRepeat: boolean,
) => mayRepeat || !cells.some((other) => solution[other] === solution[cell]);

const inOrder = (cells: readonly number[]) => [...cells].sort((a, b) => a - b);

/** Divides a board at random. A cage of one cell is only left where that can't join another. */
export function growCages(
  size: number,
  solution: readonly number[],
  { weights, mayRepeat }: CageOptions,
  rng: Rng,
): number[][] {
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  function pickLength(): number {
    let rest = rng.int(total);
    return 1 + weights.findIndex((weight) => (rest -= weight) < 0);
  }

  const cages: number[][] = [];
  const cageOf = new Map<number, number[]>();
  const add = (cage: number[], cell: number) => {
    cage.push(cell);
    cageOf.set(cell, cage);
  };
  for (const start of rng.shuffle([...solution.keys()])) {
    if (cageOf.has(start)) continue;
    const cage: number[] = [];
    cages.push(cage);
    add(cage, start);
    for (const length = pickLength(); cage.length < length; ) {
      const around = new Set(cage.flatMap((cell) => edgeNeighbours(size, cell)));
      const options = [...around].filter(
        (cell) => !cageOf.has(cell) && canJoin(solution, cage, cell, mayRepeat),
      );
      if (options.length === 0) break;
      add(cage, rng.pick(options));
    }
  }

  for (const cage of cages) {
    if (cage.length !== 1) continue;
    const [cell] = cage as [number];
    const options = edgeNeighbours(size, cell).filter((next) => {
      const other = cageOf.get(next)!;
      return other.length < weights.length && canJoin(solution, other, cell, mayRepeat);
    });
    if (options.length === 0) continue;
    cage.length = 0;
    add(cageOf.get(rng.pick(options))!, cell);
  }
  return cages
    .filter(({ length }) => length > 0)
    .map(inOrder)
    .sort(([a], [b]) => a! - b!);
}

/**
 * Makes a small random change around a cell: it moves to the cage beside it, or trades places
 * with a cell of that. Returns null if what it picked isn't possible. It never leaves a cage
 * with a single cell.
 */
export function changeCages(
  size: number,
  solution: readonly number[],
  cages: readonly (readonly number[])[],
  cell: number,
  { weights, mayRepeat }: CageOptions,
  rng: Rng,
): number[][] | null {
  const beside = rng.pick(edgeNeighbours(size, cell));
  const from = cages.findIndex((cage) => cage.includes(cell));
  const to = cages.findIndex((cage) => cage.includes(beside));
  if (from === to) return null;
  const rest = cages[from]!.filter((each) => each !== cell);
  const target = cages[to]!;
  const withChanged = (first: number[], second: number[]) =>
    cages.map((cage, index) =>
      index === from ? inOrder(first) : index === to ? inOrder(second) : [...cage],
    );

  const canMove =
    rest.length > 1 &&
    target.length < weights.length &&
    canJoin(solution, target, cell, mayRepeat) &&
    isConnected(size, rest);
  if (canMove) return withChanged(rest, [...target, cell]);

  const traded = rng.pick(target);
  const others = target.filter((each) => each !== traded);
  const [first, second] = [
    [...rest, traded],
    [...others, cell],
  ];
  const canTrade =
    canJoin(solution, rest, traded, mayRepeat) &&
    canJoin(solution, others, cell, mayRepeat) &&
    isConnected(size, first) &&
    isConnected(size, second);
  return canTrade ? withChanged(first, second) : null;
}

/** Ways to fill a cage, one after another, with the digit of each cell as a bit. */
type Ways = Uint16Array;

/**
 * Every way there is, by the rule, the number of cells and which of them must differ. The same
 * ones come up on board after board, and there are few enough to keep.
 */
const allWays = new Map<string, Ways>();

function findWays(size: number, { cells, operation, target }: Cage, peers: Peers): Ways {
  /** For each cell, the earlier ones that it has to differ from. */
  const differs = cells.map((cell, index) =>
    [...cells.keys()].filter((other) => other < index && peers[cell]!.includes(cells[other]!)),
  );
  const key = `${size}${operation}${target}/${differs.map((each) => each.join('')).join()}`;
  const before = allWays.get(key);
  if (before) return before;

  const ways: number[] = [];
  const digits: number[] = [];
  /** More digits never make these smaller. */
  const onlyGrows = operation === '+' || operation === '×';
  function extend(): void {
    const index = digits.length;
    if (onlyGrows && calculate(operation, digits) > target) return;
    if (index === cells.length) {
      if (calculate(operation, digits) === target) ways.push(...digits.map(bitOf));
      return;
    }
    for (let digit = 1; digit <= size; digit++) {
      if (differs[index]!.some((other) => digits[other] === digit)) continue;
      digits.push(digit);
      extend();
      digits.pop();
    }
  }
  extend();
  const found = Uint16Array.from(ways);
  allWays.set(key, found);
  return found;
}

/** For cells of a cage as bits: every other choice of cells that has one of them, as bits too. */
const meeting = Uint32Array.from({ length: 1 << 5 }, (_, some) => {
  let result = 0;
  for (let other = 0; other < 1 << 5; other++) if (some & other) result |= 1 << other;
  return result;
});

export interface CageDeductions {
  /** A cell only keeps digits that it has in some way to fill the cage. */
  fit: Deduction;
  /** If a cell outside sees a digit of the cage whichever way that is filled, it can't have it. */
  needed: Deduction;
}

/**
 * What follows from cages. Cells of one can only have the same digit if they aren't peers, so
 * for cages without repeats use `addPeers` first. They don't have to be connected.
 */
export function cageDeductions(
  size: number,
  cages: readonly Cage[],
  peers: Peers,
): CageDeductions {
  const facts = cages.map((cage) => {
    const { cells } = cage;
    const outside = [...new Set(cells.flatMap((cell) => peers[cell]!))].filter(
      (cell) => !cells.includes(cell),
    );
    return {
      cells,
      ways: findWays(size, cage, peers),
      outside,
      /** Which cells of the cage each of those sees, as bits. */
      sees: outside.map((cell) =>
        cells.reduce((bits, each, index) => (peers[each]!.includes(cell) ? bits | (1 << index) : bits), 0),
      ),
      /** The candidates of its cells that the rest is about, after leaving out what doesn't fit. */
      before: new Uint16Array(cells.length),
      /** For each digit, all choices of cells that have it in some way, as bits. */
      places: new Uint32Array(size),
    };
  });
  type Facts = (typeof facts)[number];
  const fitting = new Uint16Array(5);

  /** Goes through the ways that are left, if anything changed. Returns whether a digit went. */
  function update(candidates: Candidates, { cells, ways, before, places }: Facts): boolean {
    const length = cells.length;
    let isSame = true;
    for (let at = 0; at < length; at++) if (candidates[cells[at]!] !== before[at]) isSame = false;
    if (isSame) return false;

    fitting.fill(0);
    places.fill(0);
    for (let way = 0; way < ways.length; way += length) {
      let isPossible = true;
      for (let at = 0; at < length; at++) {
        if (!(ways[way + at]! & candidates[cells[at]!]!)) {
          isPossible = false;
          break;
        }
      }
      if (!isPossible) continue;
      let used = 0;
      for (let at = 0; at < length; at++) {
        const digit = ways[way + at]!;
        fitting[at]! |= digit;
        used |= digit;
      }
      for (let digit = 0; digit < size; digit++) {
        let cellsWith = 0;
        if (used & (1 << digit)) {
          for (let at = 0; at < length; at++) if (ways[way + at] === 1 << digit) cellsWith |= 1 << at;
        }
        places[digit]! |= 1 << cellsWith;
      }
    }
    let isChanged = false;
    for (let at = 0; at < length; at++) {
      if (candidates[cells[at]!] !== fitting[at]) isChanged = true;
      candidates[cells[at]!] = before[at] = fitting[at]!;
    }
    return isChanged;
  }

  return {
    fit(candidates) {
      let isChanged = false;
      for (let index = 0; index < facts.length; index++) {
        if (update(candidates, facts[index]!)) isChanged = true;
      }
      return isChanged;
    },
    needed(candidates) {
      let isChanged = false;
      for (let index = 0; index < facts.length; index++) {
        const cage = facts[index]!;
        if (update(candidates, cage)) isChanged = true;
        const { outside, sees, places } = cage;
        for (let digit = 0; digit < size; digit++) {
          // In some way the cage doesn't have it, or there are no ways at all.
          if (places[digit]! & 1 || places[digit] === 0) continue;
          for (let at = 0; at < outside.length; at++) {
            const cell = outside[at]!;
            if (!(candidates[cell]! & (1 << digit))) continue;
            if (places[digit]! & ~meeting[sees[at]!]!) continue;
            candidates[cell]! &= ~(1 << digit);
            isChanged = true;
          }
        }
      }
      return isChanged;
    },
  };
}
