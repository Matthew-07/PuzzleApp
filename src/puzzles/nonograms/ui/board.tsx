import { useEffect, useId, useMemo, useRef, useState } from 'preact/hooks';
import { cellsBetween, toBaseline, type Cell } from '../../../board/geometry';
import { useCursor } from '../../../board/use-cursor';
import { useZoom } from '../../../board/use-zoom';
import type { BoardProps } from '../../module';
import { applyMove, extendStroke, findSettled, ruledOutCells } from '../play';
import type { Mark, NonogramMove, NonogramPuzzle, NonogramState } from '../types';
import { Clues, measureClues } from './clues';

/** On smaller boards the cells are large enough as they are. */
export const canZoom = (size: number) => size >= 12;

/** A finger or mouse button held down. */
interface Stroke {
  pointerId: number;
  start: Cell;
  /** Which way it goes, decided by the first other cell it reaches. */
  along: 'row' | 'column' | null;
  /** With every cell it has passed, also after turning back. */
  move: NonogramMove;
}

export function NonogramBoard({
  puzzle,
  state,
  since,
  mistakes,
  autoCross,
  locked,
  isToolOn = false,
  onMove,
}: BoardProps<NonogramPuzzle, NonogramState, NonogramMove>) {
  const { size } = puzzle;
  const clip = useId();
  const stroke = useRef<Stroke | null>(null);
  /** The stroke in progress. It becomes a move, and one step to undo, when it ends. */
  const [preview, setPreview] = useState<Stroke | null>(null);
  const { cursor, hideCursor, keys } = useCursor(size, locked, (cell) => onMove(startMove(cell)));
  const zoom = useZoom(size, canZoom(size) && !locked, () => follow(null));
  const { view } = zoom;

  const { marks } = preview ? applyMove(puzzle, state, preview.move) : state;
  const automatic = useMemo(
    () => (autoCross ? ruledOutCells(puzzle, marks) : new Set<number>()),
    [puzzle, marks, autoCross],
  );
  const settled = useMemo(
    () => findSettled(puzzle, marks.map((mark, cell) => (automatic.has(cell) ? 'cross' : mark))),
    [puzzle, marks, automatic],
  );
  const wrong = new Set(mistakes.flatMap((mistake) => ('cell' in mistake ? [mistake.cell] : [])));
  const { left, top } = useMemo(() => measureClues(puzzle), [puzzle]);
  const lines = useMemo(() => linePaths(size), [size]);
  const indexOf = ({ row, column }: Cell) => row * size + column;

  /** The first cell of a stroke. One that starts on a mark erases that kind. */
  function startMove(cell: number): NonogramMove {
    const from = state.marks[cell]!;
    const mark = from !== 'empty' ? 'empty' : isToolOn ? 'cross' : 'filled';
    return extendStroke(puzzle, state, { cells: [], mark }, [cell], from, autoCross);
  }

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

  function follow(next: Stroke | null): void {
    stroke.current = next;
    setPreview(next);
  }

  function onPointerDown(event: PointerEvent): void {
    if (locked || stroke.current || event.button !== 0 || zoom.isZooming()) return;
    (event.currentTarget as Element).setPointerCapture(event.pointerId);
    hideCursor();
    const start = locate(event);
    const move = startMove(indexOf(start));
    follow({ pointerId: event.pointerId, start, along: null, move });
  }

  function onPointerMove(event: PointerEvent): void {
    const active = stroke.current;
    if (active?.pointerId !== event.pointerId) return;
    const { start, move } = active;
    const at = locate(event);
    const [rows, columns] = [Math.abs(at.row - start.row), Math.abs(at.column - start.column)];
    if (!active.along && rows + columns === 0) return;
    const along = active.along ?? (columns >= rows ? 'row' : 'column');
    const end = along === 'row' ? { ...start, column: at.column } : { ...start, row: at.row };
    const passed = cellsBetween(start, end).map(indexOf);
    const from = state.marks[indexOf(start)]!;
    const longer = extendStroke(puzzle, state, move, passed, from, autoCross);
    if (along === active.along && longer.cells.length === move.cells.length) return;
    follow({ ...active, along, move: longer });
  }

  function onPointerUp(event: PointerEvent): void {
    const active = stroke.current;
    if (active?.pointerId !== event.pointerId) return;
    follow(null);
    onMove(active.move);
  }

  // A stroke must not outlive the puzzle it started on, or the tool it started with.
  useEffect(() => follow(null), [puzzle, isToolOn]);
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
              const place = { key: cell, cell, x: cell % size, y: Math.floor(cell / size) };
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
        {preview?.along && preview.move.mark !== 'empty' && preview.move.cells.length > 0 && (
          <text class="stroke-length" x={-left / 2} y={-top / 2 + 1.1 * toBaseline}>
            {measureRun(marks, preview, size)}
          </text>
        )}
        {/* Input is measured against this rectangle, which matches the cells in view exactly. */}
        <rect
          ref={zoom.area}
          class="board-input"
          width={size}
          height={size}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={() => follow(null)}
        />
      </svg>
    </div>
  );
}

/** How long the run is that the stroke is part of, with the marks that were already there. */
function measureRun(marks: readonly Mark[], { along, move }: Stroke, size: number): number {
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

interface MarkProps {
  cell: number;
  x: number;
  y: number;
  /** An extra class to change how it looks. */
  look: string;
}

function Filled({ cell, x, y, look }: MarkProps) {
  // Mistakes are also smaller, so colour isn't the only sign.
  const inset = look === 'mark-wrong' ? 0.2 : 0.06;
  return (
    <rect
      class={`mark-filled ${look}`}
      data-cell={cell}
      x={x + inset}
      y={y + inset}
      width={1 - 2 * inset}
      height={1 - 2 * inset}
      rx="0.1"
    />
  );
}

function Cross({ cell, x, y, look }: MarkProps) {
  return (
    <path
      class={`mark-cross ${look}`}
      data-cell={cell}
      d={`M${x + 0.32} ${y + 0.32}l.36 .36m0-.36-.36 .36`}
    />
  );
}
