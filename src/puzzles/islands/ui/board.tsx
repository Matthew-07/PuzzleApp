import { useEffect, useId, useMemo, useRef } from 'preact/hooks';
import { cellAt, type Cell } from '../../../board/geometry';
import { borderPath, gridPath } from '../../../board/lines';
import { Dim, Frame } from '../../../board/look-at';
import { Cross } from '../../../board/marks';
import { useCursor } from '../../../board/use-cursor';
import { useFilling } from '../../../board/use-filling';
import { canZoom, useZoom } from '../../../board/use-zoom';
import type { BoardProps } from '../../module';
import { filling, type FillMark } from '../../filling';
import { findFinished, findNeighbours, knownSizes, ruledOutCells, shownSizes } from '../play';
import type { IslandsMove, IslandsPuzzle, IslandsState } from '../types';
import { Land } from './land';
import { Sea } from './sea';
import { Sizes } from './sizes';
import { Surroundings } from './surroundings';

export function IslandsBoard({
  puzzle,
  state,
  since,
  mistakes,
  autoCross,
  locked,
  isToolOn = false,
  onMove,
  lookAt,
  selection = null,
  onSelect,
}: BoardProps<IslandsPuzzle, IslandsState, IslandsMove>) {
  const { size, areas, numbers } = puzzle;
  const clip = useId();
  /** What was open when the first finger came down, as that may have closed or changed it. */
  const openBefore = useRef<number | null>(null);
  const zoom = useZoom(size, canZoom(size) && !locked, () => {
    draw.cancel();
    onSelect?.(openBefore.current);
  });
  const { view } = zoom;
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

  const draw = useFilling({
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
  const { marks } = draw;
  const { cursor, hideCursor, keys } = useCursor(size, locked, isToolOn ? select : draw.tap);
  const automatic = useMemo(() => ruledOut(marks), [puzzle, marks, known, autoCross]);
  const shown = useMemo(
    () => shownSizes(puzzle, marks, state.sizes, automatic),
    [puzzle, marks, state.sizes, automatic],
  );
  const finished = useMemo(
    () => findFinished(puzzle, marks, shown.map((sizes) => (sizes.length === 1 ? sizes[0]! : null))),
    [puzzle, marks, shown],
  );
  const wrong = new Set(mistakes.flatMap((mistake) => ('cell' in mistake ? [mistake.cell] : [])));
  /** The cells that show the size of their area, or sizes the player wrote down. */
  const labels = useMemo(
    () =>
      new Map(
        shown.flatMap((sizes, area) =>
          sizes.length > 0 ? [[areas.indexOf(area), { area, sizes }]] : [],
        ),
      ),
    [puzzle, shown],
  );
  /** While the sizes of an area are open: the areas that it has to differ from. */
  const neighbours = useMemo(
    () => (selection === null ? null : findNeighbours(puzzle, selection)),
    [puzzle, selection],
  );
  const wrongAreas = new Set(
    mistakes.flatMap((mistake) => ('note' in mistake ? [mistake.note] : [])),
  );
  const borders = useMemo(() => borderPath(size, areas), [puzzle]);
  const isLand = (cell: number) => marks[cell] === 'filled';
  // Without automatic crosses, the player doesn't have to cross out the rest.
  const isSolved = useMemo(() => filling.isComplete(puzzle, { marks: [...marks] }), [puzzle, marks]);

  function lookOf(cell: number): string {
    if (wrong.has(cell)) return 'mark-wrong';
    return since && since.marks[cell] !== marks[cell] ? 'mark-new' : '';
  }

  function locate(event: PointerEvent): Cell | null {
    const box = (event.currentTarget as Element).getBoundingClientRect();
    const [x, y] = [(event.clientX - box.left) / box.width, (event.clientY - box.top) / box.height];
    if (x < 0 || y < 0 || x >= 1 || y >= 1) return null;
    return cellAt(view.x + (x * size) / view.scale, view.y + (y * size) / view.scale, size);
  }

  function onPointerDown(event: PointerEvent): void {
    if (zoom.isZooming()) return;
    openBefore.current = selection;
    hideCursor();
    const cell = isToolOn && !locked ? locate(event) : null;
    if (cell) {
      select(cell.row * size + cell.column);
      return;
    }
    // Playing on closes the panel.
    onSelect?.(null);
    draw.handlers.onPointerDown(event);
  }

  // A solved puzzle is there to be looked at, and a hint can be about any place.
  useEffect(zoom.showAll, [puzzle, locked, lookAt]);

  return (
    <div class="board-keys" {...keys} {...zoom.fingers}>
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
          <g transform={`scale(${view.scale}) translate(${-view.x} ${-view.y})`}>
            <Sea
              size={size}
              areas={areas}
              isLand={isLand}
              isSea={(cell) => isSolved || marks[cell] === 'cross' || automatic.has(cell)}
            >
              {selection !== null && neighbours && (
                <Surroundings size={size} areas={areas} area={selection} neighbours={neighbours} />
              )}
            </Sea>
            <Land size={size} areas={areas} isLand={isLand} lookOf={lookOf} />
            {lookAt && <Dim size={size} cells={lookAt} />}
            {/* Above the islands, so that their cells can be counted. */}
            <path class="board-grid" d={gridPath(size)} />
            {/* Water says that a cell is crossed out. One that is pointed out gets a cross too. */}
            {marks.map((mark, cell) => {
              const look = mark === 'cross' && lookOf(cell);
              return look ? <Cross key={cell} cell={cell} size={size} look={look} /> : null;
            })}
            {lookAt && <Frame size={size} cells={lookAt} />}
            <path class="board-borders" d={borders} />
            {[...labels].map(([cell, { area, sizes }]) => {
              const isCircled = neighbours?.has(area) && sizes.length === 1;
              const looks = [
                numbers[area] === null && 'area-number-noted',
                marks[cell] === 'filled' && !isCircled && 'area-number-filled',
                // One that matters now isn't faded, even if its area is finished.
                isCircled ? 'area-number-circled' : finished[area] && 'area-number-finished',
                wrongAreas.has(area) && 'area-number-wrong',
              ];
              return (
                <Sizes
                  key={area}
                  sizes={sizes}
                  isCircled={isCircled}
                  look={looks.filter(Boolean).join(' ')}
                  x={cell % size}
                  y={Math.floor(cell / size)}
                />
              );
            })}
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
