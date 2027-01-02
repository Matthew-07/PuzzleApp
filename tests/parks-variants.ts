import { afterAll, describe, expect, it } from 'vitest';
import {
  parks,
  type Group,
  type ParksPuzzle,
  type ParksStep,
} from '../src/puzzles/parks';
import { begin, settle, startProgress } from '../src/puzzles/parks/progress';
import { sum } from '../src/puzzles/score';
import { advance, rateStep } from '../src/puzzles/parks/score';
import { gradePuzzle } from '../src/puzzles/parks/grade';
import { gradedVariants } from '../src/puzzles/parks/graded';
import { edgeNeighbours } from '../src/puzzles/cells';
import { isDeduction, pruneSteps } from '../src/puzzles/parks/prune';
import { askAbout } from '../src/puzzles/parks/ui/describe';
import { createHintPage, createPages, movesFor } from '../src/puzzles/parks/ui/pages';

const requested = Number(process.env.PUZZLES_PER_VARIANT) || 0;
const perVariant = requested || 10;

export function regionSize({ size, regions }: ParksPuzzle, region: number): number {
  const cells = regions.flatMap((id, cell) => (id === region ? [cell] : []));
  const reached = new Set([cells[0]!]);
  for (const cell of reached) {
    for (const next of edgeNeighbours(size, cell)) if (regions[next] === region) reached.add(next);
  }
  expect(reached.size, 'the region is connected').toBe(cells.length);
  return cells.length;
}

function isIn({ size, regions }: ParksPuzzle, cell: number, { kind, index }: Group): boolean {
  if (kind === 'row') return Math.floor(cell / size) === index;
  return (kind === 'column' ? cell % size : regions[cell]) === index;
}

/** Checks that the pages explain every mark exactly once, up to the solved board. */
function checkPages(puzzle: ParksPuzzle, steps: ParksStep[]): void {
  const pages = createPages(puzzle, steps);
  const pieces = new Set<number>();
  const crosses = new Set<number>();
  const add = (marks: Set<number>, cell: number) => {
    expect(pieces.has(cell) || crosses.has(cell), 'a cell is only marked once').toBe(false);
    marks.add(cell);
  };

  pages.forEach((page, index) => {
    expect(new Set(page.pieces)).toEqual(pieces);
    expect(new Set(page.crosses)).toEqual(crosses);
    expect(page.rounds.length).toBeLessThanOrEqual(index === pages.length - 1 ? Infinity : 1);
    page.step?.eliminated.forEach((cell) => add(crosses, cell));
    page.step?.placed.forEach((cell) => add(pieces, cell));
    for (const round of page.rounds) {
      for (const cell of new Set(round.flatMap(({ cells }) => cells))) add(pieces, cell);
    }
    page.consequences.forEach((cell) => add(crosses, cell));

    // Whatever the reason given for a piece, its group has to end up complete.
    for (const { group } of page.rounds.flat()) {
      expect([...pieces].filter((cell) => isIn(puzzle, cell, group))).toHaveLength(puzzle.k);
    }
  });
  expect([...pieces].sort((a, b) => a - b)).toEqual(puzzle.solution);
  expect(crosses.size).toBe(puzzle.size ** 2 - puzzle.solution.length);
}

/** Checks that the shorter solution is complete, sound, no harder, and can't be shortened. */
function checkPruned(puzzle: ParksPuzzle, steps: ParksStep[]): void {
  const pruned = pruneSteps(begin(puzzle), steps);
  const deductions = steps.filter(isDeduction);
  expect(pruned.length).toBeLessThanOrEqual(deductions.length);
  const hardest = (list: ParksStep[], technique: string) =>
    Math.max(0, ...list.filter((s) => s.technique === technique).map((s) => s.effort));
  for (const { technique, placed, eliminated } of pruned) {
    expect(placed.every((cell) => puzzle.solution.includes(cell))).toBe(true);
    expect(eliminated.some((cell) => puzzle.solution.includes(cell))).toBe(false);
    expect(hardest(pruned, technique)).toBeLessThanOrEqual(hardest(deductions, technique));
  }
  checkPages(puzzle, pruned);
  expect(pruneSteps(begin(puzzle), pruned)).toHaveLength(pruned.length);
}

/** Checks that the pieces the inner groups still need are exactly those of the outer ones. */
function checkContainments(puzzle: ParksPuzzle, route: readonly ParksStep[]): void {
  let progress = startProgress(puzzle);
  settle(progress);
  for (const step of route) {
    if (step.containment) {
      const missing = puzzle.solution.filter((cell) => !progress.pieces.includes(cell));
      const [inner, outer] = [step.containment.inner, step.containment.outer].map((groups) =>
        missing.filter((cell) => groups.some((group) => isIn(puzzle, cell, group))),
      );
      expect(inner).toEqual(outer);
      expect(inner).toHaveLength(step.counts[0]!.total);
    }
    progress = advance(progress, step);
  }
}

/** The highest difficulty of any step, before taking other options into account. */
function hardestIn(puzzle: ParksPuzzle, route: readonly ParksStep[]): number {
  let progress = startProgress(puzzle);
  settle(progress);
  let hardest = 0;
  for (const step of route) {
    hardest = Math.max(hardest, sum(rateStep(progress, step)));
    progress = advance(progress, step);
  }
  return hardest;
}

/** Checks both routes that are shown, and the score. */
function checkExplained(puzzle: ParksPuzzle, steps: ParksStep[]): void {
  const { shortest, easiest, score } = parks.explain(puzzle);
  const usual = hardestIn(puzzle, steps.filter(isDeduction));
  const needed = hardestIn(puzzle, easiest);
  expect(needed).toBeLessThanOrEqual(usual + 1e-9);
  // Meant to be 0.5, but the route can end up where the easiest step is harder than that.
  expect(hardestIn(puzzle, shortest)).toBeLessThanOrEqual(needed + 0.75);

  for (const route of [shortest, easiest]) {
    checkContainments(puzzle, route);
    for (const { placed, eliminated, rating } of route) {
      expect(placed.every((cell) => puzzle.solution.includes(cell))).toBe(true);
      expect(eliminated.some((cell) => puzzle.solution.includes(cell))).toBe(false);
      expect(rating.relief).toBeGreaterThanOrEqual(0);
      expect(rating.area).toBeGreaterThanOrEqual(0);
      expect(rating.relief + rating.area).toBeLessThan(0.6);
      expect(rating.total).toBeGreaterThan(0);
    }
    checkPages(puzzle, route);
  }

  // The hardest steps decide the score.
  const hardest = Math.max(...easiest.map(({ rating }) => rating.total));
  expect(score.total).toBeGreaterThan(hardest);
  expect(score.total).toBeLessThan(hardest + 1);
  expect(score.build.map(({ step }) => step).sort((a, b) => a - b)).toEqual(easiest.map((_, i) => i));
}

/** Checks that a puzzle is valid, and that the logical solver explains all of it. */
export function checkPuzzle(puzzle: ParksPuzzle, { size, k }: { size: number; k: number }) {
  expect(puzzle).toMatchObject({ size, k });
  expect(puzzle.regions).toHaveLength(size ** 2);
  expect(parks.countSolutions(puzzle, 2)).toBe(1);

  const result = parks.solveLogically(puzzle);
  expect(result.solved).toBe(true);
  const placed = result.steps.flatMap((step) => step.placed);
  const eliminated = result.steps.flatMap((step) => step.eliminated);
  expect(placed.sort((a, b) => a - b)).toEqual(puzzle.solution);
  expect(eliminated.some((cell) => puzzle.solution.includes(cell))).toBe(false);
  for (const step of result.steps) {
    expect(step.placed.length + step.eliminated.length).toBeGreaterThan(0);
  }
  checkPages(puzzle, result.steps);

  // Everything has to survive postMessage and IndexedDB.
  expect(JSON.parse(JSON.stringify({ puzzle, result }))).toEqual({ puzzle, result });
  return result;
}

/** How many regions give their pieces away, which only beginners' puzzles have. */
export function countSmallest(puzzle: ParksPuzzle): number {
  const sizes = Array.from({ length: puzzle.size }, (_, id) => regionSize(puzzle, id));
  return sizes.filter((size) => size <= 2 * puzzle.k - 1).length;
}

/** Slower than the other checks, so not for every puzzle of a full run. */
export function checkRoutes(puzzle: ParksPuzzle, steps: ParksStep[]): void {
  checkPruned(puzzle, steps);
  checkExplained(puzzle, steps);
}

/**
 * Tests a share of every graded variant's puzzles: every `parts`-th one, starting from `part`.
 * Vitest runs test files in parallel, so files with equal shares finish soonest.
 */
export function testVariants(part: number, parts: number): void {
  const timings: string[] = [];

  afterAll(() => {
    if (requested) console.log(['Generation time on this computer', ...timings].join('\n'));
  });

  describe.each(gradedVariants)('$id', (variant) => {
    it('makes valid puzzles', () => {
      const times: number[] = [];
      for (let index = part; index < perVariant; index += parts) {
        const start = performance.now();
        const puzzle = parks.generate(variant.id, `test-${index}`);
        times.push(performance.now() - start);

        expect(countSmallest(puzzle)).toBeLessThanOrEqual(variant.difficulty === 'easy' ? 1 : 0);
        const result = checkPuzzle(puzzle, variant);
        expect(gradePuzzle(result, variant.k)).toBe(variant.difficulty);
        if (index < 50) checkRoutes(puzzle, result.steps);
      }
      times.sort((a, b) => a - b);
      const at = (part: number) => times[Math.floor((times.length - 1) * part)]!.toFixed(1);
      timings.push(`  ${variant.id}: median ${at(0.5)}, 95% ${at(0.95)}, worst ${at(1)} ms`);
    });
  });

  // One of each is enough for these, so every file takes a few of the variants.
  const share = gradedVariants.filter((_, index) => index % parts === part);
  describe.each(share)('$id seeds and hints', (variant) => {
    it('repeats a puzzle from its seed', () => {
      const puzzle = parks.generate(variant.id, 'same');
      expect(parks.generate(variant.id, 'same')).toEqual(puzzle);
      expect(parks.generate(variant.id, 'other')).not.toEqual(puzzle);
    });

    // If this fails, seeds no longer give the puzzles they used to. When that is
    // intended, increase generatorVersion and update the snapshots with `vitest -u`.
    it(`still gives the version ${parks.generatorVersion} puzzle`, () => {
      const { size, regions, solution } = parks.generate(variant.id, 'pinned');
      const rows = Array.from({ length: size }, (_, row) =>
        regions
          .slice(row * size, (row + 1) * size)
          .map((id, column) => {
            const letter = String.fromCharCode(97 + id);
            return solution.includes(row * size + column) ? letter.toUpperCase() : letter;
          })
          .join(''),
      );
      expect(rows).toMatchSnapshot();
    });

    it('can be finished by following one hint at a time', () => {
      const puzzle = parks.generate(variant.id, 'hints');
      let state = parks.initialState(puzzle);
      for (let step = parks.findHint(puzzle, state); step; step = parks.findHint(puzzle, state)) {
        const page = createHintPage(puzzle, state, step);
        expect(askAbout(step)).toMatch(/^[A-Z].*\?$/);
        expect(askAbout(step)).not.toMatch(/undefined|NaN|null|\s\s/);
        const before = state;
        state = movesFor(page).reduce((from, move) => parks.applyMove(puzzle, from, move), state);
        expect(state).not.toBe(before);
      }
      expect(parks.isComplete(puzzle, state)).toBe(true);
      expect(parks.findMistakes(puzzle, state)).toEqual([]);
    });
  });
}
