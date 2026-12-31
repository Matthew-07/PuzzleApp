import { describe, expect, it } from 'vitest';
import { createRng } from '../src/puzzles/random';
import {
  clueLimits,
  countSeen,
  findClues,
  findSightlines,
  fitClues,
} from '../src/puzzles/skyscrapers/clues';
import {
  findUsedClues,
  findWrongClues,
  judgeClues,
  markClue,
} from '../src/puzzles/skyscrapers/play';
import type { SkyscrapersPuzzle, SkyscrapersState } from '../src/puzzles/skyscrapers/types';
import { findSkyscrapers } from './count-skyscrapers';

/** Digits as one text, with a dot for an empty cell or a missing clue. */
const read = (text: string) =>
  [...text.replaceAll(' ', '')].map((each) => (each === '.' ? null : Number(each)));

const solution = read('1432 2341 3214 4123') as number[];
/** Left and right of each row, then top and bottom of each column. */
const clues = read('23 32 21 12 41 14 22 22') as number[];
const puzzle: SkyscrapersPuzzle = { size: 4, solution, clues };
const stateWith = (values: string, done: number[] = []): SkyscrapersState => ({
  values: read(values),
  notes: Array.from({ length: 16 }, () => []),
  done,
});

/** Random boards with some of their clues. Most have several solutions. */
function randomClues(size: number, seed: string): (number | null)[] {
  const rng = createRng(seed);
  const orders = Array.from({ length: size }, (_, row) =>
    Array.from({ length: size }, (_, column) => ((row + column) % size) + 1),
  );
  const [rows, columns, heights] = [0, 1, 2].map(() => rng.shuffle([...orders.keys()]));
  const board = rows!.flatMap((row) =>
    columns!.map((column) => heights![orders[row]![column]! - 1]! + 1),
  );
  const share = 20 + rng.int(60);
  return findClues(size, board).map((clue) => (rng.int(100) < share ? clue : null));
}

describe('clues', () => {
  it('counts buildings that stand out above those in front', () => {
    expect(countSeen([1, 2, 3, 4])).toBe(4);
    expect(countSeen([4, 3, 2, 1])).toBe(1);
    expect(countSeen([2, 1, 4, 3])).toBe(2);
  });

  it('go around the board as described', () => {
    expect(findSightlines(3)).toEqual([
      [0, 1, 2], [2, 1, 0], [3, 4, 5], [5, 4, 3], [6, 7, 8], [8, 7, 6],
      [0, 3, 6], [6, 3, 0], [1, 4, 7], [7, 4, 1], [2, 5, 8], [8, 5, 2],
    ]);
    expect(findClues(4, solution)).toEqual(clues);
  });
});

/** What is left of the first row, seen from the left, starting with these heights. */
function narrowRow(
  deduce: typeof fitClues,
  clue: number,
  heights: string[],
): { row: string[]; hasChanged: boolean } {
  const size = heights.length;
  const candidates = new Uint16Array(size * size).fill((1 << size) - 1);
  heights.forEach((each, cell) => {
    candidates[cell] = [...each].reduce((bits, height) => bits | (1 << (Number(height) - 1)), 0);
  });
  const all = Array.from({ length: 4 * size }, (_, index) => (index === 0 ? clue : null));
  const hasChanged = deduce(findSightlines(size), all)(candidates);
  const row = heights.map((_, cell) =>
    Array.from({ length: size }, (_, index) => index + 1)
      .filter((height) => candidates[cell]! & (1 << (height - 1)))
      .join(''),
  );
  return { row, hasChanged };
}
const open = (size: number) => Array.from({ length: size }, () => '123456789'.slice(0, size));

describe('clueLimits', () => {
  it('keeps tall buildings away from high clues', () => {
    expect(narrowRow(clueLimits, 3, open(5)).row).toEqual(['123', '1234', '12345', '12345', '12345']);
    expect(narrowRow(clueLimits, 5, open(5)).row).toEqual(['1', '12', '123', '1234', '12345']);
  });

  it('puts the tallest building at a 1', () => {
    expect(narrowRow(clueLimits, 1, open(4)).row).toEqual(['4', '1234', '1234', '1234']);
  });

  it('says when it finds nothing', () => {
    expect(narrowRow(clueLimits, 2, ['123', '1234', '1234', '1234']).hasChanged).toBe(false);
  });
});

describe('fitClues', () => {
  it('finds at least what the limits do', () => {
    for (let clue = 1; clue <= 6; clue++) {
      const limits = narrowRow(clueLimits, clue, open(6)).row;
      const fits = narrowRow(fitClues, clue, open(6)).row;
      fits.forEach((heights, place) => {
        for (const height of heights) expect(limits[place]).toContain(height);
      });
    }
  });

  it('counts what would be seen', () => {
    // Whatever comes behind a 1 can be seen, and so can the 5.
    expect(narrowRow(fitClues, 2, ['1234', '1234', '1234', '1234', '5']).row[0]).toBe('234');
    // With two seen up to the 5, the 3 has to hide what is between them.
    expect(narrowRow(fitClues, 2, ['3', '124', '124', '5', '124']).row).toEqual([
      '3', '12', '12', '5', '124',
    ]);
  });

  it('empties a cell if nothing fits', () => {
    expect(narrowRow(fitClues, 1, ['123', '1234', '1234', '1234']).row).toContain('');
  });

  it('says when it finds nothing', () => {
    expect(narrowRow(fitClues, 2, ['3', '12', '4', '12']).hasChanged).toBe(false);
  });

  it.each([4, 5])('never removes a height that some solution has, with heights up to %i', (size) => {
    let several = 0;
    for (let index = 0; index < 150; index++) {
      const some = randomClues(size, `clues-${index}`);
      const solutions = findSkyscrapers(size, some, 3000)!;
      if (solutions.length > 1) several++;
      const candidates = new Uint16Array(size * size).fill((1 << size) - 1);
      const sightlines = findSightlines(size);
      const deductions = [clueLimits(sightlines, some), fitClues(sightlines, some)];
      while (deductions.some((deduce) => deduce(candidates)));
      for (const heights of solutions) {
        const lost = heights.filter((height, cell) => !(candidates[cell]! & (1 << (height - 1))));
        expect(lost).toEqual([]);
      }
    }
    // Otherwise the boards would show little.
    expect(several).toBeGreaterThan(75);
  });
});

describe('marking clues', () => {
  it('marks and takes back, in order', () => {
    const start = stateWith('................');
    const marked = markClue(markClue(start, { clue: 5, done: true }), { clue: 2, done: true });
    expect(marked.done).toEqual([2, 5]);
    expect(markClue(marked, { clue: 5, done: false }).done).toEqual([2]);
    expect(start.done).toEqual([]);
  });

  it('returns the same state if nothing changes', () => {
    const state = stateWith('................', [3]);
    expect(markClue(state, { clue: 3, done: true })).toBe(state);
    expect(markClue(state, { clue: 4, done: false })).toBe(state);
  });
});

describe('judging clues', () => {
  const judge = (values: string, clue: number) => judgeClues(puzzle, stateWith(values))[clue];

  it('waits until the tallest building is in, with everything in front of it', () => {
    expect(judge('1... .... .... ....', 0)).toBeNull();
    expect(judge('1.32 .... .... ....', 0)).toBeNull();
    expect(judge('.432 .... .... ....', 0)).toBeNull();
    expect(judge('14.. .... .... ....', 0)).toBe('right');
    expect(judge('1432 .... .... ....', 1)).toBe('right');
  });

  it('finds too few and too many', () => {
    expect(judge('4... .... .... ....', 0)).toBe('wrong');
    expect(judge('123. .... .... ....', 0)).toBe('wrong');
    expect(judge('1243 .... .... ....', 0)).toBe('wrong');
    // Both the row and the column of the 4 want to see more.
    expect(findWrongClues(puzzle, stateWith('4... .... .... ....'))).toEqual([{ clue: 0 }, { clue: 8 }]);
  });

  it('leaves equal buildings to the rule about those', () => {
    expect(judge('1134 .... .... ....', 0)).toBeNull();
  });

  it('says nothing about missing clues', () => {
    const without = { ...puzzle, clues: clues.map(() => null) };
    expect(findWrongClues(without, stateWith('4321 4321 4321 4321'))).toEqual([]);
  });

  it('never finds anything wrong in a part of the solution', () => {
    const rng = createRng('parts');
    for (let index = 0; index < 500; index++) {
      const values = solution.map((height) => (rng.int(100) < 60 ? height : null));
      expect(findWrongClues(puzzle, { values, notes: [], done: [] })).toEqual([]);
    }
    expect(judgeClues(puzzle, { values: solution })).toEqual(clues.map(() => 'right'));
  });

  it('fades clues that are right or marked as used', () => {
    // The 4 is right for its row, and for the top of its column.
    const used = findUsedClues(puzzle, stateWith('14.. .... .... ....', [6]));
    expect([...used].sort((a, b) => a - b)).toEqual([0, 6, 10]);
  });
});

describe('findSkyscrapers', () => {
  it('finds every board without clues, and one with all of them', () => {
    const none = clues.map(() => null);
    expect(findSkyscrapers(4, none)).toHaveLength(576);
    expect(findSkyscrapers(4, none, 2)).toHaveLength(2);
    expect(findSkyscrapers(4, none, 2, 10)).toBeNull();
    expect(findSkyscrapers(4, clues)).toContainEqual(solution);
  });
});
