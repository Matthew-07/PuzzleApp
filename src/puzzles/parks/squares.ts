import {
  allows,
  makeStep,
  openCells,
  type Progress,
} from './progress';
import type { FoundStep } from './types';

/**
 * A 2×2 square holds at most one piece. So if the open cells of two neighbouring rows fit
 * in as many squares as the rows need pieces, every square has exactly one. Columns work
 * the same way.
 */
export function findSquares(progress: Progress): FoundStep[] {
  const { size } = progress.grid;
  const steps: FoundStep[] = [];
  for (const firstLine of [0, size]) {
    for (let line = firstLine; line < firstLine + size - 1; line++) {
      const step = findInLines(progress, line, line + 1);
      if (step) steps.push(step);
    }
  }
  return steps;
}

export function findInLines(progress: Progress, first: number, second: number): FoundStep | null {
  const { grid, needed } = progress;
  // With one line finished, the other's own ways of taking its pieces say all there is.
  if (needed[first]! <= 0 || needed[second]! <= 0) return null;
  const evidence = [...openCells(progress, first), ...openCells(progress, second)];

  // Open cells by their position along the pair of lines.
  const slices: number[][] = Array.from({ length: grid.size }, () => []);
  for (const cell of evidence) {
    slices[first < grid.size ? cell % grid.size : Math.floor(cell / grid.size)]!.push(cell);
  }
  const { squares, spare } = split(slices);
  if (squares.length !== needed[first]! + needed[second]!) return null;

  const eliminated = new Set(spare);
  progress.open.forEach((open, cell) => {
    if (!open) return;
    // A piece here would leave one of the squares without any.
    const blocked = squares.some(
      (square) =>
        !square.includes(cell) && !square.some((own) => allows(progress, cell, [own], needed)),
    );
    if (blocked) eliminated.add(cell);
  });
  for (let group = 0; group < needed.length; group++) {
    if (group === first || group === second || needed[group]! <= 0) continue;
    // If a group contains enough whole squares, they take all the pieces it needs.
    const inside = squares.filter((square) =>
      square.every((cell) => grid.groupsOf[cell]!.includes(group)),
    );
    if (inside.length !== needed[group]) continue;
    const covered = inside.flat();
    for (const cell of openCells(progress, group)) if (!covered.includes(cell)) eliminated.add(cell);
  }
  const placed = squares.filter((square) => square.length === 1).flat();
  if (eliminated.size + placed.length === 0) return null;
  return makeStep(progress, 'squares', {
    effort: squares.length,
    groups: [first, second],
    evidence,
    squares,
    placed,
    eliminated: [...eliminated].filter((cell) => !placed.includes(cell)),
  });
}

/**
 * Covers the open cells with as few squares as possible. An even run of slices splits
 * into pairs. An odd run of 2n + 1 needs n + 1 squares, which only fit n + 1 pieces if
 * they are in every other slice, so the slices between are spare.
 */
function split(slices: number[][]): { squares: number[][]; spare: number[] } {
  const squares: number[][] = [];
  const spare: number[] = [];
  let start = 0;
  while (start < slices.length) {
    let end = start;
    while (end < slices.length && slices[end]!.length > 0) end++;
    const isOdd = (end - start) % 2 === 1;
    for (let index = start; index < end; index += 2) {
      if (isOdd) {
        squares.push(slices[index]!);
        if (index + 1 < end) spare.push(...slices[index + 1]!);
      } else {
        squares.push([...slices[index]!, ...slices[index + 1]!]);
      }
    }
    start = end + 1;
  }
  return { squares, spare };
}
