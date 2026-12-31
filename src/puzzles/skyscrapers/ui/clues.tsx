import { useMemo, useRef } from 'preact/hooks';
import { toBaseline } from '../../../board/geometry';
import type { Mistake } from '../../types';
import { findUsedClues } from '../play';
import type { ClueMove, SkyscrapersPuzzle, SkyscrapersState } from '../types';
import './clues.css';

/** The room for clues on each side of the board, in cells. */
export const clueRoom = 0.8;

interface Props {
  puzzle: SkyscrapersPuzzle;
  state: SkyscrapersState;
  conflicts: readonly Mistake[];
  locked: boolean;
  onMark: (move: ClueMove) => void;
}

/** The clues around the board. A tap on one marks it as used, or takes that back. */
export function Clues({ puzzle, state, conflicts, locked, onMark }: Props) {
  const { size, clues } = puzzle;
  const used = useMemo(() => findUsedClues(puzzle, state), [puzzle, state]);
  const wrong = new Set(conflicts.flatMap((each) => ('clue' in each ? [each.clue] : [])));
  /** The finger that is on a clue. The clue gets the end of the touch too, wherever that is. */
  const touch = useRef<number | null>(null);
  // About as large on every board, although the cells aren't.
  const textSize = 0.054 * (size + 2 * clueRoom);

  function onPointerDown(event: PointerEvent): void {
    if (locked || touch.current !== null || event.button !== 0) return;
    (event.currentTarget as Element).setPointerCapture(event.pointerId);
    touch.current = event.pointerId;
  }

  function onPointerUp(event: PointerEvent, clue: number): void {
    if (touch.current !== event.pointerId) return;
    touch.current = null;
    const box = (event.currentTarget as Element).getBoundingClientRect();
    const isInside =
      event.clientX >= box.left &&
      event.clientX <= box.right &&
      event.clientY >= box.top &&
      event.clientY <= box.bottom;
    // Sliding off it is a change of mind.
    if (isInside) onMark({ clue, done: !state.done.includes(clue) });
  }

  return (
    <g class="tower-clues" style={{ fontSize: `${textSize}px` }}>
      {clues.map((seen, clue) => {
        if (seen === null) return null;
        const { x, y, width, height } = placeOf(size, clue);
        const look = wrong.has(clue)
          ? 'tower-clue-wrong'
          : used.has(clue)
            ? 'tower-clue-used'
            : 'tower-clue';
        return (
          <g key={clue} data-clue={clue}>
            <text class={look} x={x + width / 2} y={y + height / 2 + textSize * toBaseline}>
              {seen}
            </text>
            <rect
              class="tower-clue-touch"
              x={x}
              y={y}
              width={width}
              height={height}
              onPointerDown={onPointerDown}
              onPointerUp={(event) => onPointerUp(event, clue)}
              onPointerCancel={() => (touch.current = null)}
            />
          </g>
        );
      })}
    </g>
  );
}

/** Where a clue is and can be touched: beside its row, or above or below its column. */
function placeOf(size: number, clue: number) {
  const line = Math.floor(clue / 2);
  const across = clue % 2 === 0 ? -clueRoom : size;
  return line < size
    ? { x: across, y: line, width: clueRoom, height: 1 }
    : { x: line - size, y: across, width: 1, height: clueRoom };
}
