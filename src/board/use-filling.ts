import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import {
  extendStroke,
  paint,
  startStroke,
  type FillMark,
  type FillMove,
  type FillRules,
} from '../puzzles/filling';
import { cellsBetween, type Cell } from './geometry';

/** Touching the same cell again within this time, in milliseconds, continues the same step. */
const quickly = 500;
/** How long a finger rests on a cell to hold it, in milliseconds. */
const holding = 450;

/** A finger or mouse button held down. */
interface Stroke {
  pointerId: number;
  start: Cell;
  last: Cell;
  /** Whether it continues the tap before it, so that undo takes both back. */
  joinsLast: boolean;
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
  /** For holding a cell. Returns whether that means anything there, which drops the stroke. */
  onHold?(cell: number): boolean;
}

/** Lets taps and strokes fill cells and cross them out. */
export function useFilling(options: Options) {
  const { puzzle, marks, rules, locked, isStraight, locate, onMove, onHold } = options;
  const active = useRef<Stroke | null>(null);
  /** The stroke in progress. It becomes a move, and one step to undo, when it ends. */
  const [stroke, setStroke] = useState<Stroke | null>(null);
  /** The last tap, with the mark that was there before it and any that it continued. */
  const lastTap = useRef<{
    cell: number;
    at: number;
    before: FillMark;
    /** Whether the marks have changed because of it. */
    isShown: boolean;
  } | null>(null);
  const indexOf = ({ row, column }: Cell) => row * puzzle.size + column;

  function follow(next: Stroke | null): void {
    active.current = next;
    setStroke(next);
  }
  const hold = useRef(0);

  function cancel(): void {
    clearTimeout(hold.current);
    follow(null);
  }

  /** Whether a touch now continues the last tap. */
  const isQuick = (cell: number) =>
    lastTap.current?.cell === cell && performance.now() - lastTap.current.at < quickly;

  function finish(start: number, move: FillMove, joinsLast: boolean): void {
    const before = joinsLast ? lastTap.current!.before : marks[start]!;
    // After a drag, or back at the start, there is no tap left to continue.
    const canContinue = move.cells.length === 1 && move.cells[0] === start && move.mark !== before;
    lastTap.current = canContinue ? { cell: start, at: performance.now(), before, isShown: false } : null;
    if (move.cells.length > 0) onMove(move, joinsLast);
  }

  const tap = (cell: number) => finish(cell, startStroke(marks, cell, rules), isQuick(cell));

  function onPointerDown(event: PointerEvent): void {
    const cell = locate(event);
    if (locked || !cell || active.current || event.button !== 0) return;
    (event.currentTarget as Element).setPointerCapture(event.pointerId);
    const start = indexOf(cell);
    follow({
      pointerId: event.pointerId,
      start: cell,
      last: cell,
      joinsLast: isQuick(start),
      along: null,
      move: startStroke(marks, start, rules),
    });
    hold.current = window.setTimeout(() => {
      if (!onHold?.(start)) return;
      lastTap.current = null;
      cancel();
    }, holding);
  }

  function onPointerMove(event: PointerEvent): void {
    const current = active.current;
    const cell = current?.pointerId === event.pointerId ? locate(event) : null;
    if (!current || !cell || indexOf(cell) === indexOf(current.last)) return;
    clearTimeout(hold.current);
    const { start, last, move } = current;
    const isWide = Math.abs(cell.column - start.column) >= Math.abs(cell.row - start.row);
    const along = current.along ?? (isWide ? 'row' : 'column');
    const end = along === 'row' ? { ...start, column: cell.column } : { ...start, row: cell.row };
    const passed = isStraight ? cellsBetween(start, end) : cellsBetween(last, cell);
    follow({
      ...current,
      last: cell,
      along,
      move: extendStroke(marks, move, indexOf(start), passed.map(indexOf), rules),
    });
  }

  function onPointerUp(event: PointerEvent): void {
    const current = active.current;
    if (current?.pointerId !== event.pointerId) return;
    cancel();
    finish(indexOf(current.start), current.move, current.joinsLast);
  }

  // If the marks change once more, such as by undo, there is nothing left to continue. This can't
  // wait for the screen, as the next touch may come first.
  useLayoutEffect(() => {
    if (lastTap.current?.isShown) lastTap.current = null;
    else if (lastTap.current) lastTap.current.isShown = true;
  }, [marks]);
  // A stroke must not outlive the puzzle it started on, or the tool it started with.
  useLayoutEffect(() => cancel, [puzzle, rules.crossesFirst]);

  return {
    /** With the stroke in progress. */
    marks: stroke ? paint(marks, stroke.move.cells, stroke.move.mark) : marks,
    stroke,
    tap,
    cancel,
    handlers: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: cancel },
  };
}
