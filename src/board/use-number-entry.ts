import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import {
  findEraseMove,
  pressKey,
  tapCell,
  type Entry,
  type EntryContext,
  type EntryResult,
  type NumberMove,
} from '../puzzles/numbers';
import { cellAt, wholeBoard } from './geometry';
import { pointAt } from './locate';

/** A finger or mouse button held down. */
interface Touch {
  pointerId: number;
  start: number;
  /** Where it is now, or null beside the board. */
  cell: number | null;
}

interface Options extends EntryContext {
  entry: Entry | null;
  locked: boolean;
  onEntry(entry: Entry | null): void;
  onMove(move: NumberMove): void;
}

const arrows: Record<string, [columns: number, rows: number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

/** Lets touches and the keyboard select cells of a number board and write in them. */
export function useNumberEntry(options: Options) {
  const { puzzle, state, entry, locked, onEntry, onMove } = options;
  const { size } = puzzle;
  const active = useRef<Touch | null>(null);
  const [touch, setTouch] = useState<Touch | null>(null);

  function follow(next: Touch | null): void {
    active.current = next;
    setTouch(next);
  }

  function apply({ entry: next, move }: EntryResult): void {
    onEntry(next);
    if (move) onMove(move);
  }

  function locate(event: PointerEvent): number | null {
    const { x, y } = pointAt(event, wholeBoard, size);
    const cell = cellAt(x, y, size);
    return cell && cell.row * size + cell.column;
  }

  function onPointerDown(event: PointerEvent): void {
    const cell = locate(event);
    if (locked || cell === null || active.current || event.button !== 0) return;
    (event.currentTarget as Element).setPointerCapture(event.pointerId);
    follow({ pointerId: event.pointerId, start: cell, cell });
  }

  function onPointerMove(event: PointerEvent): void {
    const current = active.current;
    if (current?.pointerId !== event.pointerId) return;
    const cell = locate(event);
    if (cell !== current.cell) follow({ ...current, cell });
  }

  function onPointerUp(event: PointerEvent): void {
    const current = active.current;
    if (current?.pointerId !== event.pointerId) return;
    follow(null);
    const { start, cell } = current;
    // Sliding looks for a cell to select. With a digit picked up, it means a change of mind.
    const isPicked = entry !== null && !('cell' in entry);
    if (cell !== null && (cell === start || !isPicked)) apply(tapCell(options, entry, cell));
  }

  function onKeyDown(event: KeyboardEvent): void {
    if (locked || event.ctrlKey || event.metaKey || event.altKey) return;
    const selected = entry && 'cell' in entry ? entry.cell : null;
    const arrow = arrows[event.key];
    // By its place on the keyboard, as shift turns the digits into other characters.
    const digit = Number(/^(?:Digit|Numpad)([1-9])$/.exec(event.code)?.[1] ?? 0);
    if (arrow) {
      const from = selected ?? 0;
      const [column, row] = [(from % size) + arrow[0], Math.floor(from / size) + arrow[1]];
      const isInside = column >= 0 && row >= 0 && column < size && row < size;
      onEntry({ cell: selected !== null && isInside ? row * size + column : from });
    } else if (digit > 0 && digit <= size) {
      apply(pressKey(options, entry, { digit, isNote: event.shiftKey }));
    } else if (event.key === 'Backspace' || event.key === 'Delete') {
      const move = findEraseMove(puzzle, state, entry);
      if (move) onMove(move);
    } else if (event.key === 'Escape') onEntry(null);
    else return;
    event.preventDefault();
  }

  // A touch must not outlive the puzzle it started on.
  useLayoutEffect(() => () => follow(null), [puzzle, locked]);

  const isSelecting = entry === null || 'cell' in entry;
  return {
    /** With the cell under the finger, before it is lifted. */
    entry: touch?.cell != null && isSelecting ? { cell: touch.cell } : entry,
    keys: { tabIndex: 0, onKeyDown },
    handlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerCancel: () => follow(null),
    },
  };
}
