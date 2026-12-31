import type { FillMark, FillState } from '../filling';
import type { Mistake } from '../types';
import { gridOf, type Grid } from './grid';
import type { LightUpPuzzle } from './types';

/** Which cells some bulb shines on, or have one. */
export function findLit({ sees }: Grid, marks: readonly FillMark[]): boolean[] {
  const isLit = marks.map(() => false);
  marks.forEach((mark, cell) => {
    if (mark === 'filled') for (const each of [cell, ...sees[cell]!]) isLit[each] = true;
  });
  return isLit;
}

/** Pairs of bulbs that shine on each other. */
export function findClashes({ sees }: Grid, marks: readonly FillMark[]): [number, number][] {
  return marks.flatMap((mark, cell) =>
    mark === 'filled'
      ? sees[cell]!
          .filter((other) => other > cell && marks[other] === 'filled')
          .map((other): [number, number] => [cell, other])
      : [],
  );
}

const bulbsBeside = ({ beside }: Grid, marks: readonly FillMark[], wall: number) =>
  beside[wall]!.filter((cell) => marks[cell] === 'filled');

/**
 * Bulbs that shine on each other, and numbers with too many bulbs beside them, with those
 * bulbs. A clue goes by the cell of its wall.
 */
export function findConflicts(puzzle: LightUpPuzzle, { marks }: FillState): Mistake[] {
  const grid = gridOf(puzzle);
  const bulbs = new Set(findClashes(grid, marks).flat());
  const clues = puzzle.walls.flatMap(({ cell, number }) => {
    const beside = bulbsBeside(grid, marks, cell);
    if (number === null || beside.length <= number) return [];
    for (const bulb of beside) bulbs.add(bulb);
    return [{ clue: cell }];
  });
  return [...[...bulbs].sort((a, b) => a - b).map((cell) => ({ cell })), ...clues];
}

/**
 * The walls whose number the player is done with, right or wrong: as many bulbs are beside it.
 * A 0 would be done from the start, so there every cell has to be lit or crossed out.
 */
export function findFinished(
  { walls }: LightUpPuzzle,
  grid: Grid,
  marks: readonly FillMark[],
  ruledOut: ReadonlySet<number>,
): Set<number> {
  const isLit = findLit(grid, marks);
  const isDone = (cell: number) => isLit[cell] || marks[cell] === 'cross' || ruledOut.has(cell);
  const finished = walls.filter(
    ({ cell, number }) =>
      bulbsBeside(grid, marks, cell).length === number &&
      (number > 0 || grid.beside[cell]!.every(isDone)),
  );
  return new Set(finished.map(({ cell }) => cell));
}

/**
 * Empty cells beside numbers that have all their bulbs. For drawing automatic crosses, which
 * are never stored, so they vanish by themselves with their reason. Lit cells aren't among
 * them, as the light already says that no bulb goes there.
 */
export function ruledOutCells(
  { walls }: LightUpPuzzle,
  grid: Grid,
  marks: readonly FillMark[],
): Set<number> {
  const isLit = findLit(grid, marks);
  const full = walls.filter(
    ({ cell, number }) => number !== null && bulbsBeside(grid, marks, cell).length >= number,
  );
  const cells = full.flatMap(({ cell }) => grid.beside[cell]!);
  return new Set(cells.filter((cell) => marks[cell] === 'empty' && !isLit[cell]));
}

/** What is left to do once the numbers look right, as a few dark cells are easy to miss. */
export function describeState(puzzle: LightUpPuzzle, { marks }: FillState): string | null {
  const grid = gridOf(puzzle);
  if (findClashes(grid, marks).length > 0) return 'Bulbs shine on each other';
  const isRight = puzzle.walls.every(
    ({ cell, number }) => number === null || bulbsBeside(grid, marks, cell).length === number,
  );
  if (!isRight || !marks.includes('filled')) return null;
  const isLit = findLit(grid, marks);
  const dark = marks.filter((_, cell) => !grid.isWall[cell] && !isLit[cell]).length;
  if (dark === 0) return null;
  return dark === 1 ? '1 cell is still dark' : `${dark} cells are still dark`;
}
