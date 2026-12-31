import { describe, expect, it } from 'vitest';
import { calculate, growCages, type Cage, type Operation } from '../src/puzzles/cages';
import { calcudoku, type CalcudokuPuzzle } from '../src/puzzles/calcudoku';
import { createSolver } from '../src/puzzles/calcudoku/solve';
import { createNumberGrid, randomDigits } from '../src/puzzles/candidates';
import { createRng } from '../src/puzzles/random';
import { findCalcudoku, type CountedCage } from './count-calcudoku';

const count = Number(process.env['PUZZLES_PER_VARIANT'] ?? 30);

const cage = (operation: CountedCage['operation'], target: number, ...cells: number[]) => ({
  cells,
  operation,
  target,
});

describe('findCalcudoku', () => {
  it('finds every board if the cages say nothing', () => {
    const rows = [0, 1, 2, 3].map((row) => cage('+', 10, ...[0, 1, 2, 3].map((at) => row * 4 + at)));
    expect(findCalcudoku(4, rows)).toHaveLength(576);
    expect(findCalcudoku(4, rows, 2)).toHaveLength(2);
    expect(findCalcudoku(4, rows, 2, 5)).toBeNull();
  });

  it('knows all signs, either way around, and digits that come twice in a cage', () => {
    // 1 2 3
    // 3 1 2
    // 2 3 1
    const cages = [
      cage('÷', 2, 0, 1),
      cage('−', 1, 2, 5),
      cage('×', 3, 3, 4),
      cage('+', 6, 6, 7, 8),
    ];
    const solutions = findCalcudoku(3, cages)!;
    expect(solutions).toContainEqual([1, 2, 3, 3, 1, 2, 2, 3, 1]);
    for (const digits of solutions) {
      expect([digits[0]! / digits[1]!, digits[1]! / digits[0]!]).toContain(2);
      expect(Math.abs(digits[2]! - digits[5]!)).toBe(1);
      expect(digits[3]! * digits[4]!).toBe(3);
    }
  });

  it('allows a digit twice in a cage, but not in line', () => {
    const board = [1, 2, 3, 2, 3, 1, 3, 1, 2];
    // Every other cell has a cage of its own.
    const single = (cells: number[]) => cells.map((cell) => cage('+', board[cell]!, cell));
    const bent = (target: number) => [cage('+', target, 0, 1, 3), ...single([2, 4, 5, 6, 7, 8])];
    expect(findCalcudoku(3, bent(5))).toEqual([board]);
    expect(findCalcudoku(3, bent(4))).toEqual([]);
  });
});

describe('solving', () => {
  it('only finishes boards with one solution, and most of those', () => {
    const isSolvable = createSolver(4);
    const rng = createRng('cages');
    const found = { several: 0, single: 0, solved: 0 };
    for (let index = 0; index < 1000; index++) {
      const solution = randomDigits(createNumberGrid(4), rng);
      const areas = growCages(4, solution, { weights: [0, 4, 4, 2], mayRepeat: true }, rng);
      const cages = areas.map((cells): Cage => {
        const operation = rng.pick<Operation>(cells.length === 2 ? ['+', '−', '×'] : ['+', '×']);
        const target = calculate(operation, cells.map((cell) => solution[cell]!));
        return { cells, operation, target };
      });
      const isSingle = findCalcudoku(4, cages, 2)!.length === 1;
      found[isSingle ? 'single' : 'several']++;
      if (!isSolvable(cages)) continue;
      expect(isSingle).toBe(true);
      found.solved++;
    }
    expect(found.several).toBeGreaterThan(200);
    expect(found.solved).toBeGreaterThan(0.8 * found.single);
  });
});

describe.each(calcudoku.variants)('$id', ({ id, size }) => {
  it('gives puzzles with one solution that need no guesses', () => {
    const isSolvable = createSolver(size);
    let counted = 0;
    for (let index = 0; index < count; index++) {
      const { solution, cages } = calcudoku.generate(id, `test-${index}`);
      expect(isSolvable(cages)).toBe(true);
      // Trying everything can take long on the largest boards. Then the solver has to be right.
      const solutions = findCalcudoku(size, cages, 2, size < 8 ? Infinity : 500_000);
      if (solutions === null) continue;
      expect(solutions).toEqual([solution]);
      counted++;
    }
    expect(counted).toBeGreaterThan(size < 8 ? count - 1 : count / 5);
  });

  it('has cages of two to four cells that cover the board and make their numbers', () => {
    for (let index = 0; index < count; index++) {
      const { solution, cages } = calcudoku.generate(id, `test-${index}`);
      const cells = cages.flatMap((each) => each.cells);
      expect(cells.sort((a, b) => a - b)).toEqual([...solution.keys()]);
      for (const { cells, operation, target } of cages) {
        expect(calculate(operation, cells.map((cell) => solution[cell]!))).toBe(target);
        expect(cells.length).toBeGreaterThanOrEqual(2);
        expect(cells.length).toBeLessThanOrEqual('−÷'.includes(operation) ? 2 : 4);
        expect(target).toBeLessThan(1000);
      }
    }
  });

  it('gives the same puzzle for the same seed only', () => {
    expect(calcudoku.generate(id, 'a')).toEqual(calcudoku.generate(id, 'a'));
    expect(calcudoku.generate(id, 'a')).not.toEqual(calcudoku.generate(id, 'b'));
  });

  it('never changes what a seed gives', () => {
    // If this fails on purpose, increase the generator version.
    const { solution, cages } = calcudoku.generate(id, 'k7f-4xp');
    const labels = cages.map(({ cells, operation, target }) => `${cells.join('-')}:${target}${operation}`);
    expect({ solution: solution.join(''), cages: labels.join(' ') }).toMatchSnapshot();
  });
});

describe('broken rules', () => {
  // 1 2 3
  // 2 3 1
  // 3 1 2
  const puzzle: CalcudokuPuzzle = {
    size: 3,
    solution: [1, 2, 3, 2, 3, 1, 3, 1, 2],
    cages: [cage('+', 5, 0, 1, 3), cage('÷', 3, 2, 5), cage('×', 9, 4, 6, 7), cage('+', 2, 8)],
  };
  const conflictsIn = (values: string) => {
    const read = [...values.replaceAll(' ', '')].map((each) => (each === '.' ? null : Number(each)));
    const found = calcudoku.findConflicts!(puzzle, { values: read, notes: [] });
    return found.flatMap((mistake) => ('cell' in mistake ? [mistake.cell] : [])).sort((a, b) => a - b);
  };

  it('are equal digits in a line, also in a cage', () => {
    expect(conflictsIn('1.1 ... ...')).toEqual([0, 2]);
    expect(conflictsIn('11. ... ...')).toEqual([0, 1]);
    // Out of line a cage can have a digit twice.
    expect(conflictsIn('.2. 2.. ...')).toEqual([]);
  });

  it('are full cages with the wrong result', () => {
    expect(conflictsIn('.. 2 ..1 ...')).toEqual([2, 5]);
    expect(conflictsIn('.. 1 ..3 ...')).toEqual([]);
    expect(conflictsIn('13. 2.. ...')).toEqual([0, 1, 3]);
    expect(conflictsIn('... ... ..3')).toEqual([8]);
  });

  it('are cages over their number, but not others that are unfinished', () => {
    expect(conflictsIn('.3. 3.. ...')).toEqual([0, 1, 3]);
    expect(conflictsIn('1.. 2.. ...')).toEqual([]);
    // Nothing fits any more, but that takes some thinking.
    expect(conflictsIn('... .2. ...')).toEqual([]);
  });

  it('are never found in a part of the solution', () => {
    const rng = createRng('parts');
    for (const { id } of calcudoku.variants) {
      const board = calcudoku.generate(id, 'parts');
      for (let index = 0; index < 200; index++) {
        const share = rng.int(101);
        const values = board.solution.map((digit) => (rng.int(100) < share ? digit : null));
        expect(calcudoku.findConflicts!(board, { values, notes: [] })).toEqual([]);
      }
    }
  });
});
