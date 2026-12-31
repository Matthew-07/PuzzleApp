import { useEffect, useId, useMemo } from 'preact/hooks';
import { ConflictCells } from '../../../board/conflicts';
import { EdgeMarks } from '../../../board/edges';
import { gridPath } from '../../../board/lines';
import { pointAt } from '../../../board/locate';
import { useEdgeCursor } from '../../../board/use-edge-cursor';
import { canZoomEdges, useEdges } from '../../../board/use-edges';
import { useZoom } from '../../../board/use-zoom';
import type { BoardProps } from '../../module';
import { cellsAtDot, findOpenEdges } from '../dots';
import { addOpposites, findJoined, findRegions, isGalaxy, pickColours, type Group } from '../play';
import type { GalaxiesMove, GalaxiesPuzzle, GalaxiesState } from '../types';
import './board.css';

const nothing: ReadonlySet<number> = new Set();

export function GalaxiesBoard({
  puzzle,
  state,
  since,
  mistakes,
  conflicts = [],
  autoCross,
  locked,
  onMove,
}: BoardProps<GalaxiesPuzzle, GalaxiesState, GalaxiesMove>) {
  const { size, dots } = puzzle;
  const clip = useId();
  const zoom = useZoom(size, canZoomEdges(size) && !locked, () => draw.cancel());
  const { view } = zoom;
  const openEdges = useMemo(() => findOpenEdges(size, dots), [puzzle]);
  const draw = useEdges({
    puzzle,
    marks: state.marks,
    rules: { ruledOut: () => nothing, crossesFirst: false },
    canMark: (edge) => openEdges.has(edge),
    alsoMark: autoCross ? (move) => addOpposites(puzzle, state.marks, move) : undefined,
    locked,
    locate: (event) => pointAt(event, view, size),
    onMove,
  });
  const { marks } = draw;
  const { cursor, hideCursor, keys } = useEdgeCursor(size, locked, draw.tap);
  const colours = useMemo(() => pickColours(puzzle), [puzzle]);
  const finished = useMemo(
    () => findRegions(puzzle, marks).filter((region) => isGalaxy(puzzle, region)),
    [puzzle, marks],
  );
  /** Cells that crosses join to a dot, unless their galaxy is finished. */
  const begun = useMemo(() => {
    const done = new Set(finished.map((region) => region.dots[0]));
    return findJoined(puzzle, marks).filter(
      ({ cells, dots: [dot, ...others] }) =>
        dot !== undefined &&
        others.length === 0 &&
        !done.has(dot) &&
        cells.length > cellsAtDot(size, dots[dot]!).length,
    );
  }, [puzzle, marks, finished]);
  const wrong = new Set(mistakes.flatMap((each) => ('edge' in each ? [each.edge] : [])));

  function lookOf(edge: number): string {
    if (wrong.has(edge)) return 'mark-wrong';
    return since && since.marks[edge] !== marks[edge] ? 'mark-new' : '';
  }

  const drawGroup = (look: string) => (group: Group) => (
    <path
      key={`${look} ${group.dots[0]}`}
      class={look}
      data-dot={group.dots[0]}
      style={{ fill: `var(--galaxy-${colours[group.dots[0]!]})` }}
      d={group.cells.map((cell) => `M${cell % size} ${Math.floor(cell / size)}h1v1h-1z`).join('')}
    />
  );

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
        aria-label={`Galaxies board, ${size} by ${size}`}
      >
        <clipPath id={clip}>
          <rect width={size} height={size} rx="0.4" />
        </clipPath>
        <g clip-path={`url(#${clip})`}>
          <rect class="space" width={size} height={size} />
          <g transform={`scale(${view.scale}) translate(${-view.x} ${-view.y})`}>
            {begun.map(drawGroup('galaxy galaxy-begun'))}
            {finished.map(drawGroup('galaxy galaxy-finished'))}
            <path class="board-grid" d={gridPath(size)} />
            <ConflictCells
              size={size}
              cells={conflicts.flatMap((each) => ('cell' in each ? [each.cell] : []))}
            />
            <EdgeMarks
              size={size}
              marks={marks}
              automatic={nothing}
              touched={draw.touched}
              lookOf={lookOf}
            />
            {dots.map(({ x, y }) => (
              <circle key={`${x} ${y}`} class="galaxy-dot" cx={x / 2} cy={y / 2} r="0.15" />
            ))}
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
