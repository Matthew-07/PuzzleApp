import { useEffect, useId, useMemo, useRef, useState } from 'preact/hooks';
import { cellsBetween, type Cell } from '../../../board/geometry';
import { useCursor } from '../../../board/use-cursor';
import type { BoardProps } from '../../module';
import { applyMove, findFinished } from '../play';
import type { Mark, NonogramMove, NonogramPuzzle, NonogramState } from '../types';
import { Clues, measureClues } from './clues';

/** A finger or mouse button held down. */
interface Stroke {
  pointerId: number;
  start: Cell;
  /** Which way it goes, decided by the first other cell it reaches. */
  along: 'row' | 'column' | null;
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
  const { cursor, hideCursor, keys } = useCursor(size, locked, (cell) =>
    onMove({ cells: [cell], mark: markFrom(cell) }),
  );

  const { marks } = preview ? applyMove(puzzle, state, preview.move) : state;
  const finished = useMemo(() => findFinished(puzzle, { marks }), [puzzle, marks]);
  const wrong = new Set(mistakes.flatMap((mistake) => ('cell' in mistake ? [mistake.cell] : [])));
  const { left, top } = useMemo(() => measureClues(puzzle), [puzzle]);
  const lines = useMemo(() => linePaths(size), [size]);
  const indexOf = ({ row, column }: Cell) => row * size + column;
  const isRuledOut = (cell: number) =>
    autoCross && (finished.rows[Math.floor(cell / size)]! || finished.columns[cell % size]!);

  /** What a stroke starting here writes. One that starts on a mark erases that kind. */
  const markFrom = (cell: number): Mark =>
    state.marks[cell] !== 'empty' ? 'empty' : isToolOn ? 'cross' : 'filled';

  /** The closest cell, so that a stroke can go past the edge of the board. */
  function locate(event: PointerEvent): Cell {
    const box = (event.currentTarget as Element).getBoundingClientRect();
    const clamp = (part: number) => Math.max(0, Math.min(size - 1, Math.floor(part * size)));
    return {
      row: clamp((event.clientY - box.top) / box.height),
      column: clamp((event.clientX - box.left) / box.width),
    };
  }

  function follow(next: Stroke | null): void {
    stroke.current = next;
    setPreview(next);
  }

  function onPointerDown(event: PointerEvent): void {
    if (locked || stroke.current || event.button !== 0) return;
    (event.currentTarget as Element).setPointerCapture(event.pointerId);
    hideCursor();
    const start = locate(event);
    const cell = indexOf(start);
    const move = { cells: [cell], mark: markFrom(cell) };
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
    // Going back makes it shorter again. Cells with another mark stay as they are.
    const from = state.marks[indexOf(start)];
    const cells = [start, ...cellsBetween(start, end)]
      .map(indexOf)
      .filter((cell) => state.marks[cell] === from);
    if (along === active.along && cells.length === move.cells.length) {
      if (cells.at(-1) === move.cells.at(-1)) return;
    }
    follow({ ...active, along, move: { ...move, cells } });
  }

  function onPointerUp(event: PointerEvent): void {
    const active = stroke.current;
    if (active?.pointerId !== event.pointerId) return;
    follow(null);
    onMove(active.move);
  }

  // A stroke must not outlive the puzzle it started on, or the tool it started with.
  useEffect(() => follow(null), [puzzle, isToolOn]);

  return (
    <div class="board-keys" {...keys}>
      <svg
        class="board"
        viewBox={`${-left} ${-top} ${size + left + 0.08} ${size + top + 0.08}`}
        role="img"
        aria-label={`Nonogram, ${size} by ${size}`}
      >
        <Clues puzzle={puzzle} finished={finished} />
        <clipPath id={clip}>
          <rect width={size} height={size} rx="0.2" />
        </clipPath>
        <g clip-path={`url(#${clip})`}>
          <rect class="board-paper" width={size} height={size} />
          {marks.map((mark, cell) => {
            const isNew = since && since.marks[cell] !== mark;
            const look = wrong.has(cell) ? 'mark-wrong' : isNew ? 'mark-new' : '';
            const place = { key: cell, cell, x: cell % size, y: Math.floor(cell / size) };
            if (mark === 'filled') return <Filled {...place} look={look} />;
            if (mark === 'cross') return <Cross {...place} look={look} />;
            return isRuledOut(cell) ? <Cross {...place} look="mark-automatic" /> : null;
          })}
          <path class="board-grid" d={lines.thin} />
          <path class="board-borders" d={lines.thick} />
        </g>
        <rect class="board-outline" width={size} height={size} rx="0.2" />
        {preview?.along && preview.move.mark !== 'empty' && (
          <text class="stroke-length" x={-left / 2} y={-top / 2}>
            {measureRun(marks, preview, size)}
          </text>
        )}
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
        {/* Input is measured against this rectangle, which matches the cells exactly. */}
        <rect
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
function measureRun(marks: readonly Mark[], { start, along, move }: Stroke, size: number): number {
  const line = Array.from({ length: size }, (_, at) =>
    along === 'row' ? marks[start.row * size + at] : marks[at * size + start.column],
  );
  const from = along === 'row' ? start.column : start.row;
  const before = line.slice(0, from).findLastIndex((mark) => mark !== move.mark);
  const after = line.findIndex((mark, at) => at > from && mark !== move.mark);
  return (after < 0 ? size : after) - before - 1;
}

/** Every fifth line is thicker, to make counting easier. */
function linePaths(size: number): { thin: string; thick: string } {
  let [thin, thick] = ['', ''];
  for (let line = 1; line < size; line++) {
    const path = `M${line} 0v${size}M0 ${line}h${size}`;
    if (line % 5 === 0) thick += path;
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
