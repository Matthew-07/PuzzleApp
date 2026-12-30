import { useMemo } from 'preact/hooks';
import type { NonogramPuzzle } from '../types';

/** Text size in cells. Cells get smaller on bigger boards, but the numbers must stay readable. */
const textSize = (size: number) => (size <= 5 ? 0.38 : size <= 10 ? 0.5 : 0.62);
const digitWidth = 0.6;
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
  finished: { rows: boolean[]; columns: boolean[] };
}

/** The numbers beside the rows and above the columns, faded for lines that match them. */
export function Clues({ puzzle, finished }: Props) {
  const text = textSize(puzzle.size);
  const places = useMemo(() => {
    const rows = puzzle.rows.map((clue, row) => {
      let x = 0;
      return numbersOf(clue).toReversed().map((run) => {
        x -= gap * text;
        const place = { run, x, y: row + 0.5 };
        x -= String(run).length * digitWidth * text;
        return place;
      });
    });
    const columns = puzzle.columns.map((clue, column) =>
      numbersOf(clue).toReversed().map((run, index) => ({
        run,
        x: column + 0.5,
        y: -(gap + lineHeight * (index + 0.5)) * text,
      })),
    );
    return { rows, columns };
  }, [puzzle]);

  return (
    <g style={{ fontSize: `${text}px` }}>
      {(['rows', 'columns'] as const).map((kind) =>
        places[kind].map((numbers, line) => (
          <g
            key={`${kind}-${line}`}
            class={`clue clue-${kind} ${finished[kind][line] ? 'clue-finished' : ''}`}
          >
            {numbers.map(({ run, x, y }, index) => (
              <text key={index} x={x} y={y}>
                {run}
              </text>
            ))}
          </g>
        )),
      )}
    </g>
  );
}
