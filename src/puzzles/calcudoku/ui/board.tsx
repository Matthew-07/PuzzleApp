import { useMemo } from 'preact/hooks';
import { toBaseline } from '../../../board/geometry';
import { borderPath } from '../../../board/lines';
import { NumberBoard } from '../../../board/number-board';
import { NumberPad } from '../../../ui/number-pad';
import type { Cage } from '../../cages';
import { createNumberGrid } from '../../candidates';
import type { BoardProps, PadProps } from '../../module';
import type { NumberMove, NumberState } from '../../numbers';
import type { CalcudokuPuzzle } from '../types';
import './board.css';

export function CalcudokuBoard(props: BoardProps<CalcudokuPuzzle, NumberState, NumberMove>) {
  const { size, cages } = props.puzzle;
  const { peers } = useMemo(() => createNumberGrid(size), [size]);
  const borders = useMemo(() => {
    const cageOf = Array.from({ length: size * size }, (_, cell) =>
      cages.findIndex(({ cells }) => cells.includes(cell)),
    );
    return borderPath(size, cageOf);
  }, [size, cages]);
  return (
    <NumberBoard
      {...props}
      label={`Calcudoku board, ${size} by ${size}`}
      peers={peers}
      borders={borders}
      hasLabels
    >
      <CageLabels size={size} cages={cages} />
    </NumberBoard>
  );
}

/** What each cage has to make, in the corner of its first cell. */
function CageLabels({ size, cages }: { size: number; cages: readonly Cage[] }) {
  // About as large on every board, although the cells aren't. More wouldn't leave room for notes.
  const textSize = Math.min(0.23, 0.035 * size);
  return (
    <g class="cage-labels" style={{ fontSize: `${textSize}px` }}>
      {cages.map(({ cells: [first], operation, target }) => (
        <text
          key={first}
          data-label={first}
          // The corner of the board is round.
          x={(first! % size) + (first === 0 ? 0.2 : 0.13)}
          y={Math.floor(first! / size) + 0.06 + textSize * (0.5 + toBaseline)}
        >
          {target}
          {operation}
        </text>
      ))}
    </g>
  );
}

export function CalcudokuPad(props: PadProps<CalcudokuPuzzle, NumberState, NumberMove>) {
  const { size } = props.puzzle;
  const { peers } = useMemo(() => createNumberGrid(size), [size]);
  return <NumberPad {...props} peers={peers} />;
}
