import { toBaseline } from './geometry';

const digitSize = 0.62;
/** Smaller and out of the way of a label in the corner. */
const besideLabel = { size: 0.54, x: 0.55, y: 0.61 };

interface DigitProps {
  digit: number;
  cell: number;
  /** Of the board, in cells. */
  size: number;
  isGiven: boolean;
  isWrong: boolean;
  /** Whether there is a label in the corner of some cells, so that all digits make room. */
  hasLabels: boolean;
}

/** The digit of a cell. */
export function Digit({ digit, cell, size, isGiven, isWrong, hasLabels }: DigitProps) {
  const { size: textSize, x, y } = hasLabels ? besideLabel : { size: digitSize, x: 0.5, y: 0.5 };
  const looks = ['digit', isGiven && 'digit-given', isWrong && 'digit-wrong'];
  return (
    <text
      class={looks.filter(Boolean).join(' ')}
      data-cell={cell}
      style={{ fontSize: `${textSize}px` }}
      x={(cell % size) + x}
      y={Math.floor(cell / size) + y + textSize * toBaseline}
    >
      {digit}
    </text>
  );
}

const perRow = 3;

interface NotesProps {
  notes: readonly number[];
  cell: number;
  size: number;
  /** The digit that is pointed out everywhere, if there is one. */
  equalTo: number | null;
  hasLabels: boolean;
}

/** Small digits, each always in the same place of the cell. */
export function Notes({ notes, cell, size, equalTo, hasLabels }: NotesProps) {
  const rows = Math.ceil(size / perRow);
  // Inside the line around a cage, if there are labels.
  const [top, bottom] = hasLabels ? [0.3, 0.9] : [0.07, 0.95];
  const height = (bottom - top) / rows;
  // Not much larger on boards with few digits, or they would look like answers.
  const textSize = Math.min(0.27, hasLabels ? height * 1.05 : height * 0.98);
  return (
    <g data-notes={cell}>
      {notes.map((digit) => {
        const index = digit - 1;
        return (
          <text
            key={digit}
            class={digit === equalTo ? 'digit-note digit-note-equal' : 'digit-note'}
            style={{ fontSize: `${textSize}px` }}
            x={(cell % size) + 0.22 + (index % perRow) * 0.28}
            y={
              Math.floor(cell / size) +
              top +
              height * (Math.floor(index / perRow) + 0.5) +
              textSize * toBaseline
            }
          >
            {digit}
          </text>
        );
      })}
    </g>
  );
}
