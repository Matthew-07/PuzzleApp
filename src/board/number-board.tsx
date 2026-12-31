import type { ComponentChildren } from 'preact';
import { useId, useMemo } from 'preact/hooks';
import type { BoardProps } from '../puzzles/module';
import {
  findShownNotes,
  type NumberMove,
  type NumberPuzzle,
  type NumberState,
  type Peers,
} from '../puzzles/numbers';
import type { Mistake } from '../puzzles/types';
import { ConflictCells } from './conflicts';
import { Digit, Notes } from './digits';
import { gridPath } from './lines';
import { useNumberEntry } from './use-number-entry';
import './number-board.css';

interface Props<Puzzle extends NumberPuzzle, State extends NumberState>
  extends Omit<BoardProps<Puzzle, State, NumberMove>, 'onMove'> {
  onMove: (move: NumberMove) => void;
  /** What it is, for screen readers. */
  label: string;
  /** Cells that can't have the same digit. They are tinted while one of them is selected. */
  peers: Peers;
  /** Thick lines, such as around boxes, as an SVG path. */
  borders?: string;
  /** Room around the cells for clues, in cells. */
  margin?: number;
  /** Whether cells have a label in their corner, which digits and notes have to leave free. */
  hasLabels?: boolean;
  /** Drawn below the lines and digits, in cells from the top left corner. */
  under?: ComponentChildren;
  /** Drawn above them. Only what is outside the cells gets touches. */
  children?: ComponentChildren;
}

const cellsOf = (mistakes: readonly Mistake[]) =>
  new Set(mistakes.flatMap((mistake) => ('cell' in mistake ? [mistake.cell] : [])));

/** A board on which every cell gets a digit, with everything that takes. Puzzles add to it. */
export function NumberBoard<Puzzle extends NumberPuzzle, State extends NumberState>({
  puzzle,
  state,
  mistakes,
  conflicts = [],
  autoCross,
  locked,
  onMove,
  entry: chosen = null,
  onEntry,
  label,
  peers,
  borders,
  margin = 0.08,
  hasLabels = false,
  under,
  children,
}: Props<Puzzle, State>) {
  const { size, givens } = puzzle;
  const { values } = state;
  const clip = useId();
  const { entry, keys, handlers } = useNumberEntry({
    puzzle,
    state,
    peers,
    autoCross,
    entry: chosen,
    locked: locked || !onEntry,
    onEntry: (next) => onEntry?.(next),
    onMove,
  });
  const notes = useMemo(
    () => findShownNotes({ state, peers, autoCross }),
    [state, peers, autoCross],
  );
  const wrong = cellsOf(mistakes);
  // What Check found is already marked, and more clearly.
  const broken = [...cellsOf(conflicts)].filter((cell) => !wrong.has(cell));
  const selected = entry && 'cell' in entry ? entry.cell : null;
  /** The digit that is pointed out wherever it is. */
  const equalTo = entry && 'cell' in entry ? values[entry.cell]! : (entry?.digit ?? null);
  const near = new Set(selected === null ? [] : peers[selected]);

  function lookOf(cell: number): string | null {
    if (cell === selected) return 'cell-selected';
    if (equalTo !== null && values[cell] === equalTo) return 'cell-equal';
    return near.has(cell) ? 'cell-near' : null;
  }

  return (
    <div class="board-keys" {...keys}>
      <svg
        class="board number-board"
        viewBox={`${-margin} ${-margin} ${size + 2 * margin} ${size + 2 * margin}`}
        role="img"
        aria-label={label}
      >
        <clipPath id={clip}>
          <rect width={size} height={size} rx="0.4" />
        </clipPath>
        <g clip-path={`url(#${clip})`}>
          <rect class="number-paper" width={size} height={size} />
          {values.map((_, cell) => {
            const look = lookOf(cell);
            if (!look) return null;
            const [x, y] = [cell % size, Math.floor(cell / size)];
            return <rect key={cell} class={look} data-tint={cell} x={x} y={y} width="1" height="1" />;
          })}
          {under}
        </g>
        <path class="board-grid" d={gridPath(size)} />
        {borders && <path class="board-borders" d={borders} />}
        <rect class="board-outline" width={size} height={size} rx="0.4" />
        {/* Below the digits, so that those stay clear. */}
        <ConflictCells size={size} cells={broken} />
        {values.map((digit, cell) =>
          digit === null ? (
            <Notes
              key={cell}
              notes={notes[cell]!}
              cell={cell}
              size={size}
              equalTo={equalTo}
              hasLabels={hasLabels}
            />
          ) : (
            <Digit
              key={cell}
              digit={digit}
              cell={cell}
              size={size}
              isGiven={(givens?.[cell] ?? null) !== null}
              isWrong={wrong.has(cell)}
              hasLabels={hasLabels}
            />
          ),
        )}
        {children}
        {/* Input is measured against this rectangle, which matches the cells exactly. */}
        <rect class="board-input" width={size} height={size} {...handlers} />
      </svg>
    </div>
  );
}
