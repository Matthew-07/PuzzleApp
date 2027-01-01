import { describe, expect, it } from 'vitest';
import { edgeNeighbours, isConnected } from '../src/puzzles/cells';
import { islands, type IslandsPuzzle } from '../src/puzzles/islands';
import { findFinished, findNeighbours, knownSizes, ruledOutCells, shownSizes } from '../src/puzzles/islands/play';
import { versionOf } from '../src/game/game';
import { createLayout, solveByAreas, solveByComparing } from '../src/puzzles/islands/solve';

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

describe('solveByComparing', () => {
  // The first area is the top row with the two cells below it on the right, the other the rest.
  const layout = createLayout(3, [0, 0, 0, 1, 0, 0, 1, 1, 1]);

  it('goes on where filling a cell would leave another area without room', () => {
    // On its own, the first area only shows that its island includes the middle of the top row.
    expect(solveByAreas(layout, [4, 2])).toEqual([null, true, ...new Array(7).fill(null)]);
    // Filling the centre would only leave the bottom corners for the other island, but it has
    // to be connected. Without the centre, the rest follows.
    const known = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((cell) => [0, 1, 2, 5, 6, 7].includes(cell));
    expect(solveByComparing(layout, [4, 2])).toEqual({ known, comparisons: 1 });
  });

  it('leaves cells open if there are several solutions', () => {
    expect(solveByComparing(layout, [null, null])!.known).toContain(null);
  });

  it('reports numbers that cannot be met', () => {
    expect(solveByComparing(layout, [5, 1])).not.toBeNull();
    expect(solveByComparing(layout, [5, 3])).toBeNull();
  });
});

describe.each(islands.variants)('$id', ({ id, size, difficulty }) => {
  const isHard = difficulty !== 'medium';
  /** How hard puzzles of a level should feel, from 1 to 5, whatever their size. */
  const [lowest, highest] = { medium: [1.9, 2.6], hard: [2.8, 3.4], expert: [3.6, 4.2] }[difficulty as string]!;

  // Hard boards take up to a few seconds each, so there are fewer of them on every change.
  it('gives puzzles with one solution that need no guesses', { timeout: 600_000 }, () => {
    for (let index = 0; index < (isHard && count < 100 ? count / 3 : count); index++) {
      const puzzle = islands.generate(id, `test-${index}`);
      const { areas, numbers, solution } = puzzle;
      const filled = new Set(solution);
      expect(isSolution(puzzle, filled)).toBe(true);
      const layout = createLayout(size, areas);
      const cells = areas.map((_, cell) => filled.has(cell));
      if (isHard) {
        expect(solveByComparing(layout, numbers)!.known).toEqual(cells);
      } else {
        expect(solveByAreas(layout, numbers)).toEqual(cells);
        expect(solveByComparing(layout, numbers)).toEqual({ known: cells, comparisons: 0 });
        expect(numbers.filter((each) => each !== null).length).toBeGreaterThanOrEqual(numbers.length / 2);
      }
      expect(islands.score(puzzle)).toBeGreaterThan(lowest!);
      expect(islands.score(puzzle)).toBeLessThan(highest!);
      numbers.forEach((_, area) => {
        const cells = areas.flatMap((each, cell) => (each === area ? [cell] : []));
        expect(cells.length).toBeGreaterThan(1);
        expect(isConnected(size, cells)).toBe(true);
      });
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
  for (let index = 0; index < 10; index++) {
    expect(countSolutions(islands.generate('hard-8x8', `count-${index}`))).toBe(1);
  }
  // Making sure that the count itself notices more than one.
  const puzzle = islands.generate('6x6', 'count-0');
  expect(countSolutions({ ...puzzle, numbers: puzzle.numbers.map(() => null) })).toBeGreaterThan(1);
});

it('gives a puzzle for seeds of large boards that need many changes', () => {
  expect(islands.generate('12x12', 'time129').numbers.length).toBeGreaterThan(1);
});

it('still knows the seeds of sizes that are no longer offered', () => {
  expect(islands.variants.map(({ id }) => id)).toContain(islands.replaced['6x6']);
  expect(islands.generate('6x6', 'a').size).toBe(6);
});

it('never changes what a seed gives', () => {
  // If this fails on purpose, increase the generator version. Changing the points does it too.
  expect(versionOf(islands, '8x8')).toBe(4);
  expect(versionOf(islands, '6x6')).toBe(1);
  expect(islands.generate('6x6', 'k7f-4xp')).toMatchSnapshot();
  expect(islands.generate('hard-8x8', 'k7f-4xp')).toMatchSnapshot();
  expect(islands.generate('8x8', 'k7f-4xp')).toMatchSnapshot();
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
    expect(findFinished(puzzle, mark([0, 3], 'filled').marks, puzzle.numbers)).toEqual([true, false, false]);
    expect(findFinished(puzzle, mark([1, 3], 'filled').marks, puzzle.numbers)).toEqual([false, false, false]);
    // Without a number there is no telling.
    expect(findFinished(puzzle, mark([2, 5, 8], 'filled').marks, puzzle.numbers)[1]).toBe(false);
  });

  it('rules out cells across the border from an island, and the rest of finished areas', () => {
    expect([...ruledOutCells(puzzle, mark([0], 'filled').marks, puzzle.numbers)]).toEqual([]);
    expect([...ruledOutCells(puzzle, mark([5], 'filled').marks, puzzle.numbers)]).toEqual([4]);
    expect([...ruledOutCells(puzzle, mark([0, 3], 'filled').marks, puzzle.numbers)]).toEqual([1, 4, 6]);
  });

  it('rules out cells that crosses cut off from what is filled in their area', () => {
    // One area is the left column with the top row, the other the rest.
    const bent: IslandsPuzzle = {
      size: 3,
      areas: [0, 0, 0, 0, 1, 1, 0, 1, 1],
      numbers: [null, null],
      solution: [],
    };
    const ruledOut = (filled: number[], crosses: number[]) =>
      [...ruledOutCells(bent, mark(crosses, 'cross', mark(filled, 'filled')).marks, bent.numbers)].sort();
    expect(ruledOut([], [0])).toEqual([]); // Nothing to be cut off from yet.
    expect(ruledOut([2], [0])).toEqual([3, 5, 6]);
    expect(ruledOut([2], [3])).toEqual([5, 6]);
    // Filled cells on both sides must be a mistake, but nothing else is cut off.
    expect(ruledOut([2, 6], [0])).toEqual([5, 7]);
    // Automatic crosses cut off as well: 1 and 3 are next to 4, which leaves 6 on its own.
    expect(ruledOut([4, 6], [])).toEqual([0, 1, 2, 3, 7]);
  });

  it('keeps the sizes that the player writes down, apart from the marks', () => {
    const note = (sizes: number[], state = start) =>
      islands.applyMove(puzzle, state, { area: 1, sizes });
    const noted = note([1, 3]);
    expect(noted.sizes).toEqual([[], [1, 3], []]);
    expect(noted.marks).toBe(start.marks);
    expect(note([1, 3], noted)).toBe(noted);
    expect(mark([0], 'filled', noted).sizes).toBe(noted.sizes);
    expect(islands.isNote({ area: 1, sizes: [2] })).toBe(true);
    expect(islands.isNote({ cells: [0], mark: 'cross' })).toBe(false);
    // The right size is 2.
    expect(islands.findMistakes(puzzle, noted)).toEqual([{ note: 1 }]);
    expect(islands.findMistakes(puzzle, note([1, 2]))).toEqual([]);
  });

  it('treats a single size like a given one, and several like none', () => {
    const withSizes = (sizes: number[]) => knownSizes(puzzle, { sizes: [[], sizes, []] });
    expect(withSizes([2])).toEqual([2, 2, 1]);
    expect(withSizes([2, 3])).toEqual([2, null, 1]);
    const { marks } = mark([2, 5], 'filled');
    expect(ruledOutCells(puzzle, marks, withSizes([2])).has(8)).toBe(true);
    expect(ruledOutCells(puzzle, marks, withSizes([2, 3])).has(8)).toBe(false);
  });

  it('shows the size of an area without a number once all its cells are settled', () => {
    const shown = (filled: number[], crosses: number[], sizes: number[] = [], ruledOut: number[] = []) =>
      shownSizes(
        puzzle,
        mark(crosses, 'cross', mark(filled, 'filled')).marks,
        [[], sizes, []],
        new Set(ruledOut),
      );
    expect(shown([2, 5], [])).toEqual([[2], [], [1]]);
    expect(shown([2, 5], [8])).toEqual([[2], [2], [1]]);
    // Automatic crosses count as well.
    expect(shown([2, 5], [], [], [8])[1]).toEqual([2]);
    // There has to be one island.
    expect(shown([], [2, 5, 8])[1]).toEqual([]);
    expect(shown([2, 8], [5])[1]).toEqual([]);
    // It replaces sizes that the player wrote down, unless they say otherwise.
    expect(shown([2, 5], [], [1, 2])[1]).toEqual([1, 2]);
    expect(shown([2, 5], [8], [1, 2])[1]).toEqual([2]);
    expect(shown([2, 5], [8], [1, 3])[1]).toEqual([1, 3]);
  });

  it('finds the areas around another, but not those at a corner', () => {
    expect(findNeighbours(puzzle, 0)).toEqual(new Set([1, 2]));
    // Areas:  0 0 1
    //         2 0 1
    //         2 3 3
    const areas = [0, 0, 1, 2, 0, 1, 2, 3, 3];
    const others = { size: 3, areas, numbers: [null, null, null, null], solution: [] };
    expect(findNeighbours(others, 1)).toEqual(new Set([0, 3]));
    expect(findNeighbours(others, 2)).toEqual(new Set([0, 3]));
  });

  it('clears marks and sizes', () => {
    const noted = islands.applyMove(puzzle, mark([0], 'filled'), { area: 1, sizes: [2] });
    expect(islands.applyMove(puzzle, noted, { clear: true })).toEqual(start);
    expect(islands.applyMove(puzzle, start, { clear: true })).toBe(start);
  });
});
