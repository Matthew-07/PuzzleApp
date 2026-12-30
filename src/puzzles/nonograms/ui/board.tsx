import { useEffect, useId, useMemo } from 'preact/hooks';
import { toBaseline, type Cell } from '../../../board/geometry';
import { Cross, Filled } from '../../../board/marks';
import { useCursor } from '../../../board/use-cursor';
import { useFilling } from '../../../board/use-filling';
import { useZoom } from '../../../board/use-zoom';
import type { FillMark, FillMove, FillState } from '../../filling';
import type { BoardProps } from '../../module';
import { findSettled, ruledOutCells } from '../play';
import type { NonogramPuzzle } from '../types';
import { Clues, measureClues } from './clues';

/** On smaller boards the cells are large enough as they are. */
export const canZoom = (size: number) => size >= 12;

export function NonogramBoard({
  puzzle,
  state,
  since,
  mistakes,
  autoCross,
  locked,
  isToolOn = false,
  onMove,
}: BoardProps<NonogramPuzzle, FillState, FillMove>) {
  const { size } = puzzle;
  const clip = useId();
  const zoom = useZoom(size, canZoom(size) && !locked, () => draw.cancel());
  const { view } = zoom;
  const ruledOut = (from: readonly FillMark[]) =>
    autoCross ? ruledOutCells(puzzle, from) : new Set<number>();
  const draw = useFilling({
    puzzle,
    marks: state.marks,
    rules: { ruledOut, crossesFirst: isToolOn },
    locked,
    isStraight: true,
    locate,
    onMove,
  });
  const { marks, stroke } = draw;
  const { cursor, hideCursor, keys } = useCursor(size, locked, draw.tap);
  const automatic = useMemo(() => ruledOut(marks), [puzzle, marks, autoCross]);
  const settled = useMemo(
    () => findSettled(puzzle, marks.map((mark, cell) => (automatic.has(cell) ? 'cross' : mark))),
    [puzzle, marks, automatic],
  );
  const wrong = new Set(mistakes.flatMap((mistake) => ('cell' in mistake ? [mistake.cell] : [])));
  const { left, top } = useMemo(() => measureClues(puzzle), [puzzle]);
  const lines = useMemo(() => linePaths(size), [size]);

  /** The closest cell in view, so that a stroke can go past the edge of the board. */
  function locate(event: PointerEvent): Cell {
    const box = (event.currentTarget as Element).getBoundingClientRect();
    const find = (part: number, from: number) =>
      Math.floor(from + (Math.max(0, Math.min(0.999, part)) * size) / view.scale);
    return {
      row: find((event.clientY - box.top) / box.height, view.y),
      column: find((event.clientX - box.left) / box.width, view.x),
    };
  }

  function onPointerDown(event: PointerEvent): void {
    if (zoom.isZooming()) return;
    hideCursor();
    draw.handlers.onPointerDown(event);
  }

  // A solved puzzle is there to be looked at.
  useEffect(zoom.showAll, [puzzle, locked]);

  return (
    <div class="board-keys" {...keys} {...zoom.fingers}>
      <svg
        class="board"
        viewBox={`${-left} ${-top} ${size + left + 0.08} ${size + top + 0.08}`}
        role="img"
        aria-label={`Nonogram, ${size} by ${size}`}
      >
        <Clues puzzle={puzzle} settled={settled} view={view} />
        <clipPath id={clip}>
          <rect width={size} height={size} rx="0.2" />
        </clipPath>
        <g clip-path={`url(#${clip})`}>
          <rect class="board-paper" width={size} height={size} />
          <g transform={`scale(${view.scale}) translate(${-view.x} ${-view.y})`}>
            {marks.map((mark, cell) => {
              const isNew = since && since.marks[cell] !== mark;
              const look = wrong.has(cell) ? 'mark-wrong' : isNew ? 'mark-new' : '';
              const place = { key: cell, cell, size };
              if (mark === 'filled') return <Filled {...place} look={look} />;
              if (mark === 'cross') return <Cross {...place} look={look} />;
              return automatic.has(cell) ? <Cross {...place} look="mark-automatic" /> : null;
            })}
            <path class="board-grid" d={lines.thin} />
            <path class="board-borders" d={lines.thick} />
            {cursor !== null && (
              <rect
                class="board-cursor"
                x={(cursor % size) + 0.08}
                y={Math.floor(cursor / size) + 0.08}
                width="0.84"
                height="0.84"
                rx="0.12"
              />
            )}
          </g>
        </g>
        <rect class="board-outline" width={size} height={size} rx="0.2" />
        {stroke?.along && stroke.move.cells.length > 0 && (
          <text class="stroke-length" x={-left / 2} y={-top / 2 + 1.1 * toBaseline}>
            {measureRun(marks, stroke.along, stroke.move, size)}
          </text>
        )}
        {/* Input is measured against this rectangle, which matches the cells in view exactly. */}
        <rect
          ref={zoom.area}
          class="board-input"
          width={size}
          height={size}
          {...draw.handlers}
          onPointerDown={onPointerDown}
        />
      </svg>
    </div>
  );
}

/** How long the run is that the stroke is part of, with the marks that were already there. */
function measureRun(
  marks: readonly FillMark[],
  along: 'row' | 'column',
  move: FillMove,
  size: number,
): number {
  const last = move.cells.at(-1)!;
  const [row, column] = [Math.floor(last / size), last % size];
  const line = Array.from({ length: size }, (_, at) =>
    along === 'row' ? marks[row * size + at] : marks[at * size + column],
  );
  const from = along === 'row' ? column : row;
  const before = line.slice(0, from).findLastIndex((mark) => mark !== move.mark);
  const after = line.findIndex((mark, at) => at > from && mark !== move.mark);
  return (after < 0 ? size : after) - before - 1;
}

/**
 * Some lines are thicker, to make counting easier. Up to four cells can be seen at a glance,
 * so they are four apart if that fits, and otherwise five.
 */
function linePaths(size: number): { thin: string; thick: string } {
  const group = size % 4 === 0 ? 4 : 5;
  let [thin, thick] = ['', ''];
  for (let line = 1; line < size; line++) {
    const path = `M${line} 0v${size}M0 ${line}h${size}`;
    if (line % group === 0) thick += path;
    else thin += path;
  }
  return { thin, thick };
}
