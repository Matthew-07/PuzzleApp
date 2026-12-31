import { describe, expect, it } from 'vitest';
import { edgesOfCell } from '../src/puzzles/edges';
import type { FillMark } from '../src/puzzles/filling';
import { createRng } from '../src/puzzles/random';
import { slitherlink, type SlitherlinkPuzzle } from '../src/puzzles/slitherlink';
import { findEarlyLoops, findInside, findRuledOut, isFinished } from '../src/puzzles/slitherlink/play';
import { line, linesAround, open, solve } from '../src/puzzles/slitherlink/solve';
import { countLoops } from './count-loops';

const count = Number(process.env['PUZZLES_PER_VARIANT'] ?? 30);

/**
 * Every loop that fits the numbers, found by choosing the lines to the right and down of one grid
 * point after another. It shares no code with the solver.
 */
function findSolutions(size: number, numbers: readonly (number | null)[]): number[][] {
  const across: number[][] = Array.from({ length: size + 1 }, () => new Array(size + 1).fill(0));
  const upright: number[][] = Array.from({ length: size + 1 }, () => new Array(size + 1).fill(0));
  const solutions: number[][] = [];

  function isOneLoop(): boolean {
    const next = (x: number, y: number): string[] => [
      ...(across[y]![x] ? [`${x + 1} ${y}`] : []),
      ...(upright[y]![x] ? [`${x} ${y + 1}`] : []),
      ...(x > 0 && across[y]![x - 1] ? [`${x - 1} ${y}`] : []),
      ...(y > 0 && upright[y - 1]![x] ? [`${x} ${y - 1}`] : []),
    ];
    const used = across.flatMap((row, y) =>
      row.flatMap((_, x) => (next(x, y).length > 0 ? [`${x} ${y}`] : [])),
    );
    const reached = new Set(used.slice(0, 1));
    for (const place of reached) {
      const [x, y] = place.split(' ').map(Number);
      for (const other of next(x!, y!)) reached.add(other);
    }
    return used.length > 0 && reached.size === used.length;
  }

  function tryPoint(x: number, y: number): void {
    if (y > size) {
      if (!isOneLoop()) return;
      solutions.push([
        ...across.flatMap((row) => row.slice(0, size)),
        ...upright.slice(0, size).flat(),
      ]);
      return;
    }
    const arriving = (x > 0 ? across[y]![x - 1]! : 0) + (y > 0 ? upright[y - 1]![x]! : 0);
    for (const right of x < size ? [0, 1] : [0]) {
      for (const down of y < size ? [0, 1] : [0]) {
        if (![0, 2].includes(arriving + right + down)) continue;
        across[y]![x] = right;
        upright[y]![x] = down;
        const number = x > 0 && y > 0 ? numbers[(y - 1) * size + x - 1]! : null;
        const lines =
          number === null
            ? null
            : across[y - 1]![x - 1]! + across[y]![x - 1]! + upright[y - 1]![x - 1]! + upright[y - 1]![x]!;
        if (lines === number) tryPoint(x === size ? 0 : x + 1, x === size ? y + 1 : y);
      }
    }
    across[y]![x] = 0;
    upright[y]![x] = 0;
  }
  tryPoint(0, 0);
  return solutions;
}

/** Counts the lines around each cell for a loop around some of them. */
function numbersFor(size: number, solution: readonly number[]): number[] {
  return Array.from(
    { length: size * size },
    (_, cell) => edgesOfCell(size, cell).filter((edge) => solution.includes(edge)).length,
  );
}

describe('solve', () => {
  it('never rules out a solution, compared to trying everything', () => {
    let [several, single, finished] = [0, 0, 0];
    for (let index = 0; index < 300; index++) {
      const rng = createRng(`slitherlink-${index}`);
      const size = 4;
      // Any rectangle or two that overlap, with some of its numbers.
      const [a, b] = [rng.int(3), rng.int(3)];
      const inside = linesAround(size, (cell) => {
        const [x, y] = [cell % size, Math.floor(cell / size)];
        return (x <= a && y >= b) || (y === b && x <= a + 1);
      });
      const shown = 30 + rng.int(60);
      const numbers = numbersFor(size, inside).map((each) => (rng.int(100) < shown ? each : null));
      const solutions = findSolutions(size, numbers);
      expect(countLoops(size, numbers)).toBe(solutions.length);
      for (const withCorners of [true, false]) {
        const found = solve(size, numbers, withCorners)!;
        for (const solution of solutions) {
          found.forEach((mark, edge) => {
            if (mark !== open) expect(mark).toBe(solution[edge]);
          });
        }
        if (found.includes(open)) continue;
        expect(solutions).toEqual([[...found]]);
        finished++;
      }
      if (solutions.length > 1) several++;
      if (solutions.length === 1) single++;
    }
    // Otherwise the boards would show little.
    expect(several).toBeGreaterThan(50);
    expect(single).toBeGreaterThan(50);
    expect(finished).toBeGreaterThan(50);
  });

  it('counts loops as others have', () => {
    const empty = (size: number) => new Array<null>(size * size).fill(null);
    expect([1, 2, 3, 4].map((size) => countLoops(size, empty(size)))).toEqual([1, 13, 213, 9349]);
  });

  it('knows that a 3 in the corner has both lines on the outside', () => {
    const numbers = [3, ...new Array<null>(15).fill(null)];
    const [above, , , left] = edgesOfCell(4, 0);
    expect(solve(4, numbers, false)!.every((mark) => mark === open)).toBe(true);
    const edges = solve(4, numbers)!;
    expect([edges[above], edges[left]]).toEqual([line, line]);
  });

  it('reports numbers that cannot be met', () => {
    expect(solve(2, [0, 3, 3, 0])).toBeNull();
    expect(solve(2, [4, 1, 1, 1])).toBeNull();
    // Two loops.
    expect(solve(3, [4, null, null, null, null, null, null, null, 4])).toBeNull();
  });
});

describe.each(slitherlink.variants)('$id', ({ id, size }) => {
  it('gives puzzles that need no guesses, but more than the simplest rules', () => {
    for (let index = 0; index < count; index++) {
      const { numbers, solution } = slitherlink.generate(id, `test-${index}`);
      const edges = [...solve(size, numbers)!];
      expect(edges).not.toContain(open);
      expect(edges.flatMap((mark, edge) => (mark === line ? [edge] : []))).toEqual(solution);
      const start = solve(size, numbers, false)!;
      expect(start).toContain(open);
      expect(start).toContain(line);
      const given = numbersFor(size, solution);
      expect(numbers.every((number, cell) => number === null || number === given[cell])).toBe(true);
    }
  });

  it('gives puzzles with one solution', () => {
    // Counting takes a tenth of a second for the second size, and seconds for the largest.
    const share = { 7: 1, 9: 10, 11: 50 }[size]!;
    for (let index = 0; index < Math.ceil(count / share); index++) {
      const { numbers } = slitherlink.generate(id, `test-${index}`);
      expect(countLoops(size, numbers)).toBe(1);
    }
  });

  it('gives long loops and about half of the numbers', () => {
    for (let index = 0; index < count; index++) {
      const { numbers, solution } = slitherlink.generate(id, `test-${index}`);
      expect(solution.length).toBeGreaterThan(0.7 * (size + 1) ** 2);
      const shown = numbers.filter((number) => number !== null).length / size ** 2;
      expect(shown).toBeGreaterThan(0.3);
      expect(shown).toBeLessThan(0.65);
    }
  });

  it('gives the same puzzle for the same seed only', () => {
    expect(slitherlink.generate(id, 'a')).toEqual(slitherlink.generate(id, 'a'));
    expect(slitherlink.generate(id, 'a')).not.toEqual(slitherlink.generate(id, 'b'));
  });
});

it('never changes what a seed gives', () => {
  // If this fails on purpose, increase the generator version.
  const { numbers, solution } = slitherlink.generate('7x7', 'k7f-4xp');
  const rows = numbers.map((number) => number ?? '·').join('').match(/.{7}/g);
  expect({ rows, solution: solution.join(' ') }).toMatchSnapshot();
});

// +---+---+   +
//   2   2 |
// +---+   +   +
//     | · |
// +   +---+   +
//   0
// +   +   +   +
const solution = linesAround(3, (cell) => [0, 1, 4].includes(cell));
const puzzle: SlitherlinkPuzzle = {
  size: 3,
  numbers: [null, 2, null, null, null, null, 0, null, null],
  solution,
};
const [zero, two] = [6, 1];

describe('playing', () => {
  const start = slitherlink.initialState(puzzle);
  const mark = (edges: number[], as: FillMark, state = start) =>
    slitherlink.applyMove(puzzle, state, { edges, mark: as });
  const loopAround = (...cells: number[]) => linesAround(3, (cell) => cells.includes(cell));

  it('crosses out what the marks rule out, and what follows from that', () => {
    const [above, right, below, left] = edgesOfCell(3, two);
    const atStart = findRuledOut(puzzle, start.marks);
    // Around the 0, and the two edges along the side of the board that end there.
    const deadEnds = [edgesOfCell(3, 3)[3], edgesOfCell(3, 7)[2]];
    expect([...atStart].sort((a, b) => a - b)).toEqual(
      [...edgesOfCell(3, zero), ...deadEnds].sort((a, b) => a - b),
    );
    const { marks } = mark([above, right], 'filled');
    const ruledOut = findRuledOut(puzzle, marks);
    expect([below, left].every((edge) => ruledOut.has(edge))).toBe(true);
    expect(ruledOut.has(above)).toBe(false);
    // Two crosses at the corner of the board come from one.
    const corner = edgesOfCell(3, 2);
    expect(findRuledOut(puzzle, mark([corner[0]], 'cross').marks).has(corner[1])).toBe(true);
  });

  it('fades numbers that have their lines, and a 0 only with its crosses', () => {
    const isDone = (cell: number, state: typeof start, automatic = false) =>
      isFinished(puzzle, state.marks, automatic ? findRuledOut(puzzle, state.marks) : new Set(), cell);
    expect([isDone(zero, start), isDone(zero, start, true), isDone(two, start)]).toEqual([
      false, true, false,
    ]);
    expect(isDone(zero, mark(edgesOfCell(3, zero), 'cross'))).toBe(true);
    expect(isDone(two, mark(edgesOfCell(3, two).slice(0, 2), 'filled'))).toBe(true);
    expect(isDone(two, mark(edgesOfCell(3, two).slice(0, 3), 'filled'))).toBe(false);
  });

  it('points out numbers with too many lines', () => {
    const [above, right, below] = edgesOfCell(3, two);
    expect(slitherlink.findConflicts!(puzzle, mark([above, right], 'filled'))).toEqual([]);
    const over = slitherlink.findConflicts!(puzzle, mark([above, right, below], 'filled'));
    expect(over).toEqual([{ clue: two }]);
  });

  it('points out the lines where three meet', () => {
    // Around the grid point in the middle of the upper left four cells.
    const [, right, below] = edgesOfCell(3, 0);
    const beside = edgesOfCell(3, 4)[0];
    const lines = [right, below, beside].sort((a, b) => a - b);
    expect(slitherlink.findConflicts!(puzzle, mark(lines, 'filled'))).toEqual(
      lines.map((edge) => ({ edge })),
    );
    expect(slitherlink.findConflicts!(puzzle, mark(lines.slice(1), 'filled'))).toEqual([]);
  });

  it('points out a loop that is closed too early', () => {
    const early = mark(loopAround(8), 'filled');
    expect(slitherlink.findConflicts!(puzzle, early)).toEqual(
      loopAround(8).map((edge) => ({ edge })),
    );
    expect(findEarlyLoops(puzzle, early)).toHaveLength(1);
    // Nothing else is wrong with an extra line beside the right loop, but the loop is closed.
    const extra = mark(edgesOfCell(3, 8).slice(1, 2), 'filled', mark(solution, 'filled'));
    expect(findEarlyLoops(puzzle, extra)).toHaveLength(1);
  });

  it('never points out anything in a part of the solution', () => {
    for (let index = 0; index < 60; index++) {
      const { id } = slitherlink.variants[index % 3]!;
      const random = slitherlink.generate(id, `part-${index}`);
      const rng = createRng(`part-${index}`);
      const share = rng.int(101);
      const { marks } = slitherlink.initialState(random);
      const lines = random.solution.filter(() => rng.int(100) < share);
      const part = slitherlink.applyMove(random, { marks }, { edges: lines, mark: 'filled' });
      const done = slitherlink.applyMove(random, part, { edges: random.solution, mark: 'filled' });
      for (const state of [part, done]) expect(slitherlink.findConflicts!(random, state)).toEqual([]);
      // Automatic crosses never cover a line that is still needed.
      const ruledOut = findRuledOut(random, part.marks);
      expect(random.solution.filter((edge) => ruledOut.has(edge))).toEqual([]);
      expect(slitherlink.isComplete(random, done)).toBe(true);
    }
  });

  it('knows the cells inside the finished loop', () => {
    expect(findInside(puzzle)).toEqual([0, 1, 4]);
    const large = slitherlink.generate('11x11', 'inside');
    const inside = new Set(findInside(large));
    expect(linesAround(11, (cell) => inside.has(cell))).toEqual(large.solution);
  });
});
