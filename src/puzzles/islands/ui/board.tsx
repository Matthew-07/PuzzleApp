import { useEffect, useId, useMemo, useRef, useState } from 'preact/hooks';
import { cellAt, cellsBetween, toBaseline, type Cell } from '../../../board/geometry';
import { borderPath, gridPath } from '../../../board/lines';
import { Cross, Filled } from '../../../board/marks';
import { useCursor } from '../../../board/use-cursor';
import type { BoardProps } from '../../module';
import { applyMove, extendStroke, findFinished, ruledOutCells } from '../play';
import type { IslandsMove, IslandsPuzzle, IslandsState } from '../types';

const numberSize = 0.36;

/** A finger or mouse button held down. */
interface Stroke {
  pointerId: number;
  start: number;
  last: Cell;
  move: IslandsMove;
}

export function IslandsBoard({
  puzzle,
  state,
  since,
  mistakes,
  autoCross,
  locked,
  isToolOn = false,
  onMove,
}: BoardProps<IslandsPuzzle, IslandsState, IslandsMove>) {
  const { size, areas, numbers } = puzzle;
  const clip = useId();
  const stroke = useRef<Stroke | null>(null);
  /** The stroke in progress. It becomes a move, and one step to undo, when it ends. */
  const [preview, setPreview] = useState<IslandsMove | null>(null);
  const { cursor, hideCursor, keys } = useCursor(size, locked, (cell) => onMove(startMove(cell)));

  const { marks } = preview ? applyMove(puzzle, state, preview) : state;
  const automatic = useMemo(
    () => (autoCross ? ruledOutCells(puzzle, marks) : new Set<number>()),
    [puzzle, marks, autoCross],
  );
  const finished = useMemo(() => findFinished(puzzle, marks), [puzzle, marks]);
  const wrong = new Set(mistakes.flatMap((mistake) => ('cell' in mistake ? [mistake.cell] : [])));
  /** The cell that shows each area's number, if it has one. */
  const labels = useMemo(
    () => new Map(numbers.flatMap((each, area) => (each === null ? [] : [[areas.indexOf(area), area]]))),
    [puzzle],
  );
  const borders = useMemo(() => borderPath(size, areas), [puzzle]);
  const indexOf = ({ row, column }: Cell) => row * size + column;

  /** The first cell of a stroke. One that starts on a mark erases that kind. */
  function startMove(cell: number): IslandsMove {
    const mark = state.marks[cell] !== 'empty' ? 'empty' : isToolOn ? 'cross' : 'filled';
    return extendStroke(puzzle, state, { cells: [], mark }, [cell], cell, autoCross);
  }

  function locate(event: PointerEvent): Cell | null {
    const box = (event.currentTarget as Element).getBoundingClientRect();
    return cellAt(
      ((event.clientX - box.left) / box.width) * size,
      ((event.clientY - box.top) / box.height) * size,
      size,
    );
  }

  function follow(next: Stroke | null): void {
    stroke.current = next;
    setPreview(next && next.move);
  }

  function onPointerDown(event: PointerEvent): void {
    const cell = locate(event);
    if (locked || !cell || stroke.current || event.button !== 0) return;
    (event.currentTarget as Element).setPointerCapture(event.pointerId);
    hideCursor();
    const start = indexOf(cell);
    follow({ pointerId: event.pointerId, start, last: cell, move: startMove(start) });
  }

  function onPointerMove(event: PointerEvent): void {
    const active = stroke.current;
    const cell = active?.pointerId === event.pointerId ? locate(event) : null;
    if (!active || !cell || indexOf(cell) === indexOf(active.last)) return;
    const passed = cellsBetween(active.last, cell).map(indexOf);
    const move = extendStroke(puzzle, state, active.move, passed, active.start, autoCross);
    follow({ ...active, last: cell, move });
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
        viewBox={`-0.08 -0.08 ${size + 0.16} ${size + 0.16}`}
        role="img"
        aria-label={`Islands board, ${size} by ${size}`}
      >
        <clipPath id={clip}>
          <rect width={size} height={size} rx="0.4" />
        </clipPath>
        <g clip-path={`url(#${clip})`}>
          <rect class="board-paper" width={size} height={size} />
          <path class="board-grid" d={gridPath(size)} />
          {marks.map((mark, cell) => {
            const isNew = since && since.marks[cell] !== mark;
            const look = wrong.has(cell) ? 'mark-wrong' : isNew ? 'mark-new' : '';
            if (mark === 'filled') return <Filled key={cell} cell={cell} size={size} look={look} />;
            if (mark === 'empty' && !automatic.has(cell)) return null;
            return (
              // Out of the way of a number.
              <g key={cell} transform={labels.has(cell) ? 'translate(0.13 0.13)' : undefined}>
                <Cross cell={cell} size={size} look={mark === 'cross' ? look : 'mark-automatic'} />
              </g>
            );
          })}
          <path class="board-borders" d={borders} />
          {[...labels].map(([cell, area]) => {
            const looks = `${marks[cell] === 'filled' ? 'area-number-filled' : ''} ${finished[area] ? 'area-number-finished' : ''}`;
            return (
              <text
                key={area}
                class={`area-number ${looks}`}
                style={{ fontSize: `${numberSize}px` }}
                x={(cell % size) + 0.13}
                y={Math.floor(cell / size) + 0.27 + numberSize * toBaseline}
              >
                {numbers[area]}
              </text>
            );
          })}
        </g>
        <rect class="board-outline" width={size} height={size} rx="0.4" />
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
