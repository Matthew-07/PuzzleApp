import { describe, expect, it } from 'vitest';
import {
  addPeers,
  bitOf,
  countBits,
  createNumberGrid,
  digitsOf,
  findBoxes,
  groupDeductions,
  randomDigits,
  solveWith,
  startCandidates,
  type Candidates,
  type Deduction,
  type NumberGrid,
} from '../src/puzzles/candidates';
import { createRng } from '../src/puzzles/random';
import { findBoards, groupsOf } from './number-checks';

const count = Number(process.env['PUZZLES_PER_VARIANT'] ?? 30);

/** The size, and the rows and columns of a box if there are any. */
type Shape = readonly [size: number, box: readonly [number, number] | []];

const shapes: readonly Shape[] = [
  [4, []],
  [4, [2, 2]],
  [5, []],
  [6, [2, 3]],
  [7, []],
  [8, [2, 4]],
  [9, [3, 3]],
];

const gridOf = ([size, box]: Shape): NumberGrid =>
  createNumberGrid(size, box.length === 2 ? findBoxes(size, box[0], box[1]) : []);

const bitsOf = (...digits: number[]) => digits.reduce((bits, digit) => bits | bitOf(digit), 0);
const inOrder = (groups: readonly (readonly number[])[]) =>
  groups.map((group) => [...group].sort((a, b) => a - b).join()).sort();

/** Every deduction there is, by name. */
const allDeductions = (grid: NumberGrid): Record<string, Deduction> => {
  const { known, onlyPlace, overlap, sharedDigits, sharedPlaces, fish } = groupDeductions(grid);
  return {
    known,
    onlyPlace,
    overlap,
    pairs: sharedDigits(2),
    'hidden pairs': sharedPlaces(2),
    'X-wing': fish(2),
    triples: sharedDigits(3),
    'hidden triples': sharedPlaces(3),
    swordfish: fish(3),
  };
};

describe('grids', () => {
  it.each(shapes)('has the right groups for %i with boxes of %j', (...shape) => {
    const grid = gridOf(shape);
    expect(inOrder(grid.groups)).toEqual(inOrder(groupsOf(...shape)));
    grid.peers.forEach((peers, cell) => {
      const seen = grid.groups.filter((group) => group.includes(cell)).flat();
      expect(new Set([...peers, cell])).toEqual(new Set(seen));
      expect(peers).not.toContain(cell);
    });
  });

  it('adds the cells of a cage to the peers', () => {
    const peers = addPeers(createNumberGrid(4).peers, [[0, 1, 5]]);
    expect(peers[0]).toEqual([1, 2, 3, 4, 5, 8, 12]);
    expect(peers[5]).toEqual([0, 1, 4, 6, 7, 9, 13]);
    expect(peers[15]).toEqual([3, 7, 11, 12, 13, 14]);
  });

  it('turns digits into bits and back', () => {
    expect(digitsOf(bitsOf(1, 4, 9))).toEqual([1, 4, 9]);
    expect(countBits(bitsOf(1, 4, 9))).toBe(3);
    const candidates = startCandidates(createNumberGrid(4), [2, ...new Array(15).fill(null)]);
    expect([...candidates.slice(0, 2)]).toEqual([bitOf(2), bitsOf(1, 2, 3, 4)]);
  });
});

describe('deductions on groups', () => {
  const grid = gridOf([9, [3, 3]]);
  const { known, onlyPlace, overlap, sharedDigits, sharedPlaces, fish } = groupDeductions(grid);
  /** Applies one deduction once, and returns the cells that changed with the digits that are left. */
  function apply(deduction: Deduction, set: (candidates: Candidates) => void) {
    const candidates = startCandidates(grid);
    set(candidates);
    const before = candidates.slice();
    const isChanged = deduction(candidates);
    const changes = [...candidates].flatMap((bits, cell) =>
      bits === before[cell] ? [] : [[cell, digitsOf(bits)] as const],
    );
    expect(isChanged).toBe(changes.length > 0);
    return new Map(changes);
  }
  const removeDigit = (candidates: Candidates, cells: readonly number[], digit: number) => {
    for (const cell of cells) candidates[cell]! &= ~bitOf(digit);
  };

  it('takes a known digit from the 20 cells in sight', () => {
    const changes = apply(known, (candidates) => (candidates[40] = bitOf(5)));
    expect([...changes.keys()].sort((a, b) => a - b)).toEqual(grid.peers[40]);
    expect(changes.get(4)).toEqual([1, 2, 3, 4, 6, 7, 8, 9]);
  });

  it('finds the only place for a digit', () => {
    const changes = apply(onlyPlace, (candidates) => removeDigit(candidates, grid.rows[2]!.slice(1), 7));
    expect(changes).toEqual(new Map([[18, [7]]]));
  });

  it('uses the overlap of a box and a row, both ways', () => {
    // In the first box, 4 is only possible in its top row.
    const box = apply(overlap, (c) => removeDigit(c, [9, 10, 11, 18, 19, 20], 4));
    expect([...box.keys()]).toEqual([3, 4, 5, 6, 7, 8]);
    // In the first row, 4 is only possible in the first box.
    const row = apply(overlap, (c) => removeDigit(c, [3, 4, 5, 6, 7, 8], 4));
    expect([...row.keys()]).toEqual([9, 10, 11, 18, 19, 20]);
  });

  it('uses pairs and triples, by their digits and by their places', () => {
    const others = (...cells: number[]) => grid.rows[0]!.filter((cell) => !cells.includes(cell));
    const pair = apply(sharedDigits(2), (c) => (c[0] = c[8] = bitsOf(1, 2)));
    expect([...pair.keys()]).toEqual(others(0, 8));
    expect(pair.get(1)).toEqual([3, 4, 5, 6, 7, 8, 9]);

    const triple = apply(sharedDigits(3), (c) => {
      [c[0], c[4], c[8]] = [bitsOf(1, 2), bitsOf(2, 3), bitsOf(1, 3)];
    });
    expect([...triple.keys()]).toEqual(others(0, 4, 8));
    expect(triple.get(1)).toEqual([4, 5, 6, 7, 8, 9]);

    const hidden = apply(sharedPlaces(2), (c) => {
      for (const digit of [1, 2]) removeDigit(c, others(0, 8), digit);
    });
    expect(hidden).toEqual(new Map([[0, [1, 2]], [8, [1, 2]]]));

    const hiddenTriple = apply(sharedPlaces(3), (c) => {
      for (const digit of [1, 2, 3]) removeDigit(c, others(0, 4, 8), digit);
    });
    expect(hiddenTriple).toEqual(new Map([[0, [1, 2, 3]], [4, [1, 2, 3]], [8, [1, 2, 3]]]));
  });

  it('uses two or three rows that have a digit in the same columns', () => {
    const except = (row: number, ...columns: number[]) =>
      grid.rows[row]!.filter((_, column) => !columns.includes(column));
    const wing = apply(fish(2), (c) => {
      for (const row of [1, 7]) removeDigit(c, except(row, 0, 5), 6);
    });
    expect(wing.size).toBe(14);
    expect([...wing.keys()].every((cell) => cell % 9 === 0 || cell % 9 === 5)).toBe(true);
    expect(wing.has(9) || wing.has(63)).toBe(false);

    const swordfish = apply(fish(3), (c) => {
      removeDigit(c, except(0, 0, 4), 6);
      removeDigit(c, except(3, 4, 8), 6);
      removeDigit(c, except(6, 0, 8), 6);
    });
    expect(swordfish.size).toBe(18);
    expect(swordfish.get(9)).toEqual([1, 2, 3, 4, 5, 7, 8, 9]);
  });

  it('leaves a cell without digits if there is no solution', () => {
    const twice = apply(known, (c) => (c[0] = c[8] = bitOf(5)));
    expect(twice.get(8)).toEqual([]);
    const nowhere = apply(onlyPlace, (c) => removeDigit(c, grid.rows[0]!, 5));
    expect(nowhere.get(0)).toEqual([]);
    const crowded = apply(onlyPlace, (c) => {
      for (const digit of [1, 2]) removeDigit(c, grid.rows[0]!.slice(1), digit);
    });
    expect(crowded.get(0)).toEqual([]);

    const givens = [5, ...new Array(7).fill(null), 5, ...new Array(72).fill(null)];
    expect(solveWith(startCandidates(grid, givens), [known, onlyPlace]).isSolved).toBe(false);
  });
});

describe('solving', () => {
  it.each(shapes)('never loses a solution, for %i with boxes of %j', (...shape) => {
    const [size, box] = shape;
    const grid = gridOf(shape);
    const deductions = allDeductions(grid);
    const rng = createRng(`candidates ${size} ${box}`);
    const used = new Map<string, number>();
    let several = 0;
    for (let board = 0; board < count * 4; board++) {
      // The digits of up to three full boards, which are all solutions then, and some others.
      const boards = Array.from({ length: 1 + rng.int(3) }, () => randomDigits(grid, rng));
      const extras = rng.int(4);
      const candidates = Uint16Array.from(boards[0]!, (_, cell) =>
        bitsOf(
          ...boards.map((digits) => digits[cell]!),
          ...Array.from({ length: rng.int(100) < 60 ? extras : 0 }, () => 1 + rng.int(size)),
        ),
      );
      const solutions = findBoards(
        { size, groups: groupsOf(size, box), options: [...candidates].map(digitsOf) },
        200,
        20_000,
      ) ?? [];
      if (solutions.length > 1) several++;
      // Each by itself, and then all of them together.
      for (const [name, deduction] of Object.entries(deductions)) {
        const after = candidates.slice();
        if (deduction(after)) used.set(name, (used.get(name) ?? 0) + 1);
        const lost = solutions.filter((digits) => digits.some((d, cell) => !(after[cell]! & bitOf(d))));
        expect(lost, name).toEqual([]);
      }
      const after = candidates.slice();
      const { isSolved } = solveWith(after, Object.values(deductions));
      for (const digits of solutions) {
        expect(digits.every((digit, cell) => after[cell]! & bitOf(digit))).toBe(true);
      }
      if (isSolved && solutions.length > 0) expect(solutions.length).toBe(1);
    }
    // Or the test above says little.
    expect(several).toBeGreaterThan(count / 2);
    // Triples need more room than there is on small boards.
    for (const name of ['known', 'onlyPlace', 'pairs']) expect(used.get(name), name).toBeGreaterThan(0);
    if (size === 9) expect([...used.keys()].sort()).toEqual(Object.keys(deductions).sort());
  });

  it('says how often each deduction was used', () => {
    const grid = gridOf([4, []]);
    const { known, onlyPlace } = groupDeductions(grid);
    const givens = [1, 2, 3, null, 2, 1, 4, 3, 3, 4, 1, 2, 4, 3, 2, 1];
    expect(solveWith(startCandidates(grid, givens), [known, onlyPlace])).toEqual({
      isSolved: true,
      used: [1, 0],
    });
  });
});

describe('random full boards', () => {
  it.each(shapes)('has every digit once in each group, for %i with boxes of %j', (...shape) => {
    const grid = gridOf(shape);
    const boards = Array.from({ length: count }, (_, seed) =>
      randomDigits(grid, createRng(`full ${seed}`)),
    );
    for (const digits of boards) {
      for (const group of groupsOf(...shape)) {
        const found = new Set(group.map((cell) => digits[cell]));
        expect(found).toEqual(new Set(digitsOf(grid.all)));
      }
    }
    expect(randomDigits(grid, createRng('full 0'))).toEqual(boards[0]);
    expect(new Set(boards.map(String)).size).toBeGreaterThan(count / 2);
  });
});
