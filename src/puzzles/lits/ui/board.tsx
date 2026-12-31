import { useEffect, useId, useMemo } from 'preact/hooks';
import { ConflictCells } from '../../../board/conflicts';
import { cellAt, type Cell } from '../../../board/geometry';
import { borderPath, gridPath } from '../../../board/lines';
import { pointAt } from '../../../board/locate';
import { Cross } from '../../../board/marks';
import { useCursor } from '../../../board/use-cursor';
import { useFilling } from '../../../board/use-filling';
import { canZoom, useZoom } from '../../../board/use-zoom';
import type { FillMark, FillMove, FillState } from '../../filling';
import type { BoardProps } from '../../module';
import type { Mistake } from '../../types';
import { findPieces, ruledOutCells } from '../play';
import type { LitsPuzzle } from '../types';
import './board.css';
import { Pieces } from './pieces';

const cellsIn = (mistakes: readonly Mistake[]) =>
  new Set(mistakes.flatMap((mistake) => ('cell' in mistake ? [mistake.cell] : [])));

export function LitsBoard({
  puzzle,
  state,
  since,
  mistakes,
  conflicts = [],
  autoCross,
  locked,
  onMove,
}: BoardProps<LitsPuzzle, FillState, FillMove>) {
  const { size, areas } = puzzle;
  const clip = useId();
  const zoom = useZoom(size, canZoom(size) && !locked, () => draw.cancel());
  const { view } = zoom;
  const ruledOut = (from: readonly FillMark[]) =>
    autoCross ? ruledOutCells(puzzle, from) : new Set<number>();
  const draw = useFilling({
    puzzle,
    marks: state.marks,
    rules: {
      ruledOut,
      // Pieces never go across a border.
      canReach: (start, cell) => areas[start] === areas[cell],
      crossesFirst: false,
    },
    locked,
    isStraight: false,
    locate,
    onMove,
  });
  const { marks } = draw;
  const { cursor, hideCursor, keys } = useCursor(size, locked, draw.tap);
  const automatic = useMemo(() => ruledOut(marks), [puzzle, marks, autoCross]);
  const pieces = useMemo(() => findPieces(puzzle, marks), [puzzle, marks]);
  const wrong = cellsIn(mistakes);
  const conflicting = [...cellsIn(conflicts)].filter(
    // Not where a stroke has changed something since, or where Check already points.
    (cell) => marks[cell] === 'filled' && !wrong.has(cell),
  );
  const borders = useMemo(() => borderPath(size, areas), [puzzle]);

  function lookOf(cell: number): string {
    if (wrong.has(cell)) return 'mark-wrong';
    return since && since.marks[cell] !== marks[cell] ? 'mark-new' : '';
  }

  function locate(event: PointerEvent): Cell | null {
    const { x, y } = pointAt(event, view, size);
    return cellAt(x, y, size);
  }

  function onPointerDown(event: PointerEvent): void {
    if (zoom.isZooming()) return;
    hideCursor();
    draw.handlers.onPointerDown(event);
  }

  // A solved puzzle is there to be looked at.
  useEffect(zoom.showAll, [puzzle, locked]);

  return (
    <div class="board-keys" {...keys} {...zoom.fingers}>
      <svg
        class="board"
        viewBox={`-0.08 -0.08 ${size + 0.16} ${size + 0.16}`}
        role="img"
        aria-label={`LITS board, ${size} by ${size}`}
      >
        <clipPath id={clip}>
          <rect width={size} height={size} rx="0.4" />
        </clipPath>
        <g clip-path={`url(#${clip})`}>
          <rect class="lits-paper" width={size} height={size} />
          <g transform={`scale(${view.scale}) translate(${-view.x} ${-view.y})`}>
            <path class="board-grid" d={gridPath(size)} />
            <Pieces puzzle={puzzle} marks={marks} pieces={pieces} lookOf={lookOf} />
            {marks.map((mark, cell) => {
              if (mark === 'filled' || (mark === 'empty' && !automatic.has(cell))) return null;
              const look = mark === 'cross' ? lookOf(cell) : 'mark-automatic';
              return <Cross key={cell} cell={cell} size={size} look={look} />;
            })}
            <path class="board-borders" d={borders} />
            <ConflictCells size={size} cells={conflicting} />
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
        <rect class="board-outline" width={size} height={size} rx="0.4" />
        {/* Input is measured against this rectangle, which matches the cells in view exactly. */}
        <rect
          ref={zoom.area}
          class="board-input"
          width={size}
          height={size}
          {...draw.handlers}
          onPointerDown={onPointerDown}
        />
      </svg>
    </div>
  );
}
