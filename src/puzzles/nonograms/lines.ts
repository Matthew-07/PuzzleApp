import type { NonogramPuzzle } from './types';

/** What is known about a cell: filled, blank, or null for neither. */
export type Known = boolean | null;

/** The lengths of the filled runs, in order. Empty for a blank line. */
export function findRuns(filled: readonly boolean[]): number[] {
  const runs: number[] = [];
  filled.forEach((isFilled, index) => {
    if (!isFilled) return;
    if (index > 0 && filled[index - 1]) runs[runs.length - 1]!++;
    else runs.push(1);
  });
  return runs;
}

/** The runs of every row and column of a square grid. */
export function findClues(
  filled: readonly boolean[],
  size: number,
): Pick<NonogramPuzzle, 'rows' | 'columns'> {
  const lines = Array.from({ length: size }, (_, line) => line);
  return {
    rows: lines.map((row) => findRuns(filled.slice(row * size, (row + 1) * size))),
    columns: lines.map((column) => findRuns(filled.filter((_, cell) => cell % size === column))),
  };
}

/** Every way to place the runs of a clue in a line, as far as it matters for each of them. */
interface Places {
  /** For each run the cells where it can start, in order. */
  starts: number[][];
  /** The cells that can be left blank. */
  blank: Set<number>;
}

function findPlaces(clue: readonly number[], line: readonly Known[]): Places | null {
  const before = findFits(clue, line);
  const after = findFits(clue.toReversed(), line.toReversed());
  /** Whether the runs from number `run` on fit in the cells from `start` on. */
  const restFits = (start: number, run: number) =>
    // Past the end if the last run needs no blank after it.
    start > line.length ? run === clue.length : after[line.length - start]![clue.length - run]!;
  if (!restFits(0, 0)) return null;

  const starts: number[][] = clue.map(() => []);
  const blank = new Set<number>();
  for (let cell = 0; cell < line.length; cell++) {
    for (let run = 0; run <= clue.length; run++) {
      if (line[cell] !== true && before[cell]![run] && restFits(cell + 1, run)) blank.add(cell);
      // This run could start here, with a blank or the edge on both sides.
      const end = cell + (clue[run] ?? Infinity);
      const fits =
        end <= line.length &&
        line.slice(cell, end).every((known) => known !== false) &&
        (cell === 0 ? run === 0 : line[cell - 1] !== true && before[cell - 1]![run]) &&
        line[end] !== true &&
        restFits(end + 1, run + 1);
      if (fits) starts[run]!.push(cell);
    }
  }
  return { starts, blank };
}

/** For each run of a line the cells where it can start, in order. Null if they don't all fit. */
export const findStarts = (clue: readonly number[], line: readonly Known[]): number[][] | null =>
  findPlaces(clue, line)?.starts ?? null;

/**
 * Everything that follows from one line's clue and what is known about its cells: whatever
 * is the same in every way to place the runs. Null if there is no way.
 */
export function solveLine(clue: readonly number[], line: readonly Known[]): Known[] | null {
  const places = findPlaces(clue, line);
  if (!places) return null;
  const canBeFilled = new Set<number>();
  places.starts.forEach((starts, run) => {
    for (const start of starts) {
      for (let cell = start; cell < start + clue[run]!; cell++) canBeFilled.add(cell);
    }
  });
  return line.map((_, cell) =>
    canBeFilled.has(cell) === places.blank.has(cell) ? null : canBeFilled.has(cell),
  );
}

/** For each number of cells and of runs: whether the first cells can hold exactly the first runs. */
function findFits(clue: readonly number[], line: readonly Known[]): boolean[][] {
  const fits = [clue.map(() => false)];
  fits[0]!.unshift(true);
  for (let cells = 1; cells <= line.length; cells++) {
    const known = line[cells - 1];
    fits.push(
      [0, ...clue].map((length, runs) => {
        if (known !== true && fits[cells - 1]![runs]) return true;
        const start = cells - length;
        if (runs === 0 || start < 0 || line.slice(start, cells).includes(false)) return false;
        if (start === 0) return runs === 1;
        return line[start - 1] !== true && fits[start - 1]![runs - 1]!;
      }),
    );
  }
  return fits;
}

/**
 * Solves a puzzle by looking at one line at a time, over and over. A cell stays null if that
 * isn't enough. If none do, this is the only solution.
 */
export function solveByLines(rows: readonly number[][], columns: readonly number[][]): Known[] {
  const size = rows.length;
  const cells = new Array<Known>(size * size).fill(null);
  const lines = [
    ...rows.map((clue, row) => ({ clue, cellAt: (at: number) => row * size + at })),
    ...columns.map((clue, column) => ({ clue, cellAt: (at: number) => at * size + column })),
  ];
  for (let changed = true; changed;) {
    changed = false;
    for (const { clue, cellAt } of lines) {
      const line = Array.from({ length: size }, (_, at) => cells[cellAt(at)] ?? null);
      const solved = solveLine(clue, line);
      if (!solved) throw new Error('The clues contradict each other');
      solved.forEach((known, at) => {
        if (known === line[at]) return;
        cells[cellAt(at)] = known;
        changed = true;
      });
    }
  }
  return cells;
}
