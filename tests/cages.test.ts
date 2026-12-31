import { describe, expect, it } from 'vitest';
import {
  calculate,
  cageDeductions,
  changeCages,
  growCages,
  type Cage,
  type CageOptions,
  type Operation,
} from '../src/puzzles/cages';
import {
  addPeers,
  bitOf,
  createNumberGrid,
  digitsOf,
  findBoxes,
  randomDigits,
} from '../src/puzzles/candidates';
import { isConnected } from '../src/puzzles/cells';
import { createRng, type Rng } from '../src/puzzles/random';

const count = Number(process.env['PUZZLES_PER_VARIANT'] ?? 30);

const boards = [
  { name: 'like Killer Sudoku', grid: createNumberGrid(9, findBoxes(9, 3, 3)), weights: [0, 30, 40, 20, 10], mayRepeat: false },
  { name: 'like Calcudoku', grid: createNumberGrid(6), weights: [0, 35, 40, 25], mayRepeat: true },
];

function expectCages(size: number, solution: readonly number[], cages: number[][], { weights, mayRepeat }: CageOptions) {
  expect(cages.flat().sort((a, b) => a - b)).toEqual([...solution.keys()]);
  for (const cage of cages) {
    expect(cage).toEqual([...cage].sort((a, b) => a - b));
    expect(isConnected(size, cage)).toBe(true);
    expect(cage.length).toBeLessThanOrEqual(weights.length);
    const digits = new Set(cage.map((cell) => solution[cell]));
    if (!mayRepeat) expect(digits.size).toBe(cage.length);
  }
}

describe('calculate', () => {
  it('knows all four operations', () => {
    const make = (digits: number[]) => (['+', '−', '×', '÷'] as const).map((each) => calculate(each, digits));
    expect(make([2, 6])).toEqual([8, 4, 12, 3]);
    expect(make([6, 2])).toEqual([8, 4, 12, 3]);
    expect(calculate('+', [1, 2, 3, 4])).toBe(10);
    expect(calculate('×', [2, 2, 5])).toBe(20);
    expect(Number.isInteger(calculate('÷', [3, 2]))).toBe(false);
  });
});

describe('dividing a board', () => {
  it.each(boards)('gives cages that fit, $name', ({ grid, weights, mayRepeat }) => {
    const { size } = grid;
    const sizes = new Set<number>();
    let isRepeated = false;
    for (let seed = 0; seed < count; seed++) {
      const rng = createRng(`cages ${seed}`);
      const solution = randomDigits(grid, rng);
      const options = { weights, mayRepeat };
      const cages = growCages(size, solution, options, rng);
      expectCages(size, solution, cages, options);
      for (const cage of cages) {
        sizes.add(cage.length);
        if (new Set(cage.map((cell) => solution[cell])).size < cage.length) isRepeated = true;
      }
      const again = createRng(`cages ${seed}`);
      expect(growCages(size, randomDigits(grid, again), options, again)).toEqual(cages);
    }
    expect([2, 3, 4].every((length) => sizes.has(length))).toBe(true);
    expect(isRepeated).toBe(mayRepeat);
  });

  it.each(boards)('still gives cages that fit after changes, $name', ({ grid, weights, mayRepeat }) => {
    const { size } = grid;
    const rng = createRng('changes');
    const options = { weights, mayRepeat };
    const solution = randomDigits(grid, rng);
    let cages = growCages(size, solution, options, rng);
    const singles = () => cages.filter(({ length }) => length === 1).length;
    let changes = 0;
    for (let attempt = 0; attempt < 500; attempt++) {
      const before = JSON.stringify(cages);
      const [length, alone] = [cages.length, singles()];
      const changed = changeCages(size, solution, cages, rng.int(size * size), options, rng);
      expect(JSON.stringify(cages)).toBe(before);
      if (!changed) continue;
      changes++;
      cages = changed;
      expectCages(size, solution, cages, options);
      expect(JSON.stringify(cages)).not.toBe(before);
      expect(cages.length).toBe(length);
      expect(singles()).toBeLessThanOrEqual(alone);
    }
    expect(changes).toBeGreaterThan(50);
  });
});

/** Every way to fill the cells of a cage from what they can have, by trying everything. */
function tryAll(
  options: readonly (readonly number[])[],
  isRight: (digits: readonly number[]) => boolean,
  chosen: readonly number[] = [],
): number[][] {
  const next = options[chosen.length];
  if (!next) return isRight(chosen) ? [[...chosen]] : [];
  return next.flatMap((digit) => tryAll(options, isRight, [...chosen, digit]));
}

describe('deductions on cages', () => {
  const pickOptions = (size: number, right: number, rng: Rng) =>
    Array.from({ length: size }, (_, index) => index + 1).filter(
      (digit) => digit === right || rng.int(100) < 60,
    );

  it.each(boards)('finds the same as trying everything, $name', ({ grid, weights, mayRepeat }) => {
    const { size } = grid;
    let fits = 0;
    let isNeeded = 0;
    for (let seed = 0; seed < count; seed++) {
      const rng = createRng(`ways ${seed}`);
      const solution = randomDigits(grid, rng);
      const groups = growCages(size, solution, { weights, mayRepeat }, rng);
      const peers = mayRepeat ? grid.peers : addPeers(grid.peers, groups);
      const cages = groups.map((cells): Cage => {
        const digits = cells.map((cell) => solution[cell]!);
        const all: Operation[] = cells.length === 2 ? ['+', '−', '×', '÷'] : ['+', '×'];
        const operation = rng.pick(all.filter((each) => Number.isInteger(calculate(each, digits))));
        return { cells, operation, target: calculate(operation, digits) };
      });
      const options = solution.map((digit) => pickOptions(size, digit, rng));
      const start = () => Uint16Array.from(options, (digits) => digits.reduce((bits, digit) => bits | bitOf(digit), 0));

      const expected = start();
      const all = cages.map(({ cells, operation, target }) => {
        const ways = tryAll(
          cells.map((cell) => options[cell]!),
          (digits) =>
            calculate(operation, digits) === target &&
            !digits.some((digit, a) =>
              digits.some((other, b) => a < b && digit === other && peers[cells[a]!]!.includes(cells[b]!)),
            ),
        );
        cells.forEach((cell, index) => {
          expected[cell] = ways.reduce((bits, way) => bits | bitOf(way[index]!), 0);
        });
        return { cells, ways };
      });
      const { fit, needed } = cageDeductions(size, cages, peers);
      const fitted = start();
      const isChanged = fit(fitted);
      expect([...fitted].map(digitsOf)).toEqual([...expected].map(digitsOf));
      expect(isChanged).toBe(String(fitted) !== String(start()));
      expect(fit(fitted)).toBe(false);
      if (isChanged) fits++;

      // A digit goes where every way to fill some cage has it in sight.
      const before = fitted.slice();
      for (const { cells, ways } of all) {
        for (let cell = 0; cell < size * size; cell++) {
          if (cells.includes(cell)) continue;
          for (let digit = 1; digit <= size; digit++) {
            const isSeen = ways.every((way) =>
              way.some((each, index) => each === digit && peers[cells[index]!]!.includes(cell)),
            );
            if (isSeen) expected[cell]! &= ~bitOf(digit);
          }
        }
      }
      // It goes from cage to cage with what it found, so it may find more than that at once.
      const isFound = needed(fitted);
      expect(isFound).toBe(String(fitted) !== String(before));
      fitted.forEach((bits, cell) => {
        expect(bits & ~expected[cell]!).toBe(0);
        expect(bits & bitOf(solution[cell]!)).not.toBe(0);
      });
      if (isFound) isNeeded++;
    }
    expect(fits).toBeGreaterThan(count / 2);
    expect(isNeeded).toBeGreaterThan(0);
  });

  it('sees that one row needs a digit, although another cell of the cage could have it too', () => {
    // Two cells in the first row and one below the second: 1 × 4 × 1 or 2 × 1 × 2.
    const grid = createNumberGrid(4);
    const cages: Cage[] = [{ cells: [0, 1, 5], operation: '×', target: 4 }];
    const { fit, needed } = cageDeductions(4, cages, grid.peers);
    const candidates = new Uint16Array(16).fill(grid.all);
    fit(candidates);
    expect([0, 1, 5].map((cell) => digitsOf(candidates[cell]!))).toEqual([[1, 2], [1, 4], [1, 2]]);
    needed(candidates);
    const without1 = [...candidates.keys()].filter((cell) => !(candidates[cell]! & bitOf(1)));
    // The rest of the first row and of the second column.
    expect(without1).toEqual([2, 3, 9, 13]);
  });

  it('notices that a cage can’t be filled, and that candidates came back', () => {
    const grid = createNumberGrid(4);
    const { fit } = cageDeductions(4, [{ cells: [0, 1], operation: '+', target: 3 }], grid.peers);
    const candidates = new Uint16Array(16).fill(grid.all);
    candidates[0] = bitOf(4);
    expect(fit(candidates)).toBe(true);
    expect(candidates[0]).toBe(0);
    // The same deductions are used for many boards.
    candidates.fill(grid.all);
    fit(candidates);
    expect([...candidates.slice(0, 2)].map(digitsOf)).toEqual([[1, 2], [1, 2]]);
  });
});
