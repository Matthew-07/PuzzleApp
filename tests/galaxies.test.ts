import { describe, expect, it } from 'vitest';
import { isConnected } from '../src/puzzles/cells';
import { cellsOfEdge, countEdges, edgesOfCell } from '../src/puzzles/edges';
import type { FillMark } from '../src/puzzles/filling';
import { galaxies, type Dot, type GalaxiesPuzzle } from '../src/puzzles/galaxies';
import {
  cellsAtDot,
  findOpenEdges,
  oppositeCell,
  oppositeEdge,
} from '../src/puzzles/galaxies/dots';
import {
  addOpposites,
  findCertain,
  findImplied,
  findJoined,
  findRegions,
  hasLooseBorders,
  isGalaxy,
  pickColours,
  type Board,
} from '../src/puzzles/galaxies/play';
import { solve } from '../src/puzzles/galaxies/solve';
import { createRng } from '../src/puzzles/random';
import { findDivisions } from './count-galaxies';

const count = Number(process.env['PUZZLES_PER_VARIANT'] ?? 30);
const sorted = (numbers: readonly number[]) => [...numbers].sort((a, b) => a - b);

/** The cells of each dot's galaxy, from the borders of the solution. */
function findGalaxies(puzzle: GalaxiesPuzzle): number[][] {
  const { marks } = galaxies.initialState(puzzle);
  for (const edge of puzzle.solution) marks[edge] = 'filled';
  const regions = findRegions(puzzle, marks);
  return puzzle.dots.map((_, dot) => regions.find(({ dots }) => dots.includes(dot))!.cells);
}

/**
 * The middles of random rectangles that cover a board, so that there is a solution and often
 * several. Moving one of the dots mostly leaves none.
 */
function placeDots(size: number, seed: string, isMoved: boolean): Dot[] {
  const rng = createRng(seed);
  const free = new Set(Array.from({ length: size * size }, (_, cell) => cell));
  const dots: Dot[] = [];
  for (const cell of free) {
    const [left, top] = [cell % size, Math.floor(cell / size)];
    const rectangles: number[][] = [];
    for (let height = 1; top + height <= size; height++) {
      for (let width = 1; left + width <= size; width++) {
        const cells = Array.from(
          { length: width * height },
          (_, each) => cell + (each % width) + size * Math.floor(each / width),
        );
        if (cells.every((each) => free.has(each))) rectangles.push(cells);
      }
    }
    // Mostly larger ones, as single cells give everything away.
    const cells = rng.pick(rectangles.slice(rectangles.length >> 1));
    for (const each of cells) free.delete(each);
    const last = cells.at(-1)!;
    dots.push({ x: left + (last % size) + 1, y: top + Math.floor(last / size) + 1 });
  }
  if (!isMoved) return dots;
  const moved = { x: 1 + rng.int(2 * size - 1), y: 1 + rng.int(2 * size - 1) };
  const others = dots.slice(1).filter((dot) => {
    const cells = cellsAtDot(size, dot);
    return !cellsAtDot(size, moved).some((cell) => cells.includes(cell));
  });
  return [moved, ...others];
}

describe('dots', () => {
  it('know the cells they are on', () => {
    expect(cellsAtDot(3, { x: 3, y: 3 })).toEqual([4]);
    expect(cellsAtDot(3, { x: 2, y: 1 })).toEqual([0, 1]);
    expect(cellsAtDot(3, { x: 5, y: 4 })).toEqual([5, 8]);
    expect(cellsAtDot(3, { x: 2, y: 2 })).toEqual([0, 1, 3, 4]);
  });

  it('turn cells and edges upside down', () => {
    expect(oppositeCell(3, { x: 3, y: 3 }, 0)).toBe(8);
    expect(oppositeCell(3, { x: 2, y: 2 }, 1)).toBe(3);
    expect(oppositeCell(3, { x: 1, y: 1 }, 4)).toBeNull();
    for (const dot of [{ x: 5, y: 5 }, { x: 4, y: 7 }, { x: 6, y: 4 }]) {
      for (let edge = 0; edge < countEdges(5); edge++) {
        const opposite = oppositeEdge(5, dot, edge);
        if (opposite === null) continue;
        expect(oppositeEdge(5, dot, opposite)).toBe(edge);
        // The cells beside it are those opposite the ones beside the edge.
        const turned = cellsOfEdge(5, edge).map((cell) => cell !== null && oppositeCell(5, dot, cell));
        for (const cell of turned) {
          if (typeof cell === 'number') expect(cellsOfEdge(5, opposite)).toContain(cell);
        }
      }
    }
  });

  it('leave no borders through them or outside', () => {
    const open = findOpenEdges(2, [{ x: 2, y: 1 }]);
    expect(sorted([...open])).toEqual([2, 3, 10]);
    expect(findOpenEdges(2, [{ x: 2, y: 2 }]).size).toBe(0);
  });
});

describe('solve', () => {
  it('never rules out a solution, compared to trying everything', () => {
    let [several, single, missing, finished] = [0, 0, 0, 0];
    for (let index = 0; index < 4000; index++) {
      const size = 4 + (index % 4);
      const dots = placeDots(size, `dots-${index}`, index % 2 === 1);
      const divisions = findDivisions(size, dots, 500);
      const owners = solve(size, dots);
      if (divisions.length === 0) missing++;
      if (divisions.length === 1) single++;
      if (divisions.length > 1) several++;
      if (!owners) {
        expect(divisions).toEqual([]);
        continue;
      }
      for (const division of divisions) {
        owners.forEach((owner, cell) => {
          if (owner !== null) expect(division[owner]).toContain(cell);
        });
      }
      if (owners.includes(null)) continue;
      expect(divisions).toHaveLength(1);
      finished++;
    }
    // Otherwise the boards would show little.
    for (const each of [several, single, missing, finished]) expect(each).toBeGreaterThan(40);
  });
});

describe.each(galaxies.variants)('$id', ({ id, size }) => {
  it('gives puzzles with one solution that need no guesses', () => {
    for (let index = 0; index < count; index++) {
      const puzzle = galaxies.generate(id, `test-${index}`);
      const owners = solve(size, puzzle.dots)!;
      expect(owners).not.toContain(null);
      const cells = puzzle.dots.map((_, dot) =>
        owners.flatMap((owner, cell) => (owner === dot ? [cell] : [])),
      );
      expect(cells).toEqual(findGalaxies(puzzle));
      expect(findDivisions(size, puzzle.dots, 2)).toEqual([cells]);
    }
  });

  it('gives galaxies in one piece that look the same upside down', () => {
    for (let index = 0; index < count; index++) {
      const puzzle = galaxies.generate(id, `test-${index}`);
      const all = findGalaxies(puzzle);
      expect(sorted(all.flat())).toEqual(Array.from({ length: size * size }, (_, cell) => cell));
      for (const [dot, cells] of all.entries()) {
        expect(isConnected(size, cells)).toBe(true);
        const turned = cells.map((cell) => oppositeCell(size, puzzle.dots[dot]!, cell)!);
        expect(sorted(turned)).toEqual(cells);
      }
      const colours = pickColours(puzzle);
      const colourOf = (cell: number | null) => colours[all.findIndex((cells) => cells.includes(cell!))];
      for (const edge of puzzle.solution) {
        const [a, b] = cellsOfEdge(size, edge);
        expect(colourOf(a)).not.toBe(colourOf(b));
      }
    }
  });

  it('gives large galaxies, with few single cells', () => {
    const sizes = Array.from({ length: count }, (_, index) =>
      findGalaxies(galaxies.generate(id, `test-${index}`)).map((cells) => cells.length),
    ).flat();
    expect(sizes.reduce((sum, each) => sum + each, 0) / sizes.length).toBeGreaterThan(4.5);
    expect(sizes.filter((each) => each === 1).length / sizes.length).toBeLessThan(0.15);
  });

  it('gives the same puzzle for the same seed only', () => {
    expect(galaxies.generate(id, 'a')).toEqual(galaxies.generate(id, 'a'));
    expect(galaxies.generate(id, 'a')).not.toEqual(galaxies.generate(id, 'b'));
  });
});

it('never changes what a seed gives', () => {
  // If this fails on purpose, increase the generator version.
  const { dots, solution } = galaxies.generate('7x7', 'k7f-4xp');
  expect({
    dots: dots.map(({ x, y }) => `${x},${y}`).join(' '),
    solution: solution.join(' '),
  }).toMatchSnapshot();
});

// a a b    The dots are between the two a, on the only b, and in the middle of the c in the
// c c c    second row and the d in the last.
// d d d
const puzzle: GalaxiesPuzzle = {
  size: 3,
  dots: [{ x: 2, y: 1 }, { x: 5, y: 1 }, { x: 3, y: 3 }, { x: 3, y: 5 }],
  solution: sorted([edgesOfCell(3, 1)[1], 3, 4, 5, 6, 7, 8]),
};

describe('playing', () => {
  const start = galaxies.initialState(puzzle);
  const mark = (edges: number[], as: FillMark, state = start) =>
    galaxies.applyMove(puzzle, state, { edges, mark: as });
  const conflicts = (state: typeof start) => galaxies.findConflicts!(puzzle, state);
  const right = (cell: number) => edgesOfCell(3, cell)[1];

  it('has one solution, which completes it', () => {
    expect(findDivisions(3, puzzle.dots)).toHaveLength(1);
    const done = mark(puzzle.solution, 'filled');
    expect(galaxies.isComplete(puzzle, done)).toBe(true);
    expect(findRegions(puzzle, done.marks).every((region) => isGalaxy(puzzle, region))).toBe(true);
  });

  it('notices when only borders inside a galaxy are too many', () => {
    const done = mark(puzzle.solution, 'filled');
    expect(hasLooseBorders(puzzle, done)).toBe(false);
    expect(hasLooseBorders(puzzle, mark(puzzle.solution.slice(1), 'filled'))).toBe(false);
    // The two halves of a 2×2 galaxy are still joined on the other side of a border.
    const square: GalaxiesPuzzle = { size: 2, dots: [{ x: 2, y: 2 }], solution: [] };
    const extra = galaxies.applyMove(square, galaxies.initialState(square), { edges: [2], mark: 'filled' });
    expect(hasLooseBorders(square, extra)).toBe(true);
  });

  it('points out cells cut off from every dot, or from those opposite them', () => {
    expect(conflicts(start)).toEqual([]);
    // Cuts off the first cell of the second row, which has no dot.
    const alone = mark([3, 6, right(3)], 'filled');
    expect(conflicts(alone)).toEqual([{ cell: 3 }]);
    // The last two rows without their first cells, around the dots of both: not finished.
    const several = mark([3, 4, 5], 'filled');
    expect(conflicts(several)).toEqual([]);
    // Gives the last row the cell above its end.
    const uneven = mark([5, 6, 7, right(4)], 'filled');
    expect(conflicts(uneven)).toEqual([{ cell: 5 }]);
  });

  it('never points out anything in a part of the solution', () => {
    for (let index = 0; index < 60; index++) {
      const { id } = galaxies.variants[index % 3]!;
      const random = galaxies.generate(id, `part-${index}`);
      const rng = createRng(`part-${index}`);
      const share = rng.int(101);
      const lines = random.solution.filter(() => rng.int(100) < share);
      for (const edges of [lines, random.solution]) {
        const state = galaxies.applyMove(random, galaxies.initialState(random), { edges, mark: 'filled' });
        expect(galaxies.findConflicts!(random, state)).toEqual([]);
        expect(hasLooseBorders(random, state)).toBe(false);
      }
    }
  });

  it('knows which cells crosses join', () => {
    const groups = findJoined(puzzle, mark([right(3)], 'cross').marks);
    expect(groups.find(({ dots }) => dots.includes(2))!.cells).toEqual([3, 4]);
    expect(groups.find(({ dots }) => dots.includes(0))!.cells).toEqual([0, 1]);
  });

  it('adds the opposite edge beside cells that are known to belong to a dot', () => {
    const add = (edge: number, as: FillMark, state = start) =>
      sorted(addOpposites(puzzle, state.marks, { edges: [edge], mark: as }).edges);
    // To the right and left of the dot in the middle.
    expect(add(right(4), 'cross')).toEqual([right(3), right(4)]);
    expect(add(right(4), 'filled')).toEqual([right(3), right(4)]);
    // The opposite edge is on the outside of the board.
    expect(add(3, 'filled')).toEqual([3]);
    // Nothing is known about the cells on either side.
    expect(add(6, 'filled')).toEqual([6]);
    // Once a cross joins the cell to a dot, more is known.
    const joined = mark([right(3), right(4)], 'cross');
    expect(add(6, 'filled', joined)).toEqual([5, 6]);
    // It goes through the same marks together, but keeps another mark of the player.
    const both = mark([right(3), right(4)], 'filled');
    expect(add(right(4), 'cross', both)).toEqual([right(3), right(4)]);
    const other = mark([right(3)], 'cross');
    expect(add(right(4), 'filled', other)).toEqual([right(4)]);
  });

  it('mirrors the outside of the board and borders beside cells that belong to a dot', () => {
    const implied = (state = start) => sorted([...findImplied(puzzle, state.marks).keys()]);
    // Below the pair at the top, on both sides of the single cell, and above the last row's middle.
    expect(implied()).toEqual(sorted([right(1), 3, 4, 5, 7]));
    // Joining the first cell of the last row to its dot brings the borders above the whole row.
    const joined = mark([edgesOfCell(3, 7)[3], right(7)], 'cross');
    expect(implied(joined)).toEqual(sorted([right(1), 3, 4, 5, 6, 7, 8]));
    // Marks of the player stay as they are.
    expect(implied(mark([3], 'cross'))).not.toContain(3);
    expect(implied(mark(puzzle.solution, 'filled'))).toEqual([]);
  });

  it('knows whose a cell is once borders and other galaxies leave it one way out', () => {
    // A dot in the middle of each end of the second row, and one in the middle of the board.
    const row: Board = { size: 5, dots: [{ x: 5, y: 5 }, { x: 1, y: 5 }, { x: 9, y: 5 }] };
    const edge = (cell: number, side: 0 | 1 | 2 | 3) => edgesOfCell(5, cell)[side];
    const draw = (borders: number[], crosses: number[] = []) => {
      const marks = new Array<FillMark>(countEdges(5)).fill('empty');
      for (const each of borders) marks[each] = 'filled';
      for (const each of crosses) marks[each] = 'cross';
      return marks;
    };
    expect(findCertain(row, draw([]))[11]).toBeNull();
    // The cell to the left of the middle can only go on to the right, and so can its opposite.
    const closed = [edge(11, 0), edge(11, 2), edge(11, 3)];
    const owners = findCertain(row, draw(closed));
    expect([owners[11], owners[13], owners[6]]).toEqual([0, 0, null]);
    expect(findImplied(row, draw(closed))).toEqual(
      new Map([edge(13, 0), edge(13, 1), edge(13, 2)].map((each) => [each, 'filled'])),
    );
    // One side less, and it could belong to another dot.
    expect(findImplied(row, draw(closed.slice(1))).has(edge(13, 2))).toBe(false);
    // Two cells that a cross joins, which only then turn out to belong to the middle.
    const pair = [edge(6, 0), edge(6, 1), edge(6, 3), edge(11, 3)];
    const open = findImplied(row, draw(pair, [edge(11, 0)]));
    expect([edge(13, 2), edge(18, 2)].some((each) => open.has(each))).toBe(false);
    const both = findImplied(row, draw([...pair, edge(11, 2)], [edge(11, 0)]));
    expect(both.get(edge(13, 2))).toBe('cross');
    expect(both.get(edge(18, 2))).toBe('filled');
  });

  it('mirrors crosses that were there before the cell was known to belong to a dot', () => {
    // Dots in the middle and above it at the top. Everything else could belong to either.
    const board: Board = { size: 5, dots: [{ x: 5, y: 5 }, { x: 5, y: 1 }] };
    const marks = new Array<FillMark>(countEdges(5)).fill('empty');
    const opposite = edgesOfCell(5, 18)[0];
    marks[edgesOfCell(5, 6)[2]] = 'cross';
    expect(findImplied(board, marks).has(opposite)).toBe(false);
    marks[edgesOfCell(5, 11)[1]] = 'cross';
    expect(findImplied(board, marks).get(opposite)).toBe('cross');
  });

  it('draws nothing more in a part that is already wrong', () => {
    // The dot of the last row with the cell above its end, cut off from everything else.
    const uneven = mark([5, 6, 7, right(4)], 'filled');
    const own = findCertain(puzzle, uneven.marks);
    expect(own[5]).toBeNull();
  });

  it('only mirrors to what the solution has too', () => {
    let [found, atStart] = [0, 0];
    for (let index = 0; index < 60; index++) {
      const { id } = galaxies.variants[index % 3]!;
      const random = galaxies.generate(id, `implied-${index}`);
      const rng = createRng(`implied-${index}`);
      const borders = new Set(random.solution);
      const open = rng.shuffle([...findOpenEdges(random.size, random.dots)]);
      let state = galaxies.initialState(random);
      atStart += findImplied(random, state.marks).size;
      for (const share of [0, 0.2, 0.5, 1]) {
        for (const edge of open.slice(0, Math.round(share * open.length))) {
          const as = borders.has(edge) ? 'filled' : 'cross';
          state = galaxies.applyMove(random, state, { edges: [edge], mark: as });
        }
        for (const [edge, as] of findImplied(random, state.marks)) {
          expect(as).toBe(borders.has(edge) ? 'filled' : 'cross');
          found++;
        }
      }
      expect(findImplied(random, state.marks).size).toBe(0);
    }
    expect(atStart).toBeGreaterThan(60);
    expect(found).toBeGreaterThan(atStart * 2);
  });

  it('only adds what the solution has too', () => {
    let added = 0;
    for (let index = 0; index < 60; index++) {
      const { id } = galaxies.variants[index % 3]!;
      const random = galaxies.generate(id, `opposite-${index}`);
      const rng = createRng(`opposite-${index}`);
      const borders = new Set(random.solution);
      let state = galaxies.initialState(random);
      for (const edge of rng.shuffle([...findOpenEdges(random.size, random.dots)])) {
        if (state.marks[edge] !== 'empty') continue;
        const as = borders.has(edge) ? 'filled' : 'cross';
        const move = addOpposites(random, state.marks, { edges: [edge], mark: as });
        added += move.edges.length - 1;
        for (const each of move.edges) expect(borders.has(each)).toBe(as === 'filled');
        state = galaxies.applyMove(random, state, move);
      }
      expect(galaxies.isComplete(random, state)).toBe(true);
    }
    expect(added).toBeGreaterThan(1000);
  });
});
