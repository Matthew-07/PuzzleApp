import { useEffect, useId, useMemo } from 'preact/hooks';
import { EdgeMarks } from '../../../board/edges';
import { toBaseline } from '../../../board/geometry';
import { pointAt } from '../../../board/locate';
import { useEdgeCursor } from '../../../board/use-edge-cursor';
import { canZoomEdges, useEdges } from '../../../board/use-edges';
import { useZoom } from '../../../board/use-zoom';
import type { FillMark } from '../../filling';
import type { BoardProps } from '../../module';
import { findInside, findRuledOut, isFinished } from '../play';
import type { SlitherlinkMove, SlitherlinkPuzzle, SlitherlinkState } from '../types';
import '../../../board/conflicts.css';
import './board.css';

/** Room around the board, in cells, so that its outside can be touched too. */
const margin = 0.3;
const numberSize = 0.52;

export function SlitherlinkBoard({
  puzzle,
  state,
  since,
  mistakes,
  conflicts = [],
  autoCross,
  locked,
  onMove,
}: BoardProps<SlitherlinkPuzzle, SlitherlinkState, SlitherlinkMove>) {
  const { size, numbers } = puzzle;
  const clip = useId();
  const zoom = useZoom(size, canZoomEdges(size) && !locked, () => draw.cancel());
  const { view } = zoom;
  const ruledOut = (from: readonly FillMark[]) =>
    autoCross ? findRuledOut(puzzle, from) : new Set<number>();
  const draw = useEdges({
    puzzle,
    marks: state.marks,
    rules: { ruledOut, crossesFirst: false },
    canMark: () => true,
    locked,
    locate: (event) => pointAt(event, view, size, margin),
    onMove,
  });
  const { marks } = draw;
  const { cursor, hideCursor, keys } = useEdgeCursor(size, locked, draw.tap);
  const automatic = useMemo(() => ruledOut(marks), [puzzle, marks, autoCross]);
  const inside = useMemo(() => (locked ? findInside(puzzle) : []), [puzzle, locked]);
  const wrong = new Set(mistakes.flatMap((each) => ('edge' in each ? [each.edge] : [])));
  const broken = new Set(conflicts.flatMap((each) => ('edge' in each ? [each.edge] : [])));
  const over = new Set(conflicts.flatMap((each) => ('clue' in each ? [each.clue] : [])));

  function lookOf(edge: number): string {
    if (wrong.has(edge)) return 'mark-wrong';
    if (since && since.marks[edge] !== marks[edge]) return 'mark-new';
    return broken.has(edge) ? 'conflict-line' : '';
  }

  function lookOfNumber(cell: number): string {
    if (over.has(cell)) return 'conflict-text';
    const isDone = locked || isFinished(puzzle, marks, automatic, cell);
    return isDone ? 'loop-number-finished' : '';
  }

  function onPointerDown(event: PointerEvent): void {
    if (zoom.isZooming()) return;
    hideCursor();
    draw.handlers.onPointerDown(event);
  }

  // A solved puzzle is there to be looked at.
  useEffect(zoom.showAll, [puzzle, locked]);

  const shown = size + 2 * margin;
  return (
    <div class="board-keys" {...keys} {...zoom.fingers}>
      <svg
        class="board"
        viewBox={`${-margin} ${-margin} ${shown} ${shown}`}
        role="img"
        aria-label={`Slitherlink board, ${size} by ${size}`}
      >
        <clipPath id={clip}>
          <rect x={-margin} y={-margin} width={shown} height={shown} rx="0.45" />
        </clipPath>
        <g clip-path={`url(#${clip})`}>
          <rect class="loop-paper" x={-margin} y={-margin} width={shown} height={shown} />
          <g transform={`scale(${view.scale}) translate(${-view.x} ${-view.y})`}>
            <path
              class="loop-inside"
              d={inside.map((cell) => `M${cell % size} ${Math.floor(cell / size)}h1v1h-1z`).join('')}
            />
            {Array.from({ length: (size + 1) ** 2 }, (_, point) => (
              <circle
                key={point}
                class="loop-point"
                cx={point % (size + 1)}
                cy={Math.floor(point / (size + 1))}
                r="0.055"
              />
            ))}
            {numbers.map((number, cell) =>
              number === null ? null : (
                <text
                  key={cell}
                  class={`loop-number ${lookOfNumber(cell)}`}
                  data-cell={cell}
                  style={{ fontSize: `${numberSize}px` }}
                  x={(cell % size) + 0.5}
                  y={Math.floor(cell / size) + 0.5 + numberSize * toBaseline}
                >
                  {number}
                </text>
              ),
            )}
            <EdgeMarks
              size={size}
              marks={marks}
              automatic={automatic}
              touched={draw.touched}
              lookOf={lookOf}
            />
            {cursor !== null && (
              <rect
                class="board-cursor"
                x={(cursor % size) + 0.14}
                y={Math.floor(cursor / size) + 0.14}
                width="0.72"
                height="0.72"
                rx="0.12"
              />
            )}
          </g>
        </g>
        {/* The cells in view, for measuring where two fingers are. */}
        <rect ref={zoom.area} width={size} height={size} fill="none" />
        {/* Input is measured against this rectangle, which covers the margin too. */}
        <rect
          class="board-input"
          x={-margin}
          y={-margin}
          width={shown}
          height={shown}
          {...draw.handlers}
          onPointerDown={onPointerDown}
        />
      </svg>
    </div>
  );
}
