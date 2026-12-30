import { describe, expect, it } from 'vitest';
import { bridges, type BridgesPuzzle, type Island, type Layout } from '../src/puzzles/bridges';
import { countBridges, findCrossings, findLinks } from '../src/puzzles/bridges/links';
import { findInTheWay, isSplit, nextBridges } from '../src/puzzles/bridges/play';
import { isSolved, solveByIslands } from '../src/puzzles/bridges/solve';
import { findTouched } from '../src/puzzles/bridges/ui/touch';
import { createRng } from '../src/puzzles/random';

const count = Number(process.env['PUZZLES_PER_VARIANT'] ?? 30);

/**
 * Every solution, found by trying all numbers of bridges, up to a limit. It only gets the
 * islands and shares no code with the solver. Each solution lists the joined cells.
 */
function findSolutions(size: number, islands: readonly Island[], limit = Infinity): string[][] {
  const left = new Map(islands.map(({ cell, number }) => [cell, number]));
  const pairs = islands.flatMap(({ cell }) => {
    const found: { from: number; to: number; water: number[] }[] = [];
    for (const step of [1, size]) {
      const water: number[] = [];
      for (let to = cell + step; to < size * size; to += step) {
        if (step === 1 && to % size === 0) break;
        if (left.has(to)) {
          found.push({ from: cell, to, water });
          break;
        }
        water.push(to);
      }
    }
    return found;
  });
  /** How many bridges an island can still get from the pairs that come later. */
  const roomAfter = (index: number, cell: number) =>
    2 * pairs.slice(index).filter(({ from, to }) => from === cell || to === cell).length;

  const solutions: string[][] = [];
  const crossed = new Set<number>();
  const chosen: { from: number; to: number; count: number }[] = [];

  function isConnected(): boolean {
    const group = new Map(islands.map(({ cell }) => [cell, cell]));
    for (const { from, to } of chosen) {
      const [a, b] = [group.get(from)!, group.get(to)!];
      for (const [cell, own] of group) if (own === a) group.set(cell, b);
    }
    return new Set(group.values()).size === 1;
  }

  function tryPair(index: number): void {
    if (solutions.length >= limit) return;
    const pair = pairs[index];
    if (!pair) {
      if ([...left.values()].every((each) => each === 0) && isConnected()) {
        solutions.push(chosen.map((each) => `${each.from}-${each.to}:${each.count}`));
      }
      return;
    }
    const { from, to, water } = pair;
    const ends = [from, to];
    for (let bridges = 0; bridges <= 2; bridges++) {
      if (bridges > 0 && water.some((cell) => crossed.has(cell))) break;
      if (ends.some((end) => left.get(end)! < bridges)) break;
      if (ends.some((end) => left.get(end)! - bridges > roomAfter(index + 1, end))) continue;
      for (const end of ends) left.set(end, left.get(end)! - bridges);
      if (bridges > 0) {
        for (const cell of water) crossed.add(cell);
        chosen.push({ from, to, count: bridges });
      }
      tryPair(index + 1);
      if (bridges > 0) {
        for (const cell of water) crossed.delete(cell);
        chosen.pop();
      }
      for (const end of ends) left.set(end, left.get(end)! + bridges);
    }
  }
  tryPair(0);
  return solutions;
}

/** In the same form as `findSolutions`. */
const listBridges = ({ links }: Layout, counts: readonly number[]) =>
  links.flatMap(({ from, to }, link) => (counts[link] ? [`${from}-${to}:${counts[link]}`] : []));

/** The islands of a puzzle with other numbers, which often have several solutions. */
function changeNumbers(seed: string): Layout {
  const { size, islands, links, solution } = bridges.generate('7x7', seed);
  const rng = createRng(seed);
  const counts = solution.map((each) => (each > 0 ? 1 + rng.int(2) : 0));
  const changed = islands.map(({ cell }) => ({ cell, number: countBridges(links, counts, cell) }));
  return { size, islands: changed, links };
}

describe('solveByIslands', () => {
  it('never rules out a solution, compared to trying everything', () => {
    let [several, single] = [0, 0];
    for (let index = 0; index < 300; index++) {
      const layout = changeNumbers(`layout-${index}`);
      const solutions = findSolutions(layout.size, layout.islands);
      for (const connects of [true, false]) {
        const ranges = solveByIslands(layout, connects)!;
        for (const solution of solutions) {
          layout.links.forEach(({ from, to }, link) => {
            const found = solution.find((each) => each.startsWith(`${from}-${to}:`));
            const bridges = Number(found?.split(':')[1] ?? 0);
            expect(bridges).toBeGreaterThanOrEqual(ranges[link]!.least);
            expect(bridges).toBeLessThanOrEqual(ranges[link]!.most);
          });
        }
        if (isSolved(ranges)) expect(solutions.length).toBeLessThanOrEqual(1);
      }
      if (solutions.length > 1) several++;
      if (solutions.length === 1) single++;
    }
    // Otherwise the boards would show little.
    expect(several).toBeGreaterThan(20);
    expect(single).toBeGreaterThan(20);
  });

  it('reports numbers that cannot be met', () => {
    const islands = [{ cell: 0, number: 1 }, { cell: 2, number: 2 }];
    expect(solveByIslands({ size: 3, islands, links: findLinks(3, [0, 2]) })).toBeNull();
  });
});

describe.each(bridges.variants)('$id', ({ id, size }) => {
  it('gives puzzles with one solution that need no guesses', () => {
    for (let index = 0; index < count; index++) {
      const puzzle = bridges.generate(id, `test-${index}`);
      const expected = puzzle.solution.map((each) => ({ least: each, most: each }));
      expect(solveByIslands(puzzle)).toEqual(expected);
      // The connection has to matter.
      expect(isSolved(solveByIslands(puzzle, false))).toBe(false);
      expect(findSolutions(size, puzzle.islands, 2)).toEqual([listBridges(puzzle, puzzle.solution)]);
    }
  });

  it('spreads the islands out without letting any touch', () => {
    for (let index = 0; index < count; index++) {
      const { islands } = bridges.generate(id, `test-${index}`);
      const all = new Set(islands.map(({ cell }) => cell));
      const rows = [...all].map((cell) => Math.floor(cell / size));
      const columns = [...all].map((cell) => cell % size);
      for (const lines of [rows, columns]) {
        expect([Math.min(...lines), Math.max(...lines)]).toEqual([0, size - 1]);
      }
      for (const cell of all) {
        expect(all.has(cell + size)).toBe(false);
        expect(all.has(cell + 1) && cell % size < size - 1).toBe(false);
      }
    }
  });

  it('gives the same puzzle for the same seed only', () => {
    expect(bridges.generate(id, 'a')).toEqual(bridges.generate(id, 'a'));
    expect(bridges.generate(id, 'a')).not.toEqual(bridges.generate(id, 'b'));
  });
});

it('never changes what a seed gives', () => {
  // If this fails on purpose, increase the generator version.
  const { islands, solution } = bridges.generate('7x7', 'k7f-4xp');
  const numbers = islands.map(({ cell, number }) => `${cell}:${number}`).join(' ');
  expect({ numbers, solution: solution.join('') }).toMatchSnapshot();
});

/** A puzzle from its islands and solution. */
function createPuzzle(size: number, cells: number[], solution: number[]): BridgesPuzzle {
  const links = findLinks(size, cells);
  const islands = cells.map((cell) => ({ cell, number: countBridges(links, solution, cell) }));
  return { size, islands, links, solution };
}

// 1 at the top is joined to 3 on its right. The link down from it crosses the middle row.
// · · 1 - 3
// · · · · "
// 2 - - - 3
// | · · · ·
// 3 = 2 · ·
const puzzle = createPuzzle(5, [2, 4, 10, 14, 20, 22], [1, 0, 2, 1, 1, 2]);
const [top, down, right, middle] = [0, 1, 2, 3];

describe('playing', () => {
  const start = bridges.initialState(puzzle);
  const build = (link: number, number: number, state = start) =>
    bridges.applyMove(puzzle, state, { links: [link], bridges: number });

  it('knows which islands can be joined', () => {
    expect(puzzle.links.map(({ from, to }) => [from, to])).toEqual([
      [2, 4], [2, 22], [4, 14], [10, 14], [10, 20], [20, 22],
    ]);
    expect(findCrossings(5, puzzle.links)).toEqual([[], [middle], [], [down], [], []]);
  });

  it('returns the same state when nothing changes', () => {
    const next = build(top, 1);
    expect(build(top, 1, next)).toBe(next);
    expect(build(down, 0, next)).toBe(next);
    expect(start.bridges).toEqual([0, 0, 0, 0, 0, 0]);
  });

  it('never lets bridges cross', () => {
    const next = build(down, 1);
    expect(findInTheWay(puzzle, next, middle)).toEqual([down]);
    expect(build(middle, 1, next)).toBe(next);
    expect(build(middle, 1, build(down, 0, next)).bridges[middle]).toBe(1);
  });

  it('goes from none to two and back, or to one if an island needs no more', () => {
    const cycle = (link: number) =>
      [0, 1, 2].map((number) => nextBridges(puzzle, { bridges: start.bridges.with(link, number) }, link));
    expect(cycle(right)).toEqual([1, 2, 0]);
    expect(cycle(top)).toEqual([1, 0, 0]);
  });

  it('is complete with exactly the bridges of the solution, and can be cleared', () => {
    const almost = { bridges: puzzle.solution.with(right, 1) };
    expect(bridges.isComplete(puzzle, almost)).toBe(false);
    const done = build(right, 2, almost);
    expect(bridges.isComplete(puzzle, done)).toBe(true);
    const cleared = bridges.applyMove(puzzle, done, { links: [...puzzle.links.keys()], bridges: 0 });
    expect(cleared).toEqual(start);
  });

  it('reports only links with too many bridges', () => {
    const state = build(middle, 2, build(right, 1));
    expect(bridges.findMistakes(puzzle, state)).toEqual([{ link: middle }]);
    expect(bridges.findMistakes(puzzle, start)).toEqual([]);
  });

  it('notices when only the connection is missing', () => {
    // Four 2s in a square, which could also be joined as two pairs.
    const square = createPuzzle(3, [0, 2, 6, 8], [1, 1, 1, 1]);
    expect(isSplit(square, { bridges: [2, 0, 0, 2] })).toBe(true);
    expect(isSplit(square, { bridges: [2, 0, 0, 1] })).toBe(false);
    expect(isSplit(square, { bridges: [1, 1, 1, 1] })).toBe(false);
    expect(isSolved(solveByIslands(square, false))).toBe(false);
    expect(isSolved(solveByIslands(square))).toBe(true);
  });
});

describe('findTouched', () => {
  const start = bridges.initialState(puzzle);
  const touch = (from: [number, number], to = from, state = start) =>
    findTouched(puzzle, state, { x: from[0], y: from[1] }, { x: to[0], y: to[1] });

  it('follows a drag from an island, also when it starts beside it or ends early', () => {
    expect(touch([4.5, 0.5], [4.5, 1.2])).toBe(right);
    expect(touch([4.5, 0.5], [1, 0.9])).toBe(top);
    expect(touch([4.1, 0.9], [4.1, 4.5])).toBe(right);
    expect(touch([4.5, 0.5], [4.5, 0])).toBeNull(); // Nothing lies that way.
  });

  it('takes a tap to the nearest gap, but not on an island or far from any', () => {
    expect(touch([4.1, 1.5])).toBe(right);
    expect(touch([1.5, 2.9])).toBe(middle);
    expect(touch([4.5, 0.6])).toBeNull();
    expect(touch([3.5, 4.5])).toBeNull();
  });

  it('prefers bridges where two gaps cross, and leaves blocked ones for last', () => {
    const across = { bridges: start.bridges.with(middle, 1) };
    const upright = { bridges: start.bridges.with(down, 1) };
    expect(touch([2.6, 2.5], undefined, across)).toBe(middle);
    expect(touch([2.5, 2.6], undefined, upright)).toBe(down);
    // Away from the crossing, touching the blocked one shows what is in its way.
    expect(touch([2.5, 1.5], undefined, across)).toBe(down);
  });

  it('takes a drag that starts in a gap to be about that gap, unless it leaves it', () => {
    expect(touch([1.5, 2.5], [3, 2.6])).toBe(middle);
    expect(touch([1.5, 2.5], [1.5, 4])).toBeNull();
    expect(touch([4.5, 0.5], [4.6, 0.6])).toBeNull(); // Back where it started.
  });
});
