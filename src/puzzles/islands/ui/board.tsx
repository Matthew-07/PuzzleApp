import { useId, useMemo } from 'preact/hooks';
import { cellAt, type Cell } from '../../../board/geometry';
import { borderPath, gridPath } from '../../../board/lines';
import { Cross } from '../../../board/marks';
import { useCursor } from '../../../board/use-cursor';
import { useFilling } from '../../../board/use-filling';
import type { FillMark } from '../../filling';
import type { BoardProps } from '../../module';
import { findFinished, knownSizes, ruledOutCells } from '../play';
import type { IslandsMove, IslandsPuzzle, IslandsState } from '../types';
import { Land } from './land';
import { Sizes } from './sizes';

export function IslandsBoard({
  puzzle,
  state,
  since,
  mistakes,
  autoCross,
  locked,
  isToolOn = false,
  onMove,
  selection = null,
  onSelect,
}: BoardProps<IslandsPuzzle, IslandsState, IslandsMove>) {
  const { size, areas, numbers } = puzzle;
  const clip = useId();
  const known = useMemo(() => knownSizes(puzzle, state), [puzzle, state.sizes]);
  const ruledOut = (from: readonly FillMark[]) =>
    autoCross ? ruledOutCells(puzzle, from, known) : new Set<number>();

  /**
   * Opens the panel for the area of a cell, unless its size is given. Closes it if it was open
   * for that area: for a hold, that is when the finger came down, although that closed it.
   */
  function select(cell: number): boolean {
    const area = areas[cell]!;
    const isOpen = numbers[area] === null;
    onSelect?.(isOpen && area !== selection ? area : null);
    return isOpen && onSelect !== undefined;
  }

  const { marks, tap, handlers } = useFilling({
    puzzle,
    marks: state.marks,
    rules: {
      ruledOut,
      // Islands never go across a border.
      canReach: (start, cell) => areas[start] === areas[cell],
      crossesFirst: false,
    },
    locked,
    isStraight: false,
    locate,
    onMove,
    onHold: select,
  });
  const { cursor, hideCursor, keys } = useCursor(size, locked, isToolOn ? select : tap);
  const automatic = useMemo(() => ruledOut(marks), [puzzle, marks, known, autoCross]);
  const finished = useMemo(() => findFinished(puzzle, marks, known), [puzzle, marks, known]);
  const wrong = new Set(mistakes.flatMap((mistake) => ('cell' in mistake ? [mistake.cell] : [])));
  /** The cells that show the size of their area, or sizes the player wrote down. */
  const labels = useMemo(
    () =>
      new Map(
        numbers.flatMap((number, area) => {
          const sizes = number === null ? state.sizes[area]! : [number];
          return sizes.length > 0 ? [[areas.indexOf(area), { area, sizes }]] : [];
        }),
      ),
    [puzzle, state.sizes],
  );
  const wrongAreas = new Set(
    mistakes.flatMap((mistake) => ('note' in mistake ? [mistake.note] : [])),
  );
  const borders = useMemo(() => borderPath(size, areas), [puzzle]);

  function lookOf(cell: number): string {
    if (wrong.has(cell)) return 'mark-wrong';
    return since && since.marks[cell] !== marks[cell] ? 'mark-new' : '';
  }

  function locate(event: PointerEvent): Cell | null {
    const box = (event.currentTarget as Element).getBoundingClientRect();
    return cellAt(
      ((event.clientX - box.left) / box.width) * size,
      ((event.clientY - box.top) / box.height) * size,
      size,
    );
  }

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
          <rect class="sea" width={size} height={size} />
          {selection !== null &&
            areas.map((area, cell) =>
              area === selection ? (
                <rect
                  key={cell}
                  class="area-selected"
                  x={cell % size}
                  y={Math.floor(cell / size)}
                  width="1"
                  height="1"
                />
              ) : null,
            )}
          <Land
            size={size}
            areas={areas}
            isLand={(cell) => marks[cell] === 'filled'}
            lookOf={lookOf}
          />
          {/* Above the islands, so that their cells can be counted. */}
          <path class="board-grid" d={gridPath(size)} />
          {marks.map((mark, cell) => {
            if (mark === 'filled' || (mark === 'empty' && !automatic.has(cell))) return null;
            return (
              // Out of the way of a number.
              <g key={cell} transform={labels.has(cell) ? 'translate(0.13 0.13)' : undefined}>
                <Cross cell={cell} size={size} look={mark === 'cross' ? lookOf(cell) : 'mark-automatic'} />
              </g>
            );
          })}
          <path class="board-borders" d={borders} />
          {[...labels].map(([cell, { area, sizes }]) => {
            const looks = [
              numbers[area] === null && 'area-number-noted',
              marks[cell] === 'filled' && 'area-number-filled',
              finished[area] && 'area-number-finished',
              wrongAreas.has(area) && 'area-number-wrong',
            ];
            return (
              <Sizes
                key={area}
                sizes={sizes}
                look={looks.filter(Boolean).join(' ')}
                x={cell % size}
                y={Math.floor(cell / size)}
              />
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
          {...handlers}
          onPointerDown={(event) => {
            hideCursor();
            const cell = isToolOn && !locked ? locate(event) : null;
            if (cell) {
              select(cell.row * size + cell.column);
              return;
            }
            // Playing on closes the panel.
            onSelect?.(null);
            handlers.onPointerDown(event);
          }}
        />
      </svg>
    </div>
  );
}
