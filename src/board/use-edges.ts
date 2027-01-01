import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { markAlong, type EdgeMove } from '../puzzles/edges';
import { paint, type FillMark, type FillRules } from '../puzzles/filling';
import { edgesOnTrail, findEdge, followTrail, type Trail } from './edge-touch';
import type { Point } from './locate';

/** Touching the same edge again within this time, in milliseconds, continues the same step. */
const quickly = 500;

/** Edges are harder to hit than cells, so smaller boards already zoom. See `useZoom`. */
export const canZoomEdges = (size: number) => size >= 9;

/** A finger or mouse button held down. */
interface Touch {
  pointerId: number;
  trail: Trail;
  /** Whether it continues the tap before it, so that undo takes both back. */
  joinsLast: boolean;
}

interface Options {
  puzzle: { size: number };
  marks: readonly FillMark[];
  /** By edge. Edges that are ruled out have an automatic cross. */
  rules: FillRules;
  /** Edges that never change get no touches, which leaves more room for those around them. */
  canMark(edge: number): boolean;
  /** Adds edges that get the same mark along with those touched, as part of the same move. */
  alsoMark?: ((move: EdgeMove) => EdgeMove) | undefined;
  locked: boolean;
  /** Where a pointer is, in cells. It can be outside the board. */
  locate(event: PointerEvent): Point;
  onMove(move: EdgeMove, joinsLast: boolean): void;
}

/** Lets taps and strokes along the grid draw lines on edges and cross them out. */
export function useEdges(options: Options) {
  const { puzzle, marks, rules, canMark, alsoMark, locked, locate, onMove } = options;
  const { size } = puzzle;
  const active = useRef<Touch | null>(null);
  /** The touch in progress. It becomes a move, and one step to undo, when it ends. */
  const [touch, setTouch] = useState<Touch | null>(null);
  /** The last tap, with the mark that was there before it and any that it continued. */
  const lastTap = useRef<{
    edge: number;
    at: number;
    before: FillMark;
    /** Whether the marks have changed because of it. */
    isShown: boolean;
  } | null>(null);

  function follow(next: Touch | null): void {
    active.current = next;
    setTouch(next);
  }
  const cancel = () => follow(null);

  /** The edge that was tapped just now, if any. */
  const quickEdge = () =>
    lastTap.current && performance.now() - lastTap.current.at < quickly
      ? lastTap.current.edge
      : null;

  function moveAlong(edges: readonly number[]): EdgeMove {
    const move = markAlong(marks, edges, rules);
    return alsoMark && move.edges.length > 0 ? alsoMark(move) : move;
  }
  const edgesOf = (trail: Trail) => edgesOnTrail(size, trail).filter(canMark);

  function finish(edges: readonly number[], joinsLast: boolean): void {
    const move = moveAlong(edges);
    const [edge] = move.edges;
    if (edge === undefined) {
      lastTap.current = null;
      return;
    }
    const before = joinsLast ? lastTap.current!.before : marks[edge]!;
    // After a drag, or back at the start, there is no tap left to continue.
    const canContinue = edges.length === 1 && move.mark !== before;
    lastTap.current = canContinue ? { edge, at: performance.now(), before, isShown: false } : null;
    onMove(move, joinsLast);
  }

  function tap(edge: number): void {
    if (!locked && canMark(edge)) finish([edge], quickEdge() === edge);
  }

  function onPointerDown(event: PointerEvent): void {
    if (locked || active.current || event.button !== 0) return;
    const start = locate(event);
    const quick = quickEdge();
    const edge = findEdge(size, start, canMark, quick);
    (event.currentTarget as Element).setPointerCapture(event.pointerId);
    follow({
      pointerId: event.pointerId,
      trail: { start, last: start, edge, points: [] },
      joinsLast: edge !== null && edge === quick,
    });
  }

  function onPointerMove(event: PointerEvent): void {
    const current = active.current;
    if (current?.pointerId !== event.pointerId) return;
    // Dragging from an edge that was just tapped crosses it out, and doesn't go on from its end.
    const isLine = (edge: number) => !current.joinsLast && marks[edge] === 'filled';
    follow({ ...current, trail: followTrail(size, current.trail, locate(event), isLine) });
  }

  function onPointerUp(event: PointerEvent): void {
    const current = active.current;
    if (current?.pointerId !== event.pointerId) return;
    cancel();
    const edges = edgesOf(current.trail);
    // A drag can turn out to be about other edges than the one it started on.
    finish(edges, current.joinsLast && edges[0] === current.trail.edge);
  }

  // If the marks change once more, such as by undo, there is nothing left to continue. This can't
  // wait for the screen, as the next touch may come first.
  useLayoutEffect(() => {
    if (lastTap.current?.isShown) lastTap.current = null;
    else if (lastTap.current) lastTap.current.isShown = true;
  }, [marks]);
  // A touch must not outlive the puzzle it started on.
  useLayoutEffect(() => cancel, [puzzle]);

  const touched = touch ? edgesOf(touch.trail) : [];
  const move = moveAlong(touched);
  return {
    /** With the touch in progress. */
    marks: touch ? paint(marks, move.edges, move.mark) : marks,
    /** The edges that the touch in progress is about, also those that it doesn't change. */
    touched: [...new Set([...touched, ...move.edges])],
    tap,
    cancel,
    handlers: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: cancel },
  };
}
