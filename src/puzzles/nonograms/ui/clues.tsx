import { useId } from 'preact/hooks';
import { toBaseline, type View } from '../../../board/geometry';
import type { NonogramPuzzle } from '../types';

/** Text size in cells. Cells get smaller on bigger boards, but the numbers must stay readable. */
const textSize = (size: number) => (size <= 8 ? 0.44 : size <= 10 ? 0.5 : 0.56);
const digitWidth = 0.65;
const gap = 0.42;
const lineHeight = 1.12;

/** A line without runs still gets a number. */
const numbersOf = (clue: readonly number[]) => (clue.length > 0 ? clue : [0]);

/** How much room the clues need to the left of the board and above it, in cells. */
export function measureClues({ size, rows, columns }: NonogramPuzzle) {
  const text = textSize(size);
  const widths = rows.map((clue) =>
    numbersOf(clue).reduce((sum, run) => sum + String(run).length * digitWidth + gap, 0),
  );
  const heights = columns.map((clue) => numbersOf(clue).length * lineHeight + gap);
  return { left: Math.max(...widths) * text, top: Math.max(...heights) * text };
}

interface Props {
  puzzle: NonogramPuzzle;
  /** Which numbers to fade. */
  settled: { rows: boolean[][]; columns: boolean[][] };
  /** The clues stay in place while the board zooms, next to the lines in view. */
  view: View;
}

/** The numbers beside the rows and above the columns. */
export function Clues({ puzzle, settled, view }: Props) {
  const { size, rows, columns } = puzzle;
  const id = useId();
  const text = textSize(size);
  const { left, top } = measureClues(puzzle);
  const middle = (line: number, from: number) => (line + 0.5 - from) * view.scale;

  return (
    <g style={{ fontSize: `${text}px` }}>
      <clipPath id={`${id}-rows`}>
        <rect x={-left} width={left} height={size} />
      </clipPath>
      <clipPath id={`${id}-columns`}>
        <rect y={-top} width={size} height={top} />
      </clipPath>
      <g class="clue clue-rows" clip-path={`url(#${id}-rows)`}>
        {rows.map((clue, row) => {
          const y = middle(row, view.y) + toBaseline * text;
          let x = 0;
          return numbersOf(clue)
            .map((run, index) => ({ run, isSettled: settled.rows[row]![index]! }))
            .toReversed()
            .map(({ run, isSettled }, index) => {
              x -= gap * text;
              const place = { key: `${row}-${index}`, x, y };
              x -= String(run).length * digitWidth * text;
              return <ClueNumber {...place} run={run} isSettled={isSettled} />;
            });
        })}
      </g>
      <g class="clue clue-columns" clip-path={`url(#${id}-columns)`}>
        {columns.map((clue, column) =>
          numbersOf(clue).map((run, index, { length }) => (
            <ClueNumber
              key={`${column}-${index}`}
              x={middle(column, view.x)}
              y={(toBaseline - gap - lineHeight * (length - index - 0.5)) * text}
              run={run}
              isSettled={settled.columns[column]![index]!}
            />
          )),
        )}
      </g>
    </g>
  );
}

interface NumberProps {
  run: number;
  x: number;
  y: number;
  isSettled: boolean;
}

const ClueNumber = ({ run, x, y, isSettled }: NumberProps) => (
  <text class={isSettled ? 'clue-settled' : ''} x={x} y={y}>
    {run}
  </text>
);
