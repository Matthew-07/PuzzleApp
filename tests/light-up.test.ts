import { describe, expect, it } from 'vitest';
import type { FillMark } from '../src/puzzles/filling';
import { lightUp, type LightUpPuzzle, type Wall } from '../src/puzzles/light-up';
import { gridOf } from '../src/puzzles/light-up/grid';
import { describeState, findFinished, findLit, ruledOutCells } from '../src/puzzles/light-up/play';
import { isSolved, solve } from '../src/puzzles/light-up/solve';
import { createRng } from '../src/puzzles/random';

const count = Number(process.env['PUZZLES_PER_VARIANT'] ?? 30);

interface Board {
  size: number;
  walls: Wall[];
}

/** From text, where # is a wall without a number, * a bulb of the solution and . an open cell. */
function read(...rows: string[]): LightUpPuzzle {
  const cells = [...rows.join('')];
  return {
    size: rows.length,
    walls: cells.flatMap((each, cell): Wall[] =>
      /[#\d]/.test(each) ? [{ cell, number: each === '#' ? null : Number(each) }] : [],
    ),
    solution: cells.flatMap((each, cell) => (each === '*' ? [cell] : [])),
  };
}

/**
 * Every solution, up to a limit. It takes a dark cell or a number that isn't met with the fewest
 * places for a bulb, and tries them all. It shares no code with the solver.
 */
function findSolutions({ size, walls }: Board, limit = Infinity): number[][] {
  const wallCells = new Set(walls.map(({ cell }) => cell));
  const isOpen = (row: number, column: number) =>
    row >= 0 && column >= 0 && row < size && column < size && !wallCells.has(row * size + column);
  const steps = [[0, 1], [1, 0], [0, -1], [-1, 0]] as const;
  const lines = Array.from({ length: size * size }, (_, cell) => {
    if (wallCells.has(cell)) return [];
    const line = [cell];
    for (const [down, right] of steps) {
      let [row, column] = [Math.floor(cell / size) + down, (cell % size) + right];
      for (; isOpen(row, column); row += down, column += right) line.push(row * size + column);
    }
    return line;
  });
  const clues = walls.flatMap(({ cell, number }) => {
    if (number === null) return [];
    const around = steps.map(([down, right]) => [Math.floor(cell / size) + down, (cell % size) + right] as const);
    return [{ number, cells: around.flatMap(([row, column]) => (isOpen(row, column) ? [row * size + column] : [])) }];
  });
  const bulbs = new Set<number>();
  const without = new Set<number>();
  const light = new Array<number>(size * size).fill(0);
  const found: number[][] = [];

  function search(): void {
    if (found.length >= limit) return;
    const isFree = (cell: number) => light[cell] === 0 && !without.has(cell);
    let best: number[] | null = null;
    for (const { number, cells } of clues) {
      const missing = number - cells.filter((cell) => bulbs.has(cell)).length;
      const free = cells.filter(isFree);
      if (missing < 0 || missing > free.length) return;
      // One of these has a bulb, or too few would be left.
      const options = free.slice(0, free.length - missing + 1);
      if (missing > 0 && (!best || options.length < best.length)) best = options;
    }
    for (const [cell, line] of lines.entries()) {
      if (wallCells.has(cell) || light[cell]! > 0) continue;
      const options = line.filter(isFree);
      if (!best || options.length < best.length) best = options;
    }
    if (!best) {
      found.push([...bulbs].sort((a, b) => a - b));
      return;
    }
    for (const cell of best) {
      bulbs.add(cell);
      for (const each of lines[cell]!) light[each]!++;
      search();
      bulbs.delete(cell);
      for (const each of lines[cell]!) light[each]!--;
      without.add(cell);
    }
    for (const cell of best) without.delete(cell);
  }
  search();
  return found;
}

const solveBoard = (board: Board, onlyDirect = false) => solve(gridOf(board), board.walls, onlyDirect);

describe('solve', () => {
  it('only finds what holds in every solution', () => {
    const rng = createRng('light-up-solver');
    let [several, single, none] = [0, 0, 0];
    for (let index = 0; index < 1500; index++) {
      const size = 4 + rng.int(3);
      const cells = rng.shuffle(Array.from({ length: size * size }, (_, cell) => cell));
      const wallCells = cells.slice(0, Math.round((cells.length * (15 + rng.int(20))) / 100));
      const isWall = new Set(wallCells);
      // Numbers that fit some bulbs, which don't have to light everything.
      const bulbs = new Set(cells.filter((cell) => !isWall.has(cell) && rng.int(100) < 25));
      const { beside } = gridOf({ size, walls: wallCells.map((cell) => ({ cell })) });
      const walls = wallCells.map((cell) => ({
        cell,
        number: rng.int(2) === 0 ? null : beside[cell]!.filter((each) => bulbs.has(each)).length,
      }));
      const solutions = findSolutions({ size, walls });
      if (solutions.length === 0) none++;
      else if (solutions.length === 1) single++;
      else several++;
      const known = solveBoard({ size, walls });
      if (known === null) expect(solutions).toEqual([]);
      if (isSolved(known)) expect(solutions.length).toBeLessThanOrEqual(1);
      for (const solution of solutions) {
        known!.forEach((each, cell) => {
          if (each !== 'open') expect(solution.includes(cell)).toBe(each === 'bulb');
        });
      }
    }
    // Otherwise the boards would show little.
    expect(Math.min(several, single, none)).toBeGreaterThan(50);
  });

  it('sees that a bulb would leave a cell dark for good', () => {
    // The 0 rules out cell 6, so that is lit from cell 7 or 11. Cell 12 would light both.
    const board = read('#0...', '#..#.', '.....', '.#...', '.....');
    expect(solveBoard(board)![12]).toBe('none');
    expect(solveBoard(board, true)![12]).toBe('open');
  });

  it('compares two numbers that share cells', () => {
    // The 3 needs at least one of the two shared cells, and the 1 can't have more. So the other
    // cells of the 3 have bulbs, and those of the 1 don't.
    const board = read('.....', '..3..', '...1.', '.....', '.....');
    const known = solveBoard(board)!;
    expect([known[2], known[6]]).toEqual(['bulb', 'bulb']);
    expect([known[14], known[18]]).toEqual(['none', 'none']);
    expect(solveBoard(board, true)![2]).toBe('open');
  });

  it('reports rules that cannot be met', () => {
    expect(solveBoard(read('4..', '...', '...'))).toBeNull();
    expect(solveBoard(read('.0', '0.'))).toBeNull();
  });
});

describe.each(lightUp.variants)('$id', ({ id, size }) => {
  const puzzles = Array.from({ length: count }, (_, index) => lightUp.generate(id, `test-${index}`));

  it('gives puzzles that need no guesses, but more than the direct steps', () => {
    for (const puzzle of puzzles) {
      const known = solveBoard(puzzle)!;
      expect(known.flatMap((each, cell) => (each === 'bulb' ? [cell] : []))).toEqual(puzzle.solution);
      expect(isSolved(known)).toBe(true);
      expect(isSolved(solveBoard(puzzle, true))).toBe(false);
    }
  });

  it('gives puzzles with one solution', () => {
    for (const puzzle of puzzles) expect(findSolutions(puzzle, 2)).toEqual([puzzle.solution]);
  });

  it('places walls evenly, and never closes in a single cell', () => {
    for (const { walls } of puzzles) {
      const cells = new Set(walls.map(({ cell }) => cell));
      expect([...cells].every((cell) => cells.has(size * size - 1 - cell))).toBe(true);
      expect(Math.abs(cells.size - size * size * 0.22)).toBeLessThan(2);
      const { isWall, sees } = gridOf({ size, walls });
      expect(sees.every((seen, cell) => isWall[cell] || seen.length > 0)).toBe(true);
      const blocks = isWall.filter(
        (wall, cell) =>
          wall && cell % size < size - 1 && isWall[cell + 1] && isWall[cell + size] && isWall[cell + size + 1],
      );
      expect(blocks).toEqual([]);
    }
  });

  it('never points out a conflict in a part of the solution', () => {
    const rng = createRng(`light-up-conflicts/${id}`);
    for (const puzzle of puzzles) {
      const start = lightUp.initialState(puzzle);
      const cells = puzzle.solution.filter(() => rng.int(2) === 0);
      const part = lightUp.applyMove(puzzle, start, { cells, mark: 'filled' });
      const whole = lightUp.applyMove(puzzle, start, { cells: puzzle.solution, mark: 'filled' });
      for (const state of [start, part, whole]) expect(lightUp.findConflicts!(puzzle, state)).toEqual([]);
      expect(lightUp.isComplete(puzzle, whole)).toBe(true);
      expect(describeState(puzzle, whole)).toBeNull();
      expect(findLit(gridOf(puzzle), whole.marks).filter(Boolean).length).toBe(size * size - puzzle.walls.length);
      // Automatic crosses never take the place of a bulb.
      const ruledOut = ruledOutCells(puzzle, gridOf(puzzle), part.marks);
      expect(puzzle.solution.filter((cell) => ruledOut.has(cell))).toEqual([]);
    }
  });
});

it('never changes what a seed gives', () => {
  // If this fails on purpose, increase the generator version.
  expect(lightUp.generate('8x8', 'k7f-4xp')).toMatchSnapshot();
});

describe('playing', () => {
  // The numbers are in cells 5 and 10.
  const puzzle = read('*...', '.1..', '.*0.', '...*');
  const grid = gridOf(puzzle);
  const place = (cells: number[], crosses: number[] = []) => ({
    marks: Array.from({ length: 16 }, (_, cell): FillMark =>
      cells.includes(cell) ? 'filled' : crosses.includes(cell) ? 'cross' : 'empty',
    ),
  });
  const conflicts = (cells: number[]) => lightUp.findConflicts!(puzzle, place(cells));

  it('lights lines up to a wall', () => {
    const lit = findLit(grid, place([9]).marks).flatMap((isLit, cell) => (isLit ? [cell] : []));
    expect(lit).toEqual([8, 9, 13]);
  });

  it('points out bulbs that shine on each other, but not through a wall', () => {
    expect(conflicts([0, 3])).toEqual([{ cell: 0 }, { cell: 3 }]);
    expect(conflicts([0, 3, 15])).toEqual([{ cell: 0 }, { cell: 3 }, { cell: 15 }]);
    expect(conflicts([4, 7])).toEqual([]);
    expect(describeState(puzzle, place([0, 3]))).toBe('Bulbs shine on each other');
  });

  it('points out numbers with too many bulbs, and those bulbs', () => {
    expect(conflicts([4, 6])).toEqual([{ cell: 4 }, { cell: 6 }, { clue: 5 }, { clue: 10 }]);
    expect(conflicts([1, 4])).toEqual([{ cell: 1 }, { cell: 4 }, { clue: 5 }]);
    expect(conflicts([14])).toEqual([{ cell: 14 }, { clue: 10 }]);
  });

  it('finishes numbers with their bulbs, and a 0 once nothing beside it is open', () => {
    const finished = (cells: number[], crosses: number[] = [], ruledOut: number[] = []) =>
      [...findFinished(puzzle, grid, place(cells, crosses).marks, new Set(ruledOut))];
    expect(finished([])).toEqual([]);
    expect(finished([4])).toEqual([5]);
    expect(finished([4, 9])).toEqual([]);
    expect(finished([], [6, 9, 11])).toEqual([]);
    expect(finished([], [6, 9, 11, 14])).toEqual([10]);
    expect(finished([], [], [6, 9, 11, 14])).toEqual([10]);
    expect(finished([15], [6], [9])).toEqual([10]);
    expect(finished([14], [6, 9, 11])).toEqual([]);
  });

  it('rules out dark cells beside numbers that have all their bulbs', () => {
    expect([...ruledOutCells(puzzle, grid, place([]).marks)].sort((a, b) => a - b)).toEqual([6, 9, 11, 14]);
    // Cells 1 and 6 are beside the 1. Cell 11 is lit.
    expect([...ruledOutCells(puzzle, grid, place([4, 15], [1]).marks)].sort((a, b) => a - b)).toEqual([6, 9]);
  });

  it('says how many cells are dark once the numbers are right', () => {
    const board = read('1*.', '...', '...');
    const status = (cells: number[]) =>
      describeState(board, { marks: Array.from({ length: 9 }, (_, cell): FillMark => (cells.includes(cell) ? 'filled' : 'empty')) });
    expect(status([])).toBeNull();
    expect(status([1])).toBe('4 cells are still dark');
    expect(status([1, 5])).toBe('1 cell is still dark');
  });
});
