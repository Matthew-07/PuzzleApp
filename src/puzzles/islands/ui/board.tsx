import { useId, useMemo } from 'preact/hooks';
import { cellAt, toBaseline, type Cell } from '../../../board/geometry';
import { borderPath, gridPath } from '../../../board/lines';
import { Cross, Filled } from '../../../board/marks';
import { useCursor } from '../../../board/use-cursor';
import { useFilling } from '../../../board/use-filling';
import type { FillMark, FillMove, FillState } from '../../filling';
import type { BoardProps } from '../../module';
import { findFinished, ruledOutCells } from '../play';
import type { IslandsPuzzle } from '../types';

const numberSize = 0.36;

export function IslandsBoard({
  puzzle,
  state,
  since,
  mistakes,
  autoCross,
  locked,
  isToolOn = false,
  onMove,
}: BoardProps<IslandsPuzzle, FillState, FillMove>) {
  const { size, areas, numbers } = puzzle;
  const clip = useId();
  const ruledOut = (from: readonly FillMark[]) =>
    autoCross ? ruledOutCells(puzzle, from) : new Set<number>();
  const { marks, tap, handlers } = useFilling({
    puzzle,
    marks: state.marks,
    rules: {
      ruledOut,
      // Islands never go across a border.
      canReach: (start, cell) => areas[start] === areas[cell],
      crossesFirst: isToolOn,
    },
    locked,
    isStraight: false,
    locate,
    onMove,
  });
  const { cursor, hideCursor, keys } = useCursor(size, locked, tap);
  const automatic = useMemo(() => ruledOut(marks), [puzzle, marks, autoCross]);
  const finished = useMemo(() => findFinished(puzzle, marks), [puzzle, marks]);
  const wrong = new Set(mistakes.flatMap((mistake) => ('cell' in mistake ? [mistake.cell] : [])));
  /** The cell that shows each area's number, if it has one. */
  const labels = useMemo(
    () => new Map(numbers.flatMap((each, area) => (each === null ? [] : [[areas.indexOf(area), area]]))),
    [puzzle],
  );
  const borders = useMemo(() => borderPath(size, areas), [puzzle]);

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
          <rect class="board-paper" width={size} height={size} />
          <path class="board-grid" d={gridPath(size)} />
          {marks.map((mark, cell) => {
            const isNew = since && since.marks[cell] !== mark;
            const look = wrong.has(cell) ? 'mark-wrong' : isNew ? 'mark-new' : '';
            if (mark === 'filled') return <Filled key={cell} cell={cell} size={size} look={look} />;
            if (mark === 'empty' && !automatic.has(cell)) return null;
            return (
              // Out of the way of a number.
              <g key={cell} transform={labels.has(cell) ? 'translate(0.13 0.13)' : undefined}>
                <Cross cell={cell} size={size} look={mark === 'cross' ? look : 'mark-automatic'} />
              </g>
            );
          })}
          <path class="board-borders" d={borders} />
          {[...labels].map(([cell, area]) => {
            const looks = `${marks[cell] === 'filled' ? 'area-number-filled' : ''} ${finished[area] ? 'area-number-finished' : ''}`;
            return (
              <text
                key={area}
                class={`area-number ${looks}`}
                style={{ fontSize: `${numberSize}px` }}
                x={(cell % size) + 0.13}
                y={Math.floor(cell / size) + 0.27 + numberSize * toBaseline}
              >
                {numbers[area]}
              </text>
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
            handlers.onPointerDown(event);
          }}
        />
      </svg>
    </div>
  );
}
