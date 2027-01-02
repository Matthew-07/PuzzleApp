import { describe, expect, it } from 'vitest';
import type { FillMark } from '../src/puzzles/filling';
import { nonograms, type NonogramPuzzle } from '../src/puzzles/nonograms';
import { findRuns, findStarts, type Known } from '../src/puzzles/nonograms/lines';
import {
  advance,
  findInLine,
  isSolved,
  startProgress,
  techniques,
  type NonogramStep,
} from '../src/puzzles/nonograms/steps';
import { askAbout, describeStep } from '../src/puzzles/nonograms/ui/describe';
import { createHintPage, createPages, movesFor } from '../src/puzzles/nonograms/ui/pages';
import { createRng } from '../src/puzzles/random';

const count = Number(process.env['PUZZLES_PER_VARIANT'] ?? 15);

/** What follows from one line, written with # for filled, x for blank and . for open cells. */
function look(clue: number[], text: string): NonogramStep[] {
  const known = [...text].map((each): Known => (each === '.' ? null : each === '#'));
  const line = { kind: 'row' as const, index: 0, clue, cells: known.map((_, cell) => cell) };
  return findInLine({ lines: [line], known }, line);
}

const partsOf = (steps: NonogramStep[]) =>
  steps.at(-1)!.parts.map(({ technique, filled, crossed }) => ({ technique, filled, crossed }));

describe('findInLine', () => {
  it('names why each cell is known', () => {
    expect(partsOf(look([2, 1], '....'))).toEqual([
      { technique: 'oneWay', filled: [0, 1, 3], crossed: [2] },
    ]);
    expect(partsOf(look([4], '......'))).toEqual([
      { technique: 'overlap', filled: [2, 3], crossed: [] },
    ]);
    expect(partsOf(look([2], '...#....'))).toEqual([
      { technique: 'reach', filled: [], crossed: [0, 1, 5, 6, 7] },
    ]);
    expect(partsOf(look([1, 2], '#........'))).toEqual([
      { technique: 'placed', filled: [], crossed: [1] },
    ]);
    expect(partsOf(look([2, 2], '......x.x..'))).toEqual([
      { technique: 'gap', filled: [], crossed: [7] },
    ]);
    expect(partsOf(look([1, 1, 1], '....#....'))).toEqual([
      { technique: 'long', filled: [], crossed: [3, 5] },
    ]);
  });

  it('offers what is easy to see by itself', () => {
    const steps = look([2, 2], '#.....x.x..');
    expect(steps.map(({ technique }) => technique)).toEqual(['placed', 'gap']);
  });

  it('finds nothing if the marks contradict the clue', () => {
    expect(look([1], '#.#')).toEqual([]);
  });

  it('still finds as much without harder techniques when more is known', () => {
    const rng = createRng('more');
    for (let index = 0; index < 3000; index++) {
      const solution = Array.from({ length: 8 }, () => rng.int(100) < 55);
      const clue = findRuns(solution);
      const before = solution.map((each): Known => (rng.int(100) < 35 ? each : null));
      const after = solution.map((each, at) => before[at] ?? (rng.int(100) < 30 ? each : null));
      const line = { kind: 'row' as const, index: 0, clue, cells: solution.map((_, at) => at) };
      for (const step of findInLine({ lines: [], known: before }, line)) {
        const now = findInLine({ lines: [], known: after }, line, step.technique).at(-1);
        const left = (cells: number[]) => cells.filter((cell) => after[cell] === null);
        expect(now?.filled ?? []).toEqual(expect.arrayContaining(left(step.filled)));
        expect(now?.crossed ?? []).toEqual(expect.arrayContaining(left(step.crossed)));
      }
    }
  });
});

it('finds every place where a run can start', () => {
  expect(findStarts([2, 1], [null, null, null, null, null])).toEqual([
    [0, 1],
    [3, 4],
  ]);
  expect(findStarts([2, 1], [null, null, null, true, null])).toEqual([[0], [3]]);
  expect(findStarts([3], [null, false, null])).toBeNull();
});

/** Takes all steps, and checks each against the solution and against its own line. */
function follow(puzzle: NonogramPuzzle, steps: readonly NonogramStep[]): void {
  const solution = new Set(puzzle.solution);
  let progress = startProgress(puzzle);
  for (const step of steps) {
    expect(step.filled.length + step.crossed.length).toBeGreaterThan(0);
    expect(step.filled.every((cell) => solution.has(cell))).toBe(true);
    expect(step.crossed.some((cell) => solution.has(cell))).toBe(false);
    const found = progress.lines
      .filter(({ kind, index }) =>
        step.lines.some((line) => line.kind === kind && line.index === index),
      )
      .flatMap((line) => findInLine(progress, line).at(-1) ?? [])
      .flatMap(({ filled, crossed }) => [...filled, ...crossed]);
    expect(found).toEqual(expect.arrayContaining([...step.filled, ...step.crossed]));
    progress = advance(progress, step);
  }
  expect(isSolved(progress)).toBe(true);
}

describe.each(nonograms.variants)('$id', ({ id }) => {
  const puzzles = Array.from({ length: count }, (_, index) =>
    nonograms.generate(id, `steps-${index}`),
  );

  it('has two routes that solve the puzzle', () => {
    for (const puzzle of puzzles) {
      const { shortest, easiest } = nonograms.explain(puzzle);
      follow(puzzle, easiest);
      follow(puzzle, shortest!);
      expect(shortest!.length).toBeLessThanOrEqual(easiest.length);
      expect(easiest.every(({ lines }) => lines.length === 1)).toBe(true);
      // Nothing harder than the shortest route needs.
      const hardest = (steps: readonly NonogramStep[]) =>
        Math.max(...steps.map(({ technique }) => techniques.indexOf(technique)));
      const simple = techniques.indexOf('reach');
      expect(hardest(easiest)).toBeLessThanOrEqual(Math.max(simple, hardest(shortest!)));
    }
  });

  it('explains every page', () => {
    for (const puzzle of puzzles) {
      const { shortest, easiest } = nonograms.explain(puzzle);
      for (const page of [shortest!, easiest].flatMap((steps) => createPages(puzzle, steps))) {
        const text = describeStep(puzzle, page);
        expect(text).toMatch(/^[A-Z].*\.$/);
        expect(text).not.toMatch(/undefined|NaN|null| {2}/);
        expect(page.place).toMatch(/^(Row|Column)s? \d/);
      }
    }
  });

  it('can be solved with hints alone, from any position', () => {
    const rng = createRng(`hints/${id}`);
    for (const puzzle of puzzles) {
      const solution = new Set(puzzle.solution);
      const marks = Array.from({ length: puzzle.size ** 2 }, (_, cell): FillMark => {
        const isMarked = rng.int(100) < 20;
        return !isMarked ? 'empty' : solution.has(cell) ? 'filled' : 'cross';
      });
      let state = { marks };
      for (let left = 200; !nonograms.isComplete(puzzle, state); left--) {
        expect(left).toBeGreaterThan(0);
        const step = nonograms.findHint(puzzle, state)!;
        const page = createHintPage(puzzle, state, step);
        const { question, cells } = askAbout(puzzle, page);
        expect(question).toMatch(/\?$/);
        expect(cells).toEqual(expect.arrayContaining([...step.filled, ...step.crossed]));
        const before = state;
        for (const move of movesFor(page)) state = nonograms.applyMove(puzzle, state, move);
        expect(state).not.toBe(before);
        expect(nonograms.findMistakes(puzzle, state)).toEqual([]);
      }
    }
  });
});
