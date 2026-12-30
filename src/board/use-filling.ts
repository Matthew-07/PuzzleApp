import { useEffect, useRef, useState } from 'preact/hooks';
import {
  extendStroke,
  markAfterTap,
  markOfStroke,
  paint,
  type FillMark,
  type FillMove,
  type FillRules,
} from '../puzzles/filling';
import { cellsBetween, type Cell } from './geometry';

/** Taps on the same cell within this time, in milliseconds, are one step to undo. */
const quickly = 500;

/** A finger or mouse button held down. */
interface Stroke {
  pointerId: number;
  start: Cell;
  last: Cell;
  /** Whether it has left the first cell. If not, it is a tap. */
  isDrag: boolean;
  /** For straight strokes: which way it goes, decided by the first other cell it reaches. */
  along: 'row' | 'column' | null;
  /** With every cell it has drawn, also after turning back. */
  move: FillMove;
}

interface Options {
  puzzle: { size: number };
  marks: readonly FillMark[];
  rules: FillRules;
  locked: boolean;
  /** Whether strokes stay in one row or column. */
  isStraight: boolean;
  /** The cell at a pointer, or null if it is outside the board. */
  locate(event: PointerEvent): Cell | null;
  onMove(move: FillMove, joinsLast: boolean): void;
}

/** Lets taps and strokes fill cells and cross them out. */
export function useFilling(options: Options) {
  const { puzzle, marks, rules, locked, isStraight, locate, onMove } = options;
  const active = useRef<Stroke | null>(null);
  /** The stroke in progress. It becomes a move, and one step to undo, when it ends. */
  const [stroke, setStroke] = useState<Stroke | null>(null);
  /** The last tap, with the mark that was there before it and any that it continued. */
  const lastTap = useRef<{ cell: number; at: number; before: FillMark } | null>(null);
  const indexOf = ({ row, column }: Cell) => row * puzzle.size + column;

  function follow(next: Stroke | null): void {
    active.current = next;
    setStroke(next);
  }
  const cancel = () => follow(null);

  function tap(cell: number): void {
    const mark = markAfterTap(marks, cell, rules);
    if (mark === null) return;
    const now = performance.now();
    const last = lastTap.current;
    const joinsLast = last?.cell === cell && now - last.at < quickly;
    const before = joinsLast ? last.before : marks[cell]!;
    // Back at the start there is no step left that another tap could join.
    lastTap.current = mark === before ? null : { cell, at: now, before };
    onMove({ cells: [cell], mark }, joinsLast);
  }

  function onPointerDown(event: PointerEvent): void {
    const cell = locate(event);
    if (locked || !cell || active.current || event.button !== 0) return;
    (event.currentTarget as Element).setPointerCapture(event.pointerId);
    const start = indexOf(cell);
    const empty = { cells: [], mark: markOfStroke(marks, start, rules) };
    follow({
      pointerId: event.pointerId,
      start: cell,
      last: cell,
      isDrag: false,
      along: null,
      move: extendStroke(marks, empty, start, [start], rules),
    });
  }

  function onPointerMove(event: PointerEvent): void {
    const current = active.current;
    const cell = current?.pointerId === event.pointerId ? locate(event) : null;
    if (!current || !cell || indexOf(cell) === indexOf(current.last)) return;
    const { start, last, move } = current;
    const isWide = Math.abs(cell.column - start.column) >= Math.abs(cell.row - start.row);
    const along = current.along ?? (isWide ? 'row' : 'column');
    const end = along === 'row' ? { ...start, column: cell.column } : { ...start, row: cell.row };
    const passed = isStraight ? cellsBetween(start, end) : cellsBetween(last, cell);
    follow({
      ...current,
      last: cell,
      isDrag: true,
      along,
      move: extendStroke(marks, move, indexOf(start), passed.map(indexOf), rules),
    });
  }

  function onPointerUp(event: PointerEvent): void {
    const current = active.current;
    if (current?.pointerId !== event.pointerId) return;
    cancel();
    if (!current.isDrag) {
      tap(indexOf(current.start));
      return;
    }
    lastTap.current = null;
    if (current.move.cells.length > 0) onMove(current.move, false);
  }

  // A stroke must not outlive the puzzle it started on, or the tool it started with.
  useEffect(cancel, [puzzle, rules.crossesFirst]);

  return {
    /** With the stroke in progress. */
    marks: stroke ? paint(marks, stroke.move.cells, stroke.move.mark) : marks,
    stroke,
    tap,
    cancel,
    handlers: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: cancel },
  };
}
