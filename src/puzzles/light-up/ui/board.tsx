import './board.css';
import { useEffect, useId, useMemo } from 'preact/hooks';
import { ConflictCells } from '../../../board/conflicts';
import { cellAt, toBaseline, type Cell } from '../../../board/geometry';
import { gridPath } from '../../../board/lines';
import { pointAt } from '../../../board/locate';
import { Cross } from '../../../board/marks';
import { useCursor } from '../../../board/use-cursor';
import { useFilling } from '../../../board/use-filling';
import { canZoom, useZoom } from '../../../board/use-zoom';
import type { FillMark, FillMove, FillState } from '../../filling';
import type { BoardProps } from '../../module';
import { gridOf } from '../grid';
import { findClashes, findFinished, findLit, ruledOutCells } from '../play';
import type { LightUpPuzzle } from '../types';
import { Bulb } from './bulb';

export function LightUpBoard({
  puzzle,
  state,
  since,
  mistakes,
  conflicts = [],
  autoCross,
  locked,
  onMove,
}: BoardProps<LightUpPuzzle, FillState, FillMove>) {
  const { size, walls } = puzzle;
  const clip = useId();
  const zoom = useZoom(size, canZoom(size) && !locked, () => draw.cancel());
  const { view } = zoom;
  const grid = useMemo(() => gridOf(puzzle), [puzzle]);
  const wallCells = useMemo(() => walls.map(({ cell }) => cell), [puzzle]);

  /** Walls, and with automatic crosses also lit cells and those beside finished numbers. */
  function findUnusable(marks: readonly FillMark[]): Set<number> {
    if (!autoCross) return new Set(wallCells);
    const lit = findLit(grid, marks).flatMap((isLit, cell) => (isLit ? [cell] : []));
    return new Set([...wallCells, ...lit, ...ruledOutCells(puzzle, grid, marks)]);
  }

  const draw = useFilling({
    puzzle,
    marks: state.marks,
    // Bulbs in line would shine on each other, so a stroke crosses out.
    rules: { ruledOut: findUnusable, crossesFirst: false, fillsOne: true },
    locked,
    isStraight: false,
    locate,
    onMove,
  });
  const { cursor, hideCursor, keys } = useCursor(size, locked, draw.tap);

  // The light waits until the finger is lifted, or lines would flash whenever a stroke starts.
  const { marks } = state;
  const isLit = useMemo(() => findLit(grid, marks), [grid, marks]);
  const automatic = useMemo(
    () => (autoCross ? ruledOutCells(puzzle, grid, marks) : new Set<number>()),
    [grid, marks, autoCross],
  );
  const finished = useMemo(
    () => findFinished(puzzle, grid, marks, automatic),
    [grid, marks, automatic],
  );
  const wrong = new Set(mistakes.flatMap((mistake) => ('cell' in mistake ? [mistake.cell] : [])));
  const clashing = conflicts.flatMap((conflict) => ('cell' in conflict ? [conflict.cell] : []));
  const exceeded = conflicts.flatMap((conflict) => ('clue' in conflict ? [conflict.clue] : []));

  function lookOf(cell: number): string {
    if (wrong.has(cell)) return 'mark-wrong';
    return since && since.marks[cell] !== draw.marks[cell] ? 'mark-new' : '';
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
        aria-label={`Light Up board, ${size} by ${size}`}
      >
        <clipPath id={clip}>
          <rect width={size} height={size} rx="0.2" />
        </clipPath>
        <g clip-path={`url(#${clip})`}>
          <rect class="dark-cells" width={size} height={size} />
          <g transform={`scale(${view.scale}) translate(${-view.x} ${-view.y})`}>
            <path class="lit-cells" d={squares(size, isLit.flatMap((lit, cell) => (lit ? [cell] : [])))} />
            <path class="walls" d={squares(size, wallCells)} />
            <path class="board-grid" d={gridPath(size)} />
            {/* Below the bulbs, which have nearly the same colour. */}
            <g class="light-up-conflicts">
              <ConflictCells size={size} cells={clashing.filter((cell) => !wrong.has(cell))} />
              {conflicts.length > 0 &&
                findClashes(grid, marks).map(([from, to]) => (
                  <path
                    key={`${from}-${to}`}
                    class="clash conflict-line"
                    d={`M${middle(from, size)}L${middle(to, size)}`}
                  />
                ))}
            </g>
            <g class="wall-conflicts">
              <ConflictCells size={size} cells={exceeded} />
            </g>
            {draw.marks.map((mark, cell) => {
              const place = { key: cell, cell, size };
              if (mark === 'filled') return <Bulb {...place} look={lookOf(cell)} />;
              if (mark === 'cross') return <Cross {...place} look={lookOf(cell)} />;
              return automatic.has(cell) ? <Cross {...place} look="mark-automatic" /> : null;
            })}
            {walls.map(({ cell, number }) =>
              number === null ? null : (
                <text
                  key={cell}
                  class={`wall-number ${finished.has(cell) ? 'wall-number-finished' : ''}`}
                  data-wall={cell}
                  x={(cell % size) + 0.5}
                  y={Math.floor(cell / size) + 0.5 + 0.58 * toBaseline}
                >
                  {number}
                </text>
              ),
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
          </g>
        </g>
        <rect class="board-outline" width={size} height={size} rx="0.2" />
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

const middle = (cell: number, size: number) =>
  `${(cell % size) + 0.5} ${Math.floor(cell / size) + 0.5}`;

/** Whole cells as an SVG path. */
const squares = (size: number, cells: readonly number[]) =>
  cells.map((cell) => `M${cell % size} ${Math.floor(cell / size)}h1v1h-1z`).join('');
