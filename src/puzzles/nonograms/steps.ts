import type { FillState } from '../filling';
import type { LogicStep } from '../types';
import { findRuns, findStarts, solveLine, type Known } from './lines';
import type { NonogramPuzzle } from './types';

/**
 * Why cells of a line are filled or blank:
 *
 * - `oneWay`: there is only one way left to place the numbers.
 * - `placed`: a number can only go in one place, which settles the cells beside it as well.
 * - `overlap`: a number covers them, whether it is pushed to one end or to the other.
 * - `reach`: no number gets there, even if it is pushed that way.
 * - `gap`: the room between two blanks is too small for any number that could be there.
 * - `long`: filling the cell would make a run longer than any number that could be there.
 * - `ways`: it takes comparing all the ways to place the numbers.
 */
export const techniques = ['oneWay', 'placed', 'overlap', 'reach', 'gap', 'long', 'ways'] as const;

/** In the order that they are looked for, as there are no points for them yet. */
export type Technique = (typeof techniques)[number];

/** These show when the numbers are pushed to either end. The others take more thought. */
const simple = new Set<Technique>(['oneWay', 'placed', 'overlap', 'reach']);

export interface Line {
  kind: 'row' | 'column';
  index: number;
}

/** Cells that are found for the same reason. */
export interface Part {
  technique: Technique;
  /** Which numbers of the clue it is about, if only some matter. */
  runs: number[];
  filled: number[];
  crossed: number[];
}

export interface NonogramStep extends LogicStep<Technique> {
  /** Usually one. Several that only need a look at themselves can share a step. */
  lines: Line[];
  /** For one line only. */
  parts: Part[];
  /** For one line only: the first and the last cell of it where each number can start. */
  spans: [first: number, last: number][];
  filled: number[];
  crossed: number[];
}

/** A line with its clue, and where its cells are on the board. */
interface ClueLine extends Line {
  clue: number[];
  cells: number[];
}

export interface Progress {
  lines: readonly ClueLine[];
  known: Known[];
}

export function startProgress(
  { size, rows, columns }: NonogramPuzzle,
  state?: FillState,
): Progress {
  const places = Array.from({ length: size }, (_, place) => place);
  const progress: Progress = {
    lines: [
      ...rows.map((clue, index): ClueLine => {
        return { kind: 'row', index, clue, cells: places.map((at) => index * size + at) };
      }),
      ...columns.map((clue, index): ClueLine => {
        return { kind: 'column', index, clue, cells: places.map((at) => at * size + index) };
      }),
    ],
    known: Array.from({ length: size * size }, (_, cell) => {
      const mark = state?.marks[cell] ?? 'empty';
      return mark === 'empty' ? null : mark === 'filled';
    }),
  };
  settle(progress);
  return progress;
}

export const isSolved = ({ known }: Progress) => !known.includes(null);

const openCells = ({ known }: Progress, { cells }: ClueLine) =>
  cells.filter((cell) => known[cell] === null);

/** Crosses out the rest of finished lines, as the board's automatic crosses do. */
function settle(progress: Progress): void {
  for (const line of progress.lines) {
    const runs = findRuns(line.cells.map((cell) => progress.known[cell] === true));
    if (runs.join() !== line.clue.join()) continue;
    for (const cell of openCells(progress, line)) progress.known[cell] = false;
  }
}

/** The position after a step and everything that follows from it without thought. */
export function advance({ lines, known }: Progress, { filled, crossed }: NonogramStep): Progress {
  const after = { lines, known: [...known] };
  for (const cell of filled) after.known[cell] = true;
  for (const cell of crossed) after.known[cell] = false;
  settle(after);
  return after;
}

/**
 * All that follows from one line, and before that the part that shows without much thought.
 * With a limit, only what takes no harder technique than that.
 */
export function findInLine(
  progress: Progress,
  line: ClueLine,
  limit: Technique = 'ways',
): NonogramStep[] {
  const { clue, cells } = line;
  const known = cells.map((cell) => progress.known[cell] as Known);
  if (!known.includes(null)) return [];
  const [starts, after] = [findStarts(clue, known), solveLine(clue, known)];
  // The marks contradict the clue.
  if (!starts || !after) return [];

  const spans = starts.map((each): [number, number] => [each[0]!, each.at(-1)!]);
  const parts = new Map<Technique, Part>();
  const add = (technique: Technique, place: number, runs: number[]) => {
    const part = parts.get(technique) ?? { technique, runs: [], filled: [], crossed: [] };
    parts.set(technique, part);
    part.runs = [...new Set([...part.runs, ...runs])].sort((a, b) => a - b);
    (after[place] ? part.filled : part.crossed).push(cells[place]!);
  };
  const isOnlyWay = spans.every(([first, last]) => first === last);
  const runsThat = (fits: (first: number, last: number, length: number) => boolean) =>
    clue.flatMap((length, run) => (fits(...spans[run]!, length) ? [run] : []));

  after.forEach((isFilled, place) => {
    if (isFilled === null || known[place] !== null) return;
    if (isOnlyWay) return add('oneWay', place, []);
    if (isFilled) {
      const covering = runsThat((first, last, length) => last <= place && place < first + length);
      const isPlaced = covering.some((run) => spans[run]![0] === spans[run]![1]);
      return add(isPlaced ? 'placed' : covering.length > 0 ? 'overlap' : 'ways', place, covering);
    }
    const beside = runsThat(
      (first, last, length) => first === last && (place === first - 1 || place === first + length),
    );
    if (beside.length > 0) return add('placed', place, beside);
    const near = runsThat((first, last, length) => first <= place && place < last + length);
    if (near.length === 0) return add('reach', place, []);
    const lengths = near.map((run) => clue[run]!);
    if (measure(known, place, (each) => each !== false) < Math.min(...lengths)) {
      return add('gap', place, near);
    }
    const isTooLong = measure(known, place, (each) => each === true) > Math.max(...lengths);
    add(isTooLong ? 'long' : 'ways', place, near);
  });

  const isAllowed = (technique: Technique) =>
    simple.has(technique) || techniques.indexOf(technique) <= techniques.indexOf(limit);
  const inOrder = techniques.flatMap((technique) =>
    isAllowed(technique) ? (parts.get(technique) ?? []) : [],
  );
  const step = (taken: Part[]): NonogramStep[] => {
    if (taken.length === 0) return [];
    const { kind, index } = line;
    return [
      {
        technique: taken.at(-1)!.technique,
        lines: [{ kind, index }],
        parts: taken,
        spans,
        filled: taken.flatMap(({ filled }) => filled),
        crossed: taken.flatMap(({ crossed }) => crossed),
      },
    ];
  };
  const easy = inOrder.filter(({ technique }) => simple.has(technique));
  return easy.length < inOrder.length ? [...step(easy), ...step(inOrder)] : step(easy);
}

/** How many cells in a row, around a place and with it, are like this. */
function measure(known: readonly Known[], place: number, isPart: (each: Known) => boolean): number {
  let [first, last] = [place, place];
  while (first > 0 && isPart(known[first - 1]!)) first--;
  while (last < known.length - 1 && isPart(known[last + 1]!)) last++;
  return last - first + 1;
}
