import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { cellAt, cellsBetween, type Cell } from '../../../board/geometry';
import type { BoardProps } from '../../module';
import { applyMove, ruledOutCells } from '../play';
import type { Mark, ParksMove, ParksPuzzle, ParksState } from '../types';
import { columnOf, Drawing, MarkShape, rowOf } from './drawing';

const nextMark: Record<Mark, Mark> = { empty: 'cross', cross: 'piece', piece: 'empty' };

/** A finger or mouse button held down. */
interface Stroke {
  pointerId: number;
  start: Cell;
  last: Cell;
  dragged: boolean;
  /** What a drag writes, or null if it started on a piece. */
  paint: 'cross' | 'empty' | null;
  cells: Set<number>;
}

export function ParksBoard({
  puzzle,
  state,
  since,
  mistakes,
  autoCross,
  locked,
  onMove,
}: BoardProps<ParksPuzzle, ParksState, ParksMove>) {
  const { size } = puzzle;
  const stroke = useRef<Stroke | null>(null);
  /** A drag in progress. It becomes a move, and one step to undo, when it ends. */
  const [preview, setPreview] = useState<ParksMove | null>(null);
  /** Where the keyboard is, once it has been used. */
  const [cursor, setCursor] = useState<number | null>(null);

  const { marks } = preview ? applyMove(puzzle, state, preview) : state;
  const automatic = useMemo(
    () => new Set(autoCross ? ruledOutCells(puzzle, { marks }) : []),
    [puzzle, marks, autoCross],
  );
  const wrong = new Set(mistakes);
  const indexOf = ({ row, column }: Cell) => row * size + column;

  function cycle(cell: number): void {
    // An automatic cross looks like a cross, so a tap on it goes on to a piece.
    const shown = marks[cell] === 'empty' && automatic.has(cell) ? 'cross' : marks[cell]!;
    onMove({ cells: [cell], mark: nextMark[shown] });
  }

  function locate(event: PointerEvent): Cell | null {
    const box = (event.currentTarget as Element).getBoundingClientRect();
    return cellAt(
      ((event.clientX - box.left) / box.width) * size,
      ((event.clientY - box.top) / box.height) * size,
      size,
    );
  }

  function onPointerDown(event: PointerEvent): void {
    const cell = locate(event);
    if (locked || !cell || stroke.current || event.button !== 0) return;
    (event.currentTarget as Element).setPointerCapture(event.pointerId);
    setCursor(null);
    // A drag from an empty cell marks; from a cross it clears. Pieces never change.
    const from = marks[indexOf(cell)];
    stroke.current = {
      pointerId: event.pointerId,
      start: cell,
      last: cell,
      dragged: false,
      paint: from === 'empty' ? 'cross' : from === 'cross' ? 'empty' : null,
      cells: new Set(),
    };
  }

  function onPointerMove(event: PointerEvent): void {
    const current = stroke.current;
    const cell = current?.pointerId === event.pointerId ? locate(event) : null;
    if (!current || !cell || indexOf(cell) === indexOf(current.last)) return;

    const passed = cellsBetween(current.last, cell);
    if (!current.dragged) passed.unshift(current.start);
    current.dragged = true;
    current.last = cell;
    if (!current.paint) return;
    for (const each of passed) {
      const index = indexOf(each);
      const mark = state.marks[index];
      if (mark !== 'piece' && mark !== current.paint) current.cells.add(index);
    }
    setPreview({ cells: [...current.cells], mark: current.paint });
  }

  function onPointerUp(event: PointerEvent): void {
    const current = stroke.current;
    if (current?.pointerId !== event.pointerId) return;
    stroke.current = null;
    setPreview(null);
    if (!current.dragged) cycle(indexOf(current.start));
    else if (current.paint) onMove({ cells: [...current.cells], mark: current.paint });
  }

  function onPointerCancel(): void {
    stroke.current = null;
    setPreview(null);
  }

  // A drag must not outlive the puzzle it started on.
  useEffect(onPointerCancel, [puzzle]);

  function onKeyDown(event: KeyboardEvent): void {
    if (locked || event.ctrlKey || event.metaKey || event.altKey) return;
    const at = cursor ?? 0;
    const row = rowOf(at, size);
    const column = columnOf(at, size);
    const moves: Record<string, number> = {
      ArrowUp: row > 0 ? at - size : at,
      ArrowDown: row < size - 1 ? at + size : at,
      ArrowLeft: column > 0 ? at - 1 : at,
      ArrowRight: column < size - 1 ? at + 1 : at,
    };
    const target = moves[event.key];
    if (target !== undefined) setCursor(cursor === null ? at : target);
    else if ((event.key === ' ' || event.key === 'Enter') && cursor !== null) cycle(cursor);
    else return;
    event.preventDefault();
  }

  return (
    <div class="board-keys" tabIndex={0} onKeyDown={onKeyDown} onBlur={() => setCursor(null)}>
      <Drawing puzzle={puzzle} label={`Parks board, ${size} by ${size}`}>
        {marks.map((mark, cell) => {
          const shared = { key: cell, cell, size };
          const isNew = since && since.marks[cell] !== mark;
          const look = wrong.has(cell) ? 'mark-wrong' : isNew ? 'mark-new' : '';
          if (mark !== 'empty') return <MarkShape {...shared} kind={mark} look={look} />;
          return automatic.has(cell) ? (
            <MarkShape {...shared} kind="cross" look="mark-automatic" />
          ) : null;
        })}
        {cursor !== null && (
          <rect
            class="board-cursor"
            x={columnOf(cursor, size) + 0.08}
            y={rowOf(cursor, size) + 0.08}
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
          onPointerCancel={onPointerCancel}
        />
      </Drawing>
    </div>
  );
}
