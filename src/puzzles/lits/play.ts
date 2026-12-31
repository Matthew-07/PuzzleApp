import type { FillMark, FillState } from '../filling';
import type { Mistake } from '../types';
import { findShape, squaresAround, type Shape } from './pieces';
import type { LitsPuzzle } from './types';

/** The filled cells of each area. */
function filledByArea({ areas }: LitsPuzzle, marks: readonly FillMark[]): number[][] {
  const filled: number[][] = Array.from({ length: Math.max(...areas) + 1 }, () => []);
  marks.forEach((mark, cell) => {
    if (mark === 'filled') filled[areas[cell]!]!.push(cell);
  });
  return filled;
}

export interface Piece {
  shape: Shape;
  /** In ascending order. */
  cells: number[];
}

/** The piece in each area where exactly one is filled, right or wrong, and otherwise null. */
export function findPieces(puzzle: LitsPuzzle, marks: readonly FillMark[]): (Piece | null)[] {
  return filledByArea(puzzle, marks).map((cells) => {
    const shape = findShape(puzzle.size, cells);
    return shape && { shape, cells };
  });
}

/** Whether a 2×2 square is full once this cell is filled. */
const completesSquare = (size: number, marks: readonly FillMark[], cell: number) =>
  squaresAround(size, [cell]).some((square) =>
    square.every((each) => each === cell || marks[each] === 'filled'),
  );

/**
 * Empty cells that can't be filled: left over in an area that has four filled cells, or the
 * last one of a 2×2 square. For drawing automatic crosses, which are never stored, so they
 * vanish by themselves with their reason.
 */
export function ruledOutCells(puzzle: LitsPuzzle, marks: readonly FillMark[]): Set<number> {
  const isFull = filledByArea(puzzle, marks).map((cells) => cells.length >= 4);
  return new Set(
    marks.flatMap((mark, cell) =>
      mark === 'empty' &&
      (isFull[puzzle.areas[cell]!] || completesSquare(puzzle.size, marks, cell))
        ? [cell]
        : [],
    ),
  );
}

/**
 * Every filled cell that is part of a full 2×2 square, of an area with too many of them or
 * with four that aren't a piece, or of two equal pieces that touch.
 */
export function findConflicts(puzzle: LitsPuzzle, { marks }: FillState): Mistake[] {
  const { size, areas } = puzzle;
  const filled = filledByArea(puzzle, marks);
  const pieces = findPieces(puzzle, marks);
  const isTouchingEqual = (piece: Piece) =>
    pieces.some(
      (other) =>
        other !== piece &&
        other?.shape === piece.shape &&
        other.cells.some((a) => piece.cells.some((b) => isBeside(size, a, b))),
    );
  const isAreaWrong = filled.map((cells, area) => {
    const piece = pieces[area]!;
    return piece ? isTouchingEqual(piece) : cells.length >= 4;
  });
  return marks.flatMap((mark, cell) =>
    mark === 'filled' && (isAreaWrong[areas[cell]!] || completesSquare(size, marks, cell))
      ? [{ cell }]
      : [],
  );
}

const isBeside = (size: number, a: number, b: number): boolean =>
  Math.abs((a % size) - (b % size)) + Math.abs(Math.floor(a / size) - Math.floor(b / size)) === 1;
