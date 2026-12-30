import { describe, expect, it } from 'vitest';
import { nonograms, type NonogramPuzzle } from '../src/puzzles/nonograms';
import { generatePuzzle } from '../src/puzzles/nonograms/generate';
import {
  findClues,
  findRuns,
  solveByLines,
  solveLine,
  type Known,
} from '../src/puzzles/nonograms/lines';
import { extendStroke, findSettled, ruledOutCells } from '../src/puzzles/nonograms/play';

const count = Number(process.env['PUZZLES_PER_VARIANT'] ?? 30);

/** Every way to fill a line. */
const allLines = (length: number) =>
  Array.from({ length: 2 ** length }, (_, bits) =>
    Array.from({ length }, (_, at) => ((bits >> at) & 1) === 1),
  );

it('finds the runs of a line', () => {
  expect(findRuns([true, true, false, true])).toEqual([2, 1]);
  expect(findRuns([false, true, true])).toEqual([2]);
  expect(findRuns([false, false])).toEqual([]);
});

describe('solveLine', () => {
  it('agrees with trying every way to fill the line', () => {
    for (const length of [1, 2, 5, 7]) {
      const lines = allLines(length);
      const byClue = Map.groupBy(lines, (line) => findRuns(line).join());
      for (const [clue, ways] of byClue) {
        const runs = clue === '' ? [] : clue.split(',').map(Number);
        // Each cell unknown, or known from one of the ways or from any other line.
        for (let index = 0; index < 60; index++) {
          const source = index % 2 ? ways[index % ways.length]! : lines[(index * 7) % lines.length]!;
          const line: Known[] = source.map((each, at) => ((index * 5) >> at) & 1 ? each : null);
          const possible = ways.filter((way) =>
            way.every((each, at) => line[at] === null || line[at] === each),
          );
          const expected = line.map((_, at) => {
            const values = new Set(possible.map((way) => way[at]!));
            return values.size === 1 ? [...values][0]! : null;
          });
          expect(solveLine(runs, line), `${clue} in ${line.join()}`).toEqual(
            possible.length > 0 ? expected : null,
          );
        }
      }
    }
  });
});

describe('solveByLines', () => {
  it('leaves cells open if there are several solutions', () => {
    // Either diagonal of a 2×2 board.
    expect(solveByLines([[1], [1]], [[1], [1]])).toEqual([null, null, null, null]);
  });

  it('reports clues that cannot be met', () => {
    expect(() => solveByLines([[2], []], [[], []])).toThrow('contradict');
  });
});

describe.each(nonograms.variants)('$id', ({ id, size }) => {
  it('gives puzzles with one solution that need no guesses', () => {
    for (let index = 0; index < count; index++) {
      const { rows, columns, solution } = nonograms.generate(id, `test-${index}`);
      const filled = Array.from({ length: size * size }, (_, cell) => solution.includes(cell));
      expect(findClues(filled, size)).toEqual({ rows, columns });
      expect(solveByLines(rows, columns)).toEqual(filled);
    }
  });

  it('gives the same puzzle for the same seed only', () => {
    expect(nonograms.generate(id, 'a')).toEqual(nonograms.generate(id, 'a'));
    expect(nonograms.generate(id, 'a')).not.toEqual(nonograms.generate(id, 'b'));
  });
});

it('has only one solution, also when counted in full', () => {
  for (let index = 0; index < 10; index++) {
    const { rows, columns } = generatePuzzle(5, `count-${index}`, 1);
    const fitting = rows.map((clue) => allLines(5).filter((row) => findRuns(row).join() === clue.join()));
    const boards = fitting.reduce<boolean[][]>(
      (made, options) => made.flatMap((board) => options.map((row) => [...board, ...row])),
      [[]],
    );
    const solutions = boards.filter((board) => findClues(board, 5).columns.join('|') === columns.join('|'));
    expect(solutions).toHaveLength(1);
  }
});

it('goes on from sizes that are no longer offered with the closest one', () => {
  const ids = nonograms.variants.map(({ id }) => id);
  for (const id of ['5x5', '15x15']) expect(ids).toContain(nonograms.replaced[id]);
});

it('never changes what a seed gives', () => {
  // If this fails on purpose, increase the generator version.
  expect(nonograms.generate('8x8', 'k7f-4xp')).toMatchSnapshot();
});

describe('playing', () => {
  // # # .
  // . . .
  // # . #
  const puzzle: NonogramPuzzle = {
    size: 3,
    rows: [[2], [], [1, 1]],
    columns: [[1, 1], [1], [1]],
    solution: [0, 1, 6, 8],
  };
  const start = nonograms.initialState(puzzle);
  const mark = (cells: number[], kind: 'empty' | 'cross' | 'filled', state = start) =>
    nonograms.applyMove(puzzle, state, { cells, mark: kind });

  it('returns the same state when nothing changes', () => {
    const next = mark([3], 'cross');
    expect(mark([3], 'cross', next)).toBe(next);
    expect(mark([], 'filled', next)).toBe(next);
    expect(start.marks.every((each) => each === 'empty')).toBe(true);
  });

  it('is complete with exactly the right cells, whatever is crossed out', () => {
    const done = mark([0, 1, 6, 8], 'filled');
    expect(nonograms.isComplete(puzzle, mark([0, 1, 6], 'filled'))).toBe(false);
    expect(nonograms.isComplete(puzzle, done)).toBe(true);
    expect(nonograms.isComplete(puzzle, mark([2, 4], 'cross', done))).toBe(true);
    expect(nonograms.isComplete(puzzle, mark([4], 'filled', done))).toBe(false);
  });

  it('reports wrong filled cells and wrong crosses only', () => {
    const state = mark([1, 2], 'cross', mark([0, 4], 'filled'));
    expect(nonograms.findMistakes(puzzle, state)).toEqual([{ cell: 1 }, { cell: 4 }]);
  });

  it('rules out the rest of lines that match their clue', () => {
    expect([...ruledOutCells(puzzle, start.marks)]).toEqual([3, 4, 5]);
    const { marks } = mark([0, 1], 'filled');
    expect([...ruledOutCells(puzzle, marks)]).toEqual([2, 3, 4, 5, 7]);
  });

  it('never paints over automatic crosses, also those that appear on the way', () => {
    const paint = (passed: number[], autoCross: boolean, kind: 'cross' | 'filled' = 'filled') =>
      extendStroke(puzzle, start, { cells: [], mark: kind }, passed, 'empty', autoCross).cells;
    expect(paint([0, 1, 2], false)).toEqual([0, 1, 2]);
    expect(paint([0, 1, 2], true)).toEqual([0, 1]); // Two are enough for the first row.
    expect(paint([0, 3, 6], true)).toEqual([0, 6]); // The middle row stays blank.
    expect(paint([0, 3, 6], true, 'cross')).toEqual([0, 6]);
  });

  it('only changes cells like the first one, and each of them once', () => {
    const state = mark([1], 'cross', mark([2], 'filled'));
    const extend = (kind: 'empty' | 'filled', from: 'empty' | 'filled') =>
      extendStroke(puzzle, state, { cells: [], mark: kind }, [0, 1, 2, 0], from, false).cells;
    expect(extend('filled', 'empty')).toEqual([0]);
    expect(extend('empty', 'filled')).toEqual([2]);
  });
});

describe('findSettled', () => {
  /** Of the first row, where # is filled, x is a cross and . is empty. */
  const settledIn = (clue: number[], row: string) => {
    const size = row.length;
    const lines = Array.from({ length: size }, () => [size]);
    const marks = [...row.padEnd(size * size, '.')].map((each) =>
      each === '#' ? 'filled' : each === 'x' ? 'cross' : 'empty',
    );
    const puzzle = { size, rows: [clue, ...lines.slice(1)], columns: lines, solution: [] };
    return findSettled(puzzle, marks).rows[0]!.map(Number).join('');
  };

  it('counts runs with a cross behind them, from either edge', () => {
    expect(settledIn([1, 2, 1], '#x........')).toBe('100');
    expect(settledIn([1, 2, 1], 'x#x##x....')).toBe('110');
    expect(settledIn([1, 2, 1], '........x#')).toBe('001');
    expect(settledIn([1, 2, 1], '#x.....x#x')).toBe('101');
  });

  it('needs every cell from the edge to be known, and the end of the run', () => {
    expect(settledIn([1, 2, 1], '.x#x......')).toBe('000');
    expect(settledIn([1, 2, 1], '#.........')).toBe('000');
    expect(settledIn([1, 2, 1], '#x##......')).toBe('100');
  });

  it('stops at the first run that does not match', () => {
    expect(settledIn([1, 2, 1], '##x#x.....')).toBe('000');
    expect(settledIn([1, 2, 1], '#x#x......')).toBe('100');
    expect(settledIn([1], '#x#x......')).toBe('1');
  });

  it('settles everything once the runs match, and counts nothing twice', () => {
    expect(settledIn([1, 2, 1], '#..##..#..')).toBe('111');
    expect(settledIn([1, 1], 'xx#xx')).toBe('10');
    expect(settledIn([], '.....')).toBe('1');
    expect(settledIn([], 'x#x..')).toBe('0');
  });
});
