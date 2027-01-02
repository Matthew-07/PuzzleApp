import { describe, expect, it } from 'vitest';
import { filling } from '../src/puzzles/filling';
import { islands, type IslandsMove, type IslandsPuzzle } from '../src/puzzles/islands';
import { begin, findFrom, findOptions, findRoute, rateStep, reliefAmong, scoreRoute } from '../src/puzzles/islands/rate';
import { createFinder, expectWaits } from '../src/puzzles/islands/routes';
import { advance, describeArea, isSolved, type IslandsStep, type Technique } from '../src/puzzles/islands/steps';
import { readBoard } from '../src/puzzles/islands/hint';
import { createHintPage, createPages, movesBefore, movesFor } from '../src/puzzles/islands/ui/pages';
import { askAbout, describeStep } from '../src/puzzles/islands/ui/describe';

/** A board from rows of letters for the areas. The numbers go by letter, in order. */
function board(rows: string[], numbers: (number | null)[]): IslandsPuzzle {
  const areas = rows.flatMap((row) => [...row].map((letter) => letter.charCodeAt(0) - 97));
  return { size: rows.length, areas, numbers, solution: [] };
}

const findsOf = (puzzle: IslandsPuzzle, technique: Technique) =>
  findOptions(begin(puzzle)).flatMap(({ step }) =>
    step.technique === technique ? [step] : [],
  );

describe('steps', () => {
  it('fills what every island in an area has in common', () => {
    const [step] = findsOf(board(['aaa', 'bbb', 'bbb'], [2, null]), 'fit');
    expect(step).toMatchObject({ areas: [0], filled: [1], crossed: [] });
  });

  it('leaves out the sizes of neighbours, and names only those that matter', () => {
    const puzzle = board(['aab', 'aac', 'ccc'], [3, null, null]);
    // The single cell of area 1 is an island of 1.
    const steps = findsOf(puzzle, 'differ');
    expect(steps).toEqual([]);
    const start = begin(puzzle);
    const fit = findOptions(start).find(({ step }) => step.areas[0] === 1)!;
    const after = findOptions(advance(start, fit.step)).map(({ step }) => step);
    expect(after.filter(({ technique }) => technique === 'differ').every(({ besides }) => besides.length > 0)).toBe(true);
  });

  it('fills the far ends of two areas with two cells', () => {
    const puzzle = board(['abcc', 'abcc', 'dbcc', 'dddd'], [null, null, null, null]);
    expect(findsOf(puzzle, 'twins')).toEqual([]);
    const pairs = board(['aabb', 'cccc', 'cccc', 'cccc'], [null, null, null]);
    expect(findsOf(pairs, 'twins')).toMatchObject([{ areas: [0, 1], filled: [0, 3] }]);
  });

  it('keeps cells empty that touch all that an area has left', () => {
    const puzzle = board(['abbb', 'aabb', 'bbbb', 'bbbb'], [1, 6]);
    // No cell of b touches all three cells of a.
    expect(findsOf(puzzle, 'block')).toEqual([]);
    const corner = board(['abb', 'bbb', 'bcc'], [1, null, 2]);
    expect(findsOf(corner, 'block').flatMap(({ crossed }) => crossed)).not.toContain(0);
  });

  it('leaves room for an island next door', () => {
    // Area b is above three of the cells of a, which needs four of its six.
    const puzzle = board(['bbcc', 'aacc', 'aacc', 'aacc'], [5, null, null]);
    const steps = findsOf(puzzle, 'room').filter(({ areas }) => areas[1] === 0);
    expect(steps.flatMap(({ filled }) => filled)).toEqual(expect.arrayContaining([8, 9, 12, 13]));
  });
});

describe('points', () => {
  const differ: IslandsStep = {
    technique: 'differ', areas: [0], besides: [], filled: [], crossed: [], sizes: [], choices: 1,
  };
  const pointsOf = (reason: string, puzzle: IslandsPuzzle, step: Partial<IslandsStep>, shown = puzzle.numbers) =>
    rateStep({ ...begin(puzzle), shown }, { ...differ, ...step }).find((part) => part.reason === reason)?.value ?? 0;
  const puzzle = board(['aabb', 'aabb', 'ccdd', 'ccdd'], [3, 2, 1, null]);

  it('goes up for every size that is needed, and more if the board does not show it', () => {
    expect(pointsOf('moreSizes', puzzle, { besides: [1] })).toBe(0);
    expect(pointsOf('moreSizes', puzzle, { besides: [1, 2] })).toBeGreaterThan(1);
    expect(pointsOf('hiddenSizes', puzzle, { besides: [1, 2] })).toBe(0);
    expect(pointsOf('hiddenSizes', puzzle, { besides: [1, 2] }, [3, 2, null, null])).toBeGreaterThan(1);
  });

  it('goes up with the open cells, and down for those that are settled', () => {
    const start = begin(puzzle);
    const [first, second] = [start, { ...start, known: start.known.with(0, false).with(1, false) }].map(
      (progress) => rateStep(progress, differ),
    );
    const sumOf = (parts: typeof first) => parts!.reduce((all, { value }) => all + value, 0);
    expect(sumOf(second)).toBeLessThan(sumOf(first));
  });

  it('takes off more for easier options, but less than for finding them independently', () => {
    const relief = (...points: number[]) =>
      reliefAmong(4, points.map((difficulty) => ({ difficulty }) as never));
    expect(relief(4)).toBe(0);
    expect(relief(4, 4)).toBeCloseTo(0.5);
    expect(relief(4, 8)).toBeLessThan(0.01);
  });

  it('does not make a puzzle difficult for having many easy steps', () => {
    const steps = (points: number, count: number) =>
      Array.from({ length: count }, () => ({ rating: { total: points } }) as never);
    const score = (...groups: never[][]) => scoreRoute(groups.flat()).total;
    expect(score(steps(1, 40))).toBeLessThan(score(steps(5, 1)));
    expect(score(steps(1, 10), steps(5, 2))).toBeLessThan(score(steps(1, 5), steps(6, 2)));
  });
});

const checkStep = (step: IslandsStep, puzzle: IslandsPuzzle) => {
  const isFilled = new Set(puzzle.solution);
  const sizeOf = (area: number) =>
    puzzle.solution.filter((cell) => puzzle.areas[cell] === area).length;
  expect(step.filled.every((cell) => isFilled.has(cell))).toBe(true);
  expect(step.crossed.some((cell) => isFilled.has(cell))).toBe(false);
  for (const { area, sizes } of step.sizes) expect(sizes).toContain(sizeOf(area));
};

describe.each(islands.variants)('explaining $id', ({ id, size }) => {
  const puzzles = Array.from({ length: size > 10 ? 4 : 10 }, (_, index) =>
    islands.generate(id, `steps-${index}`),
  );

  it('only offers steps that are right, in every position on the way', () => {
    for (const puzzle of puzzles.slice(0, 4)) {
      let progress = begin(puzzle);
      for (const step of findRoute(progress).steps) {
        for (const option of findOptions(progress)) checkStep(option.step, puzzle);
        progress = advance(progress, step);
      }
      expect(isSolved(progress)).toBe(true);
    }
  });

  it('remembers what an area offers only if all that matters is the same', () => {
    for (const puzzle of puzzles.slice(0, 4)) {
      const findAgain = createFinder(begin(puzzle));
      // Different routes, as the same surroundings come back in other positions.
      for (const taken of [0, 1, 2, 3, 5, 8]) {
        let progress = begin(puzzle);
        let before: { areas: string[]; found: ReturnType<typeof findAgain> } | undefined;
        while (!isSolved(progress)) {
          const areas = puzzle.numbers.map((_, area) => describeArea(progress, area));
          const found = findAgain(progress, areas, before);
          expect(found).toEqual(areas.map((_, area) => findFrom(progress, area)));
          before = { areas, found };
          const options = findOptions(progress);
          progress = advance(progress, options[taken % options.length]!.step);
        }
      }
    }
  });

  it('scores a puzzle the same every time, and about the same with more players', () => {
    for (const puzzle of puzzles.slice(0, 3)) {
      const score = expectWaits(puzzle);
      expect(expectWaits(puzzle)).toBe(score);
      expect(Math.abs(Math.log2(expectWaits(puzzle, 64) / score))).toBeLessThan(0.6);
    }
  });

  it('ends with the solution, without steps that say nothing', () => {
    for (const puzzle of puzzles) {
      const { easiest, score } = islands.explain(puzzle);
      const pages = createPages(puzzle, easiest);
      const last = pages.at(-1)!;
      expect([...last.filled, ...last.step.filled].sort((a, b) => a - b)).toEqual(puzzle.solution);
      for (const page of pages) {
        checkStep(page.step, puzzle);
        expect(describeStep(page)).toMatch(/^[A-Z].*\.$/);
        expect(describeStep(page)).not.toMatch(/undefined|null|NaN| {2}| \.| ,/);
        expect(page.ratingText).not.toMatch(/undefined|NaN/);
        expect(page.rating!.total).toBeGreaterThan(-3);
      }
      expect(score.build).toHaveLength(pages.length);
    }
  });

  it('has a shorter route, which shows what becomes obvious along with a step', () => {
    let [shorter, longer] = [0, 0];
    for (const puzzle of puzzles) {
      const { shortest, easiest } = islands.explain(puzzle);
      const pages = createPages(puzzle, shortest!);
      expect(pages.length).toBeLessThanOrEqual(easiest.length);
      [shorter, longer] = [shorter + pages.length, longer + easiest.length];
      const filled = new Set<number>();
      for (const page of pages) {
        for (const step of [page.step, ...page.following]) {
          checkStep(step, puzzle);
          // Nothing is found twice.
          for (const cell of step.filled) {
            expect(filled.has(cell)).toBe(false);
            filled.add(cell);
          }
        }
        for (const step of page.following) expect(step.choices).toBe(1);
        expect(describeStep(page)).not.toMatch(/undefined|null|NaN| {2}| \.| ,/);
        expect(describeStep(page).includes('ringed')).toBe(page.following.length > 0);
      }
      expect([...filled].sort((a, b) => a - b)).toEqual(puzzle.solution);
      const hardest = (route: typeof easiest) =>
        Math.max(...route.map(({ rating }) => rating.parts.reduce((all, { value }) => all + value, 0)));
      // Half a point, or one to finish an area in one go.
      expect(hardest(shortest!)).toBeLessThanOrEqual(hardest(easiest) + 1 + 1e-6);
    }
    expect(shorter / longer).toBeLessThan(0.75);
  });

  it('puts the position before a step on the board', () => {
    const puzzle = puzzles[0]!;
    const page = createPages(puzzle, islands.explain(puzzle).easiest).at(-1)!;
    const play = (state: ReturnType<typeof islands.initialState>, move: IslandsMove) =>
      islands.applyMove(puzzle, state, move);
    const state = movesBefore(page).reduce(play, islands.initialState(puzzle));
    expect(islands.findMistakes(puzzle, state)).toEqual([]);
    const done = play(state, { cells: page.step.filled, mark: 'filled' });
    expect(filling.isComplete(puzzle, done)).toBe(true);
  });

  it('can be finished by following one hint at a time, from any position', () => {
    for (const [index, puzzle] of puzzles.entries()) {
      // Some of the solution is there already, in a pattern that no route would give.
      const marks: IslandsMove = {
        cells: puzzle.solution.filter((cell) => index % 2 && (cell * 7 + index) % 5 === 0),
        mark: 'filled',
      };
      let state = islands.applyMove(puzzle, islands.initialState(puzzle), marks);
      for (let step = islands.findHint(puzzle, state); step; step = islands.findHint(puzzle, state)) {
        const page = createHintPage(puzzle, state, step);
        expect(describeStep(page)).not.toMatch(/undefined|null|NaN| {2}| \.| ,/);
        expect(askAbout(puzzle, page).question).toMatch(/^[A-Z][^_]*\?$/);
        expect(askAbout(puzzle, page).question).not.toMatch(/undefined|null|NaN/);
        expect(askAbout(puzzle, page).cells.length).toBeGreaterThan(0);
        const before = state;
        state = movesFor(page).reduce((from, move) => islands.applyMove(puzzle, from, move), state);
        expect(state).not.toBe(before);
        expect(islands.findMistakes(puzzle, state)).toEqual([]);
      }
      expect(islands.isComplete(puzzle, state)).toBe(true);
    }
  });

  it('goes by the sizes that the player wrote down', () => {
    // With four cells and no numbers, only the note says that the first area is full.
    const puzzle = board(['aab', 'aac', 'ccc'], [null, null, null]);
    const noted = islands.applyMove(puzzle, islands.initialState(puzzle), { area: 0, sizes: [4] });
    const options = findOptions(readBoard(puzzle, noted)).map(({ step }) => step);
    expect(options.find(({ areas }) => areas[0] === 0)).toMatchObject({ filled: [0, 1, 3, 4] });
  });
});
