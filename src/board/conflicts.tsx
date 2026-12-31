import './conflicts.css';

interface Props {
  /** Of the board, in cells. */
  size: number;
  cells: Iterable<number>;
}

/**
 * Points out cells where a rule is plainly broken, see `findConflicts`. Drawn above the marks.
 * For clues and lines, `conflicts.css` has classes that look the same.
 */
export function ConflictCells({ size, cells }: Props) {
  return (
    <g class="conflict-cells">
      {[...cells].map((cell) => (
        <rect
          key={cell}
          class="conflict-cell"
          data-conflict={cell}
          x={(cell % size) + 0.07}
          y={Math.floor(cell / size) + 0.07}
          width="0.86"
          height="0.86"
          rx="0.16"
        />
      ))}
    </g>
  );
}
