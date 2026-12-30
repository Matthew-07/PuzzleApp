import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { cellAt, cellsBetween, type Cell } from '../../../board/geometry';
import type { BoardProps } from '../../module';
import { applyMove, ruledOutCells, visibleOutlines } from '../play';
import type { Mark, ParksMove, ParksPuzzle, ParksState } from '../types';
import { columnOf, Drawing, MarkShape, rowOf } from './drawing';
import { connectionPath, findLevels, outlinePath } from './outlines';

const nextMark: Record<Mark, Mark> = { empty: 'cross', cross: 'piece', piece: 'empty' };

/** A finger or mouse button held down. */
interface Stroke {
  pointerId: number;
  start: Cell;
  last: Cell;
  dragged: boolean;
  /** What a drag writes: an outline, a mark, or null if it started on a piece. */
  paint: 'outline' | 'cross' | 'empty' | null;
  cells: Set<number>;
}

export function ParksBoard({
  puzzle,
  state,
  since,
  mistakes,
  autoCross,
  locked,
  isToolOn = false,
  onMove,
  onSelect,
}: BoardProps<ParksPuzzle, ParksState, ParksMove>) {
  const { size } = puzzle;
  const stroke = useRef<Stroke | null>(null);
  /** A drag in progress. It becomes a move, and one step to undo, when it ends. */
  const [preview, setPreview] = useState<ParksMove | null>(null);
  /** Where the keyboard is, once it has been used. */
  const [cursor, setCursor] = useState<number | null>(null);
  /** The id of the outline that taps change. It may be gone, such as after undoing it. */
  const [selected, setSelected] = useState<number | null>(null);

  const shown = preview ? applyMove(puzzle, state, preview) : state;
  const { marks } = shown;
  const automatic = useMemo(
    () => new Set(autoCross ? ruledOutCells(puzzle, { marks }) : []),
    [puzzle, marks, autoCross],
  );
  const wrong = new Set(mistakes.flatMap((mistake) => ('cell' in mistake ? [mistake.cell] : [])));
  const wrongOutlines = new Set(
    mistakes.flatMap((mistake) => ('note' in mistake ? [mistake.note] : [])),
  );
  const outlines = visibleOutlines(shown, automatic);
  const levels = findLevels(outlines.map(({ left }) => left));
  const current = isToolOn ? outlines.find(({ id }) => id === selected) : undefined;
  const isOpen = (cell: number) => marks[cell] === 'empty' && !automatic.has(cell);
  const newId = () => Math.max(0, ...state.outlines.map(({ id }) => id)) + 1;
  const indexOf = ({ row, column }: Cell) => row * size + column;

  useEffect(() => {
    if (!isToolOn) setSelected(null);
  }, [isToolOn]);
  useEffect(() => {
    onSelect?.(current ? { outline: current.id, cells: [] } : null);
  }, [current?.id]);

  function drawOutline(id: number, cells: number[]): void {
    onMove({ outline: id, cells });
    setSelected(id);
  }

  /** Adds the cell to the selected outline or takes it out, or selects another outline. */
  function tapOutline(cell: number): void {
    const others = outlines.filter(({ id, left }) => id !== current?.id && left.has(cell));
    if (current && isOpen(cell) && (current.left.has(cell) || others.length === 0)) {
      const { id, cells, left } = current;
      if (!left.has(cell)) drawOutline(id, [...cells, cell]);
      else drawOutline(id, left.size > 1 ? cells.filter((other) => other !== cell) : []);
    } else if (others.length > 0) {
      setSelected(others.at(-1)!.id);
    } else if (isOpen(cell)) {
      drawOutline(newId(), [cell]);
    }
  }

  const tap = (cell: number) => (isToolOn ? tapOutline(cell) : cycle(cell));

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
    const paint = from === 'empty' ? 'cross' : from === 'cross' ? 'empty' : null;
    stroke.current = {
      pointerId: event.pointerId,
      start: cell,
      last: cell,
      dragged: false,
      paint: isToolOn ? 'outline' : paint,
      cells: new Set(),
    };
  }

  function onPointerMove(event: PointerEvent): void {
    const active = stroke.current;
    const cell = active?.pointerId === event.pointerId ? locate(event) : null;
    if (!active || !cell || indexOf(cell) === indexOf(active.last)) return;

    const passed = cellsBetween(active.last, cell);
    if (!active.dragged) passed.unshift(active.start);
    active.dragged = true;
    active.last = cell;
    for (const each of passed) {
      const index = indexOf(each);
      const mark = state.marks[index];
      const changes =
        active.paint === 'outline' ? isOpen(index) : mark !== 'piece' && mark !== active.paint;
      if (changes) active.cells.add(index);
    }
    setPreview(moveFor(active));
  }

  function moveFor({ paint, cells }: Stroke): ParksMove | null {
    if (!paint) return null;
    if (paint !== 'outline') return { cells: [...cells], mark: paint };
    return cells.size > 0 ? { outline: newId(), cells: [...cells] } : null;
  }

  function onPointerUp(event: PointerEvent): void {
    const active = stroke.current;
    if (active?.pointerId !== event.pointerId) return;
    stroke.current = null;
    setPreview(null);
    const move = moveFor(active);
    if (!active.dragged) tap(indexOf(active.start));
    else if (move && 'outline' in move) drawOutline(move.outline, move.cells);
    else if (move) onMove(move);
  }

  function onPointerCancel(): void {
    stroke.current = null;
    setPreview(null);
  }

  // A drag must not outlive the puzzle it started on, or the tool it started with.
  useEffect(onPointerCancel, [puzzle, isToolOn]);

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
    else if ((event.key === ' ' || event.key === 'Enter') && cursor !== null) tap(cursor);
    else return;
    event.preventDefault();
  }

  return (
    <div class="board-keys" tabIndex={0} onKeyDown={onKeyDown} onBlur={() => setCursor(null)}>
      <Drawing puzzle={puzzle} label={`Parks board, ${size} by ${size}`}>
        {outlines.map(({ id, colour, left }, index) => {
          const isSelected = id === current?.id;
          const inset = 0.12 + 0.125 * levels[index]!;
          const ink = `var(--outline-${colour})`;
          const looks = `${isSelected ? 'outline-selected' : ''} ${wrongOutlines.has(id) ? 'outline-wrong' : ''}`;
          return (
            <g key={`outline-${id}`} data-outline={id}>
              <path
                class={`outline ${looks}`}
                style={{ stroke: ink, fill: isSelected ? ink : undefined }}
                d={outlinePath(left, size, inset)}
              />
              {isSelected && (
                <path
                  class="outline-connection"
                  style={{ stroke: ink }}
                  d={connectionPath(left, size, inset)}
                />
              )}
            </g>
          );
        })}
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
