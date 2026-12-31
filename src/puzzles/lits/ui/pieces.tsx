import { toBaseline } from '../../../board/geometry';
import type { FillMark } from '../../filling';
import type { Piece } from '../play';
import type { LitsPuzzle } from '../types';

/** How far pieces stay inside their cells, and how round their corners are. */
const inset = 0.1;
const corner = 0.18;
/** The same for what points a cell out. */
const pointer = { inset: 0.27, corner: 0.12 };

interface Props {
  puzzle: LitsPuzzle;
  marks: readonly FillMark[];
  /** The finished piece of each area, or null. */
  pieces: readonly (Piece | null)[];
  /** An extra class to point a cell out, or nothing. */
  lookOf: (cell: number) => string;
}

/**
 * Filled cells: those of one area that share an edge grow together. Once they are a piece, they
 * get the colour and the letter of its shape.
 */
export function Pieces({ puzzle: { size, areas }, marks, pieces, lookOf }: Props) {
  const filled = marks.flatMap((mark, cell) => (mark === 'filled' ? [cell] : []));
  const isJoined = (a: number, b: number) => areas[a] === areas[b] && marks[b] === 'filled';
  const [x, y] = [(cell: number) => cell % size, (cell: number) => Math.floor(cell / size)];
  const place = (cell: number, look: typeof pointer) => ({
    x: x(cell) + look.inset,
    y: y(cell) + look.inset,
    width: 1 - 2 * look.inset,
    height: 1 - 2 * look.inset,
    rx: look.corner,
  });

  /** What closes the gaps between a cell and those after it. */
  function join(cell: number): string {
    const [long, wide] = [2 * inset, 1 - 2 * inset];
    const right = x(cell) < size - 1 && isJoined(cell, cell + 1);
    const down = isJoined(cell, cell + size);
    const isSquare = right && down && isJoined(cell, cell + size + 1);
    // The first two cover the round corners on both sides.
    return (
      (right ? `M${x(cell) + 0.5} ${y(cell) + inset}h1v${wide}h-1z` : '') +
      (down ? `M${x(cell) + inset} ${y(cell) + 0.5}h${wide}v1h${-wide}z` : '') +
      (isSquare ? `M${x(cell) + 1 - inset} ${y(cell) + 1 - inset}h${long}v${long}h${-long}z` : '')
    );
  }

  return (
    <>
      {filled.map((cell) => {
        const shape = pieces[areas[cell]!]?.shape;
        return (
          <g key={cell} class={`lits-piece ${shape ? `lits-${shape}` : ''}`}>
            <path d={join(cell)} />
            <rect class="mark-filled" data-cell={cell} {...place(cell, { inset, corner })} />
          </g>
        );
      })}
      {filled.map((cell) => {
        const look = lookOf(cell);
        return look && <rect key={cell} class={`lits-pointer ${look}`} {...place(cell, pointer)} />;
      })}
      {pieces.map((piece, area) => {
        if (!piece) return null;
        const cell = findMiddle(size, piece.cells);
        return (
          <text key={area} class="lits-letter" x={x(cell) + 0.5} y={y(cell) + 0.5 + 0.5 * toBaseline}>
            {piece.shape}
          </text>
        );
      })}
    </>
  );
}

/** The first of the cells that has the most others beside it, where a letter looks at home. */
function findMiddle(size: number, cells: readonly number[]): number {
  const besideIt = (cell: number) =>
    cells.filter(
      (other) =>
        Math.abs((cell % size) - (other % size)) +
          Math.abs(Math.floor(cell / size) - Math.floor(other / size)) ===
        1,
    ).length;
  return cells.reduce((best, cell) => (besideIt(cell) > besideIt(best) ? cell : best));
}
