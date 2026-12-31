import { useMemo } from 'preact/hooks';
import { CageLabels } from '../../../board/cages';
import { borderPath } from '../../../board/lines';
import { NumberBoard } from '../../../board/number-board';
import { NumberPad } from '../../../ui/number-pad';
import { createNumberGrid } from '../../candidates';
import type { BoardProps, PadProps } from '../../module';
import type { NumberMove, NumberState } from '../../numbers';
import type { CalcudokuPuzzle } from '../types';

export function CalcudokuBoard(props: BoardProps<CalcudokuPuzzle, NumberState, NumberMove>) {
  const { size, cages } = props.puzzle;
  const { peers } = useMemo(() => createNumberGrid(size), [size]);
  const { borders, labels } = useMemo(() => {
    const cageOf = Array.from({ length: size * size }, (_, cell) =>
      cages.findIndex(({ cells }) => cells.includes(cell)),
    );
    return {
      borders: borderPath(size, cageOf),
      labels: cages.map(({ cells, operation, target }) => ({
        cell: cells[0]!,
        text: `${target}${operation}`,
      })),
    };
  }, [size, cages]);
  return (
    <NumberBoard
      {...props}
      label={`Calcudoku board, ${size} by ${size}`}
      peers={peers}
      borders={borders}
      hasLabels
      // About as large on every board, although the cells aren't.
      under={<CageLabels size={size} labels={labels} textSize={Math.min(0.22, 0.035 * size)} />}
    />
  );
}

export function CalcudokuPad(props: PadProps<CalcudokuPuzzle, NumberState, NumberMove>) {
  const { size } = props.puzzle;
  const { peers } = useMemo(() => createNumberGrid(size), [size]);
  return <NumberPad {...props} peers={peers} />;
}
