import { describe, expect, it } from 'vitest';
import { edgeNeighbours, isConnected } from '../src/puzzles/cells';
import { extendStroke, startStroke, type FillMark, type FillState } from '../src/puzzles/filling';
import { lits, type LitsPuzzle } from '../src/puzzles/lits';
import { findPlaces, findShape } from '../src/puzzles/lits/pieces';
import { findPieces, ruledOutCells } from '../src/puzzles/lits/play';
import { solve } from '../src/puzzles/lits/solve';
import { createRng } from '../src/puzzles/random';

const count = Number(process.env['PUZZLES_PER_VARIANT'] ?? 30);

type Board = Pick<LitsPuzzle, 'size' | 'areas'>;

/*
 * A second way to find all solutions, which shares no code with the solver or the generator.
 * It tries every piece in one area after another.
 */

/** Four connected cells are told apart by the distances between them, squared and in order. */
const shapesByDistances: Record<string, string> = {
  '111245': 'L',
  '111449': 'I',
  '111224': 'T',
  '111225': 'S',
};

interface Option {
  cells: number[];
  shape: string;
}

/** Every piece that fits in an area. */
function listOptions({ size, areas }: Board, area: number): Option[] {
  let groups = new Set(areas.flatMap((each, cell) => (each === area ? [`${cell}`] : [])));
  for (let length = 2; length <= 4; length++) {
    const longer = new Set<string>();
    for (const group of groups) {
      const cells = group.split(',').map(Number);
      for (const next of cells.flatMap((cell) => edgeNeighbours(size, cell))) {
        if (areas[next] !== area || cells.includes(next)) continue;
        longer.add([...cells, next].sort((a, b) => a - b).join());
      }
    }
    groups = longer;
  }
  return [...groups].flatMap((group) => {
    const cells = group.split(',').map(Number);
    const distances = cells.flatMap((a, index) =>
      cells
        .slice(index + 1)
        .map((b) => ((a % size) - (b % size)) ** 2 + (Math.floor(a / size) - Math.floor(b / size)) ** 2),
    );
    const shape = shapesByDistances[distances.sort((a, b) => a - b).join('')];
    return shape ? [{ cells, shape }] : [];
  });
}

/** Finds solutions, as their filled cells, until there are as many as the limit. */
function findSolutions(board: Board, limit: number): number[][] {
  const { size, areas } = board;
  const solutions: number[][] = [];
  /** The shape of the piece on each filled cell. */
  const filled = new Map<number, string>();

  const hasFullSquare = (cells: readonly number[]) =>
    cells.some((cell) =>
      [cell, cell - 1, cell - size, cell - size - 1].some((corner) => {
        if (corner < 0 || corner % size === size - 1 || corner >= size * (size - 1)) return false;
        const square = [corner, corner + 1, corner + size, corner + size + 1];
        return square.every((each) => filled.has(each) || cells.includes(each));
      }),
    );
  const fits = ({ cells, shape }: Option) =>
    !cells.some((cell) => edgeNeighbours(size, cell).some((next) => filled.get(next) === shape)) &&
    !hasFullSquare(cells);

  function place(open: ReadonlyMap<number, Option[]>): void {
    const possible = new Map([...open].map(([area, options]) => [area, options.filter(fits)]));
    // Everything filled has to stay connected through areas without a piece, also to those.
    const [start] = filled.keys();
    if (start !== undefined) {
      const reached = new Set([start]);
      const canPass = new Set([...possible.values()].flat().flatMap(({ cells }) => cells));
      for (const cell of reached) {
        for (const next of edgeNeighbours(size, cell)) {
          if (filled.has(next) || canPass.has(next)) reached.add(next);
        }
      }
      if ([...filled.keys()].some((cell) => !reached.has(cell))) return;
      for (const [area, options] of possible) {
        possible.set(area, options.filter(({ cells }) => reached.has(cells[0]!)));
      }
    }
    const next = [...possible].sort(([, a], [, b]) => a.length - b.length)[0];
    if (!next) {
      solutions.push([...filled.keys()].sort((a, b) => a - b));
      return;
    }
    const [area, options] = next;
    possible.delete(area);
    for (const { cells, shape } of options) {
      for (const cell of cells) filled.set(cell, shape);
      place(possible);
      for (const cell of cells) filled.delete(cell);
      if (solutions.length >= limit) return;
    }
  }

  const all = [...new Set(areas)];
  place(new Map(all.map((area) => [area, listOptions(board, area)])));
  return solutions;
}

/** A board divided at random, which usually has many solutions or none. */
function divide(size: number, areaCount: number, seed: string): Board {
  const rng = createRng(seed);
  const cells = Array.from({ length: size * size }, (_, cell) => cell);
  const areas: number[] = cells.map(() => -1);
  rng.shuffle([...cells]).slice(0, areaCount).forEach((cell, area) => (areas[cell] = area));
  while (areas.includes(-1)) {
    const cell = rng.pick(cells.filter((each) => areas[each] === -1));
    areas[cell] = areas[rng.pick(edgeNeighbours(size, cell))]!;
  }
  return { size, areas };
}

describe('pieces', () => {
  it('knows them in every direction', () => {
    const shapes = findPlaces(4).shapes;
    // On 4×4: eight ways to turn an L, with 6 places each, and so on.
    expect(shapes.filter((shape) => shape === 'L')).toHaveLength(48);
    expect(shapes.filter((shape) => shape === 'I')).toHaveLength(8);
    expect(shapes.filter((shape) => shape === 'T')).toHaveLength(24);
    expect(shapes.filter((shape) => shape === 'S')).toHaveLength(24);
  });

  it('agrees with the distances between the cells', () => {
    const board: Board = { size: 5, areas: new Array(25).fill(0) };
    const { cells, shapes } = findPlaces(5);
    const expected = listOptions(board, 0).map(({ cells, shape }) => `${cells.join()} ${shape}`);
    expect(cells.map((each, place) => `${each.join()} ${shapes[place]}`).sort()).toEqual(expected.sort());
  });

  it('recognises nothing else', () => {
    expect(findShape(4, [0, 1, 4, 5])).toBeNull();
    expect(findShape(4, [0, 1, 2])).toBeNull();
    expect(findShape(4, [0, 1, 2, 7])).toBeNull();
    expect(findShape(4, [2, 3, 4, 5])).toBeNull(); // The end of one row and the start of the next.
    expect(findShape(4, [0, 1, 2, 3])).toBe('I');
    expect(findShape(4, [1, 2, 4, 5])).toBe('S');
  });
});

describe('solve', () => {
  it('only finds what holds in every solution', { timeout: 120_000 }, () => {
    let [solvable, partly] = [0, 0];
    for (let index = 0; index < 1500; index++) {
      const size = 4 + (index % 3);
      const board = divide(size, size - 1 - (index % 2), `divide-${index}`);
      const solutions = findSolutions(board, Infinity);
      const known = solve(findPlaces(size), board.areas);
      if (solutions.length === 0) {
        // It doesn't have to notice, but a finished board would be wrong.
        expect(known?.includes(null) ?? true, `seed ${index}`).toBe(true);
        continue;
      }
      solvable++;
      if (known!.some((each) => each !== null)) partly++;
      known!.forEach((each, cell) => {
        if (each === null) return;
        for (const solution of solutions) {
          expect(solution.includes(cell), `cell ${cell} of seed ${index}`).toBe(each);
        }
      });
    }
    // Otherwise this would show nothing.
    expect(solvable).toBeGreaterThan(200);
    expect(partly).toBeGreaterThan(100);
  });

  it('reports areas without a solution', () => {
    // The first area has room for a square only.
    expect(solve(findPlaces(3), [0, 0, 1, 0, 0, 1, 1, 1, 1])).toBeNull();
  });
});

describe.each(lits.variants)('$id', ({ id, size }) => {
  it('gives puzzles with one solution that need no guesses', { timeout: 900_000 }, () => {
    for (let index = 0; index < count; index++) {
      const puzzle = lits.generate(id, `test-${index}`);
      const { areas, solution } = puzzle;
      const areaCount = Math.max(...areas) + 1;
      expect(areas).toHaveLength(size * size);
      for (let area = 0; area < areaCount; area++) {
        const cells = areas.flatMap((each, cell) => (each === area ? [cell] : []));
        expect(cells.length).toBeGreaterThanOrEqual(5);
        expect(cells.length).toBeLessThanOrEqual(12);
        expect(isConnected(size, cells)).toBe(true);
      }
      expect(isConnected(size, solution)).toBe(true);

      const places = findPlaces(size);
      const filled = areas.map((_, cell) => solution.includes(cell));
      expect(solve(places, areas)).toEqual(filled);
      // The rule that everything is connected is needed.
      expect(solve(places, areas, { connects: false })).toContain(null);

      expect(findSolutions(puzzle, 2), `test-${index}`).toEqual([solution]);
      const marks = filled.map((each): FillMark => (each ? 'filled' : 'empty'));
      expect(findPieces(puzzle, marks)).not.toContain(null);
    }
  });

  it('gives the same puzzle for the same seed only', () => {
    expect(lits.generate(id, 'a')).toEqual(lits.generate(id, 'a'));
    expect(lits.generate(id, 'a')).not.toEqual(lits.generate(id, 'b'));
  });

  it('never reports a broken rule in a part of the solution', () => {
    const rng = createRng('parts');
    for (let index = 0; index < 5; index++) {
      const puzzle = lits.generate(id, `test-${index}`);
      let state = lits.initialState(puzzle);
      for (const cell of rng.shuffle([...puzzle.solution])) {
        // Crosses don't matter, not even wrong ones.
        state = lits.applyMove(puzzle, state, { cells: [cell], mark: 'cross' });
        expect(lits.findConflicts!(puzzle, state)).toEqual([]);
        state = lits.applyMove(puzzle, state, { cells: [cell], mark: 'filled' });
        expect(lits.findConflicts!(puzzle, state)).toEqual([]);
        for (const other of ruledOutCells(puzzle, state.marks)) {
          expect(puzzle.solution).not.toContain(other);
        }
      }
      expect(lits.isComplete(puzzle, state)).toBe(true);
    }
  });
});

it('never changes what a seed gives', () => {
  // If this fails on purpose, increase the generator version.
  for (const { id } of lits.variants) expect(lits.generate(id, 'k7f-4xp')).toMatchSnapshot();
});

describe('playing', () => {
  // The two columns on the left, the two on the right, and the one in the middle.
  const puzzle: LitsPuzzle = {
    size: 5,
    areas: Array.from({ length: 25 }, (_, cell) => [0, 0, 1, 2, 2][cell % 5]!),
    solution: [],
  };
  /** From rows where # is filled, x is a cross and . is empty. */
  const draw = (...rows: string[]): FillState => ({
    marks: [...rows.join('')].map((each) => (each === '#' ? 'filled' : each === 'x' ? 'cross' : 'empty')),
  });
  const conflicts = (...rows: string[]) =>
    lits.findConflicts!(puzzle, draw(...rows)).map((each) => ('cell' in each ? each.cell : null));

  it('recognises pieces in their areas', () => {
    const { marks } = draw('#.#..', '#.#..', '##...', '...##', '...##');
    expect(findPieces(puzzle, marks)).toEqual([{ shape: 'L', cells: [0, 5, 10, 11] }, null, null]);
  });

  it('crosses out the rest of full areas and the last cell of squares', () => {
    const { marks } = draw('#....', '#..#.', '##.##', '.....', '.....');
    // The first area is full. The square on the right needs one more, as does one in the middle.
    expect([...ruledOutCells(puzzle, marks)]).toEqual([1, 6, 9, 15, 16, 20, 21]);
    expect([...ruledOutCells(puzzle, draw('.....', '.###.', '.##.x', '.....', '.....').marks)]).toEqual([13]);
  });

  it('stops a stroke when its area is full', () => {
    const { marks } = lits.initialState(puzzle);
    const rules = {
      ruledOut: (from: readonly FillMark[]) => ruledOutCells(puzzle, from),
      canReach: (start: number, cell: number) => puzzle.areas[start] === puzzle.areas[cell],
      crossesFirst: false,
    };
    const stroke = extendStroke(marks, startStroke(marks, 2, rules), 2, [7, 8, 12, 17, 22], rules);
    expect(stroke).toEqual({ cells: [2, 7, 12, 17], mark: 'filled' });
  });

  it('points out full squares, also across areas', () => {
    expect(conflicts('.##..', '.##..', '..#..', '.....', '.....')).toEqual([1, 2, 6, 7]);
    expect(conflicts('.##..', '.#x..', '..#..', '.....', '.....')).toEqual([]);
  });

  it('points out areas with too much in them, or with four cells that are no piece', () => {
    expect(conflicts('..#..', '..#..', '..#..', '..#..', '..#..')).toEqual([2, 7, 12, 17, 22]);
    expect(conflicts('#....', '#....', '.....', '#....', '#....')).toEqual([0, 5, 15, 20]);
    expect(conflicts('#....', '#....', '.....', '#....', '.....')).toEqual([]);
  });

  it('points out equal pieces that touch along an edge', () => {
    const halves: LitsPuzzle = { ...puzzle, areas: puzzle.areas.map((_, cell) => (cell % 5 < 2 ? 0 : 1)) };
    const find = (...rows: string[]) =>
      lits.findConflicts!(halves, draw(...rows)).map((each) => ('cell' in each ? each.cell : null));
    expect(find('#....', '#....', '###..', '..###', '.....')).toEqual([0, 5, 10, 11, 12, 17, 18, 19]);
    // At a corner only, and different ones.
    expect(find('#....', '#....', '##...', '..#..', '..###')).toEqual([]);
    expect(find('#....', '#....', '###..', '..##.', '..#..')).toEqual([]);
  });

  it('reports wrong filled cells and wrong crosses only when asked', () => {
    const solved: LitsPuzzle = { ...puzzle, solution: [2, 7, 12, 17] };
    expect(lits.findMistakes(solved, draw('..x..', '..#..', '.x#..', '...#.', '.....'))).toEqual([
      { cell: 2 },
      { cell: 18 },
    ]);
  });
});
