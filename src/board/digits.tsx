import { toBaseline } from './geometry';

const digitSize = 0.62;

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
  const looks = ['digit', isGiven && 'digit-given', isWrong && 'digit-wrong'];
  return (
    <text
      class={looks.filter(Boolean).join(' ')}
      data-cell={cell}
      style={{ fontSize: `${digitSize}px` }}
      x={(cell % size) + 0.5}
      y={Math.floor(cell / size) + (hasLabels ? 0.55 : 0.5) + digitSize * toBaseline}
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
  const top = hasLabels ? 0.27 : 0.07;
  const height = (0.95 - top) / rows;
  // Not much larger on boards with few digits, or they would look like answers.
  const textSize = Math.min(0.27, height * 0.98);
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
