import { describe, expect, it } from 'vitest';
import { edgeNeighbours, isConnected } from '../src/puzzles/cells';
import { islands, type IslandsPuzzle } from '../src/puzzles/islands';
import { extendStroke, findFinished, ruledOutCells } from '../src/puzzles/islands/play';
import { createLayout, solveByAreas } from '../src/puzzles/islands/solve';

const count = Number(process.env['PUZZLES_PER_VARIANT'] ?? 30);

/** Checks the rules one by one, without any of the code that makes or solves puzzles. */
function isSolution({ size, areas, numbers }: IslandsPuzzle, filled: ReadonlySet<number>): boolean {
  const found = numbers.map((_, area) => [...filled].filter((cell) => areas[cell] === area));
  return (
    found.every(
      (island, area) =>
        island.length > 0 &&
        isConnected(size, island) &&
        (numbers[area] === null || numbers[area] === island.length),
    ) &&
    areas.every((area, cell) =>
      edgeNeighbours(size, cell).every((next) => {
        const other = areas[next]!;
        if (other === area) return true;
        return found[area]!.length !== found[other]!.length && !(filled.has(cell) && filled.has(next));
      }),
    )
  );
}

/** Goes through every combination of islands that don't touch. Stops at two solutions. */
function countSolutions({ size, areas, numbers }: IslandsPuzzle): number {
  const { cellsOf, islands: all, across } = createLayout(size, areas);
  const options = all.map((each, area) =>
    each
      .map((bits) => cellsOf[area]!.filter((_, place) => (bits >> place) & 1))
      .filter((cells) => numbers[area] === null || cells.length === numbers[area]),
  );
  // Neighbours follow each other, so that dead ends show early.
  const order = [0];
  for (const area of order) {
    for (const cell of cellsOf[area]!) {
      for (const next of across[cell]!) if (!order.includes(areas[next]!)) order.push(areas[next]!);
    }
  }
  const chosen = new Map<number, number[]>();
  const filled = new Set<number>();
  let solutions = 0;
  const place = (index: number) => {
    if (index === order.length) {
      solutions++;
      return;
    }
    const area = order[index]!;
    for (const island of options[area]!) {
      const fits = cellsOf[area]!.every((cell) =>
        across[cell]!.every((next) => {
          const other = chosen.get(areas[next]!);
          return !other || (other.length !== island.length && !(island.includes(cell) && filled.has(next)));
        }),
      );
      if (!fits) continue;
      chosen.set(area, island);
      for (const cell of island) filled.add(cell);
      place(index + 1);
      chosen.delete(area);
      for (const cell of island) filled.delete(cell);
      if (solutions > 1) return;
    }
  };
  place(0);
  return solutions;
}

describe('isConnected', () => {
  it('goes from edge to edge, not over corners', () => {
    expect(isConnected(3, [0, 1, 4])).toBe(true);
    expect(isConnected(3, [0, 4])).toBe(false);
    expect(isConnected(3, [2, 3])).toBe(false); // The end of one row and the start of the next.
    expect(isConnected(3, [])).toBe(true);
  });
});

describe('solveByAreas', () => {
  // The left column is one area, the other two columns another.
  const layout = createLayout(3, [0, 1, 1, 0, 1, 1, 0, 1, 1]);

  it('finds every island of an area', () => {
    // Three single cells, two pairs and all three.
    expect(layout.islands[0]).toHaveLength(6);
  });

  it('keeps cells away from islands across the border', () => {
    const known = solveByAreas(layout, [3, null])!;
    expect([0, 3, 6].map((cell) => known[cell])).toEqual([true, true, true]);
    expect([1, 4, 7].map((cell) => known[cell])).toEqual([false, false, false]);
    // The island on the right can be 1 or 2 cells, but not 3 as on the left.
    expect([2, 5, 8].map((cell) => known[cell])).toEqual([null, null, null]);
    // The other way around, two cells always include the middle one.
    expect(solveByAreas(layout, [2, 3])!.slice(3, 4)).toEqual([true]);
  });

  it('reports numbers that cannot be met', () => {
    expect(solveByAreas(layout, [4, null])).toBeNull();
    expect(solveByAreas(layout, [2, 2])).toBeNull();
  });
});

describe.each(islands.variants)('$id', ({ id, size }) => {
  it('gives puzzles with one solution that need no guesses', () => {
    for (let index = 0; index < count; index++) {
      const puzzle = islands.generate(id, `test-${index}`);
      const { areas, numbers, solution } = puzzle;
      const filled = new Set(solution);
      expect(isSolution(puzzle, filled)).toBe(true);
      expect(solveByAreas(createLayout(size, areas), numbers)).toEqual(areas.map((_, cell) => filled.has(cell)));
      numbers.forEach((_, area) => {
        const cells = areas.flatMap((each, cell) => (each === area ? [cell] : []));
        expect(cells.length).toBeGreaterThan(1);
        expect(isConnected(size, cells)).toBe(true);
      });
      expect(numbers.filter((each) => each !== null).length).toBeGreaterThanOrEqual(numbers.length / 2);
    }
  });

  it('gives the same puzzle for the same seed only', () => {
    expect(islands.generate(id, 'a')).toEqual(islands.generate(id, 'a'));
    expect(islands.generate(id, 'a')).not.toEqual(islands.generate(id, 'b'));
  });
});

it('has only one solution, also when counted in full', () => {
  for (let index = 0; index < 20; index++) {
    expect(countSolutions(islands.generate('6x6', `count-${index}`))).toBe(1);
  }
  // Making sure that the count itself notices more than one.
  const puzzle = islands.generate('6x6', 'count-0');
  expect(countSolutions({ ...puzzle, numbers: puzzle.numbers.map(() => null) })).toBeGreaterThan(1);
});

it('never changes what a seed gives', () => {
  // If this fails on purpose, increase the generator version.
  expect(islands.generate('6x6', 'k7f-4xp')).toMatchSnapshot();
});

describe('playing', () => {
  // Areas:   Solution:
  // 0 0 1    # . #
  // 0 2 1    # . #
  // 2 2 1    . # .
  const puzzle: IslandsPuzzle = {
    size: 3,
    areas: [0, 0, 1, 0, 2, 1, 2, 2, 1],
    numbers: [2, null, 1], // Not a proper puzzle, as the first two islands are equally large.
    solution: [0, 2, 3, 5, 7],
  };
  const start = islands.initialState(puzzle);
  const mark = (cells: number[], kind: 'empty' | 'cross' | 'filled', state = start) =>
    islands.applyMove(puzzle, state, { cells, mark: kind });

  it('returns the same state when nothing changes', () => {
    const next = mark([3], 'cross');
    expect(mark([3], 'cross', next)).toBe(next);
    expect(mark([], 'filled', next)).toBe(next);
    expect(start.marks.every((each) => each === 'empty')).toBe(true);
  });

  it('is complete with exactly the right cells, whatever is crossed out', () => {
    const done = mark(puzzle.solution, 'filled');
    expect(islands.isComplete(puzzle, mark([0, 3], 'filled'))).toBe(false);
    expect(islands.isComplete(puzzle, done)).toBe(true);
    expect(islands.isComplete(puzzle, mark([1], 'cross', done))).toBe(true);
    expect(islands.isComplete(puzzle, mark([1], 'filled', done))).toBe(false);
  });

  it('reports wrong filled cells and wrong crosses only', () => {
    const state = mark([1, 2], 'cross', mark([0, 4], 'filled'));
    expect(islands.findMistakes(puzzle, state)).toEqual([{ cell: 2 }, { cell: 4 }]);
  });

  it('finishes an area only with one island of the size it shows', () => {
    expect(findFinished(puzzle, mark([0, 3], 'filled').marks)).toEqual([true, false, false]);
    expect(findFinished(puzzle, mark([1, 3], 'filled').marks)).toEqual([false, false, false]);
    // Without a number there is no telling.
    expect(findFinished(puzzle, mark([2, 5, 8], 'filled').marks)[1]).toBe(false);
  });

  it('rules out cells across the border from an island, and the rest of finished areas', () => {
    expect([...ruledOutCells(puzzle, mark([0], 'filled').marks)]).toEqual([]);
    expect([...ruledOutCells(puzzle, mark([5], 'filled').marks)]).toEqual([4]);
    expect([...ruledOutCells(puzzle, mark([0, 3], 'filled').marks)]).toEqual([1, 4, 6]);
  });

  it('fills only the area it started in, and never automatic crosses', () => {
    const paint = (passed: number[], autoCross: boolean, kind: 'cross' | 'filled' = 'filled') =>
      extendStroke(puzzle, start, { cells: [], mark: kind }, passed, passed[0]!, autoCross).cells;
    expect(paint([2, 1, 4, 5], false)).toEqual([2, 5]);
    expect(paint([2, 1, 4, 5], false, 'cross')).toEqual([2, 1, 4, 5]);
    expect(paint([3, 0, 1], false)).toEqual([3, 0, 1]);
    expect(paint([3, 0, 1], true)).toEqual([3, 0]); // Two are enough there.
  });

  it('only changes cells like the first one, and each of them once', () => {
    const state = mark([1], 'cross', mark([0, 5], 'filled'));
    const extend = (kind: 'empty' | 'filled', passed: number[]) =>
      extendStroke(puzzle, state, { cells: [], mark: kind }, passed, passed[0]!, false).cells;
    expect(extend('filled', [3, 0, 1, 3])).toEqual([3]);
    expect(extend('empty', [0, 1, 4, 5])).toEqual([0, 5]); // Erasing can cross borders.
  });
});
