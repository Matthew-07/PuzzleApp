import { useMemo } from 'preact/hooks';
import { CageLabels, CageOutlines } from '../../../board/cages';
import { borderPath } from '../../../board/lines';
import { NumberBoard } from '../../../board/number-board';
import { NumberPad } from '../../../ui/number-pad';
import type { BoardProps, PadProps } from '../../module';
import { findPeers } from '../play';
import { shapeOf } from '../solve';
import type { KillerMove, KillerPuzzle, KillerState } from '../types';

export function KillerBoard(props: BoardProps<KillerPuzzle, KillerState, KillerMove>) {
  const { puzzle, conflicts = [] } = props;
  const { size, cages } = puzzle;
  const { borders, labels } = useMemo(() => {
    const { boxes } = shapeOf(size);
    const boxOf = puzzle.solution.map((_, cell) => boxes.findIndex((box) => box.includes(cell)));
    return {
      borders: borderPath(size, boxOf),
      labels: cages.map(({ cells, sum }) => ({ cell: cells[0]!, text: String(sum) })),
    };
  }, [puzzle]);
  const broken = new Set(conflicts.flatMap((each) => ('clue' in each ? [each.clue] : [])));
  return (
    <NumberBoard
      {...props}
      label={`Killer Sudoku board, ${size} by ${size}`}
      peers={findPeers(puzzle)}
      borders={borders}
      hasLabels
      under={
        <>
          <CageOutlines size={size} cages={cages} />
          <CageLabels size={size} labels={labels} broken={broken} />
        </>
      }
    />
  );
}

export const KillerPad = (props: PadProps<KillerPuzzle, KillerState, KillerMove>) => (
  <NumberPad {...props} peers={findPeers(props.puzzle)} />
);
