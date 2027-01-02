import type { FillState } from '../filling';
import type { Explanation } from '../types';
import {
  advance,
  findInLine,
  isSolved,
  startProgress,
  techniques,
  type NonogramStep,
  type Progress,
} from './steps';
import type { NonogramPuzzle } from './types';

/**
 * Two routes to the solution. The easiest takes one line at a time. The shortest goes through the
 * rows and columns in turns, as far as they help, and has a step for each turn.
 */
export function explain(
  puzzle: NonogramPuzzle,
): Required<Omit<Explanation<NonogramStep>, 'score'>> {
  const start = startProgress(puzzle);
  return {
    shortest: joinLines(start, leaveOut(start, findSweeps(start))),
    easiest: leaveOut(start, findEasiestRoute(start)),
  };
}

/** The first step of the easiest way to finish from the player's position. */
export function findHint(puzzle: NonogramPuzzle, state: FillState): NonogramStep | null {
  const start = startProgress(puzzle, state);
  return leaveOut(start, findEasiestRoute(start))[0] ?? null;
}

const levelOf = ({ technique }: NonogramStep) => techniques.indexOf(technique);
const countFinds = ({ filled, crossed }: NonogramStep) => filled.length + crossed.length;

/** Always takes the easiest kind of step, and of those the one that finds the most. */
function findEasiestRoute(start: Progress): NonogramStep[] {
  const route: NonogramStep[] = [];
  let progress = start;
  while (!isSolved(progress)) {
    const options = progress.lines.flatMap((line) => findInLine(progress, line));
    if (options.length === 0) break;
    const best = options.reduce((a, b) =>
      (levelOf(b) - levelOf(a) || countFinds(a) - countFinds(b)) < 0 ? b : a,
    );
    route.push(best);
    progress = advance(progress, best);
  }
  return route;
}

/** All that can be found in every row, or in every column, whichever is more. */
function findSweeps(start: Progress): NonogramStep[] {
  const route: NonogramStep[] = [];
  let progress = start;
  while (!isSolved(progress)) {
    const sweeps = (['row', 'column'] as const).map((kind) =>
      progress.lines.flatMap((line) =>
        line.kind === kind ? findInLine(progress, line).slice(-1) : [],
      ),
    );
    const count = (sweep: NonogramStep[]) => sweep.reduce((sum, step) => sum + countFinds(step), 0);
    const [rows, columns] = sweeps as [NonogramStep[], NonogramStep[]];
    const best = count(columns) > count(rows) ? columns : rows;
    if (best.length === 0) break;
    route.push(...best);
    progress = best.reduce(advance, progress);
  }
  return route;
}

/**
 * Leaves out the steps that a route can do without. Going backwards, each is dropped if those
 * after it still hold, without getting harder, and still solve the puzzle.
 */
function leaveOut(start: Progress, route: readonly NonogramStep[]): NonogramStep[] {
  const before = [start];
  for (const step of route) before.push(advance(before.at(-1)!, step));
  // Going by single lines can't finish from every position that a player can get into.
  if (!isSolved(before.at(-1)!)) return [...route];
  let kept: NonogramStep[] = [];
  for (let index = route.length - 1; index >= 0; index--) {
    // The steps as they are from here, as they may find more, which later ones can count on.
    kept = replay(before[index]!, kept) ?? [route[index]!, ...kept];
  }
  const shorter = replay(start, kept)!;
  return shorter.length < route.length ? leaveOut(start, shorter) : shorter;
}

/** Takes these steps from another position, or returns null if that no longer solves the puzzle. */
function replay(from: Progress, steps: readonly NonogramStep[]): NonogramStep[] | null {
  const taken: NonogramStep[] = [];
  let progress = from;
  for (const step of steps) {
    if (isKnown(progress, step)) continue;
    const again = repeat(progress, step);
    if (!again) return null;
    taken.push(again);
    progress = advance(progress, again);
  }
  return isSolved(progress) ? taken : null;
}

const isKnown = ({ known }: Progress, { filled, crossed }: NonogramStep) =>
  [...filled, ...crossed].every((cell) => known[cell] !== null);

/** The same step from here, if it finds as much and isn't harder. */
function repeat(progress: Progress, step: NonogramStep): NonogramStep | null {
  const [{ kind, index }] = step.lines as [NonogramStep['lines'][0]];
  const line = progress.lines.find((each) => each.kind === kind && each.index === index)!;
  const isCovered = (cells: number[], found: number[]) =>
    cells.every((cell) => progress.known[cell] !== null || found.includes(cell));
  const found = findInLine(progress, line, step.technique).at(-1);
  return found && isCovered(step.filled, found.filled) && isCovered(step.crossed, found.crossed)
    ? found
    : null;
}

/** Puts rows in one step, or columns, as long as none needs what another one finds. */
function joinLines(start: Progress, route: readonly NonogramStep[]): NonogramStep[] {
  const joined: NonogramStep[] = [];
  let left = [...route];
  let progress = start;
  for (;;) {
    left = left.filter((step) => !isKnown(progress, step));
    const first = left[0];
    if (!first) return joined;
    const together = left.flatMap((step) =>
      step.lines[0]!.kind === first.lines[0]!.kind ? (repeat(progress, step) ?? []) : [],
    );
    const step = together.length > 1 ? join(together) : (together[0] ?? first);
    joined.push(step);
    progress = advance(progress, step);
  }
}

const join = (steps: readonly NonogramStep[]): NonogramStep => ({
  // The hardest of them.
  technique: steps.reduce((a, b) => (levelOf(b) > levelOf(a) ? b : a)).technique,
  lines: steps.flatMap(({ lines }) => lines).sort((a, b) => a.index - b.index),
  parts: [],
  spans: [],
  filled: steps.flatMap(({ filled }) => filled),
  crossed: steps.flatMap(({ crossed }) => crossed),
});
