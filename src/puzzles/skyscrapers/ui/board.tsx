import { useMemo } from 'preact/hooks';
import { NumberBoard } from '../../../board/number-board';
import { NumberPad } from '../../../ui/number-pad';
import { createNumberGrid } from '../../candidates';
import type { BoardProps, PadProps } from '../../module';
import type { SkyscrapersMove, SkyscrapersPuzzle, SkyscrapersState } from '../types';
import { Clues, clueRoom } from './clues';

export function SkyscrapersBoard(
  props: BoardProps<SkyscrapersPuzzle, SkyscrapersState, SkyscrapersMove>,
) {
  const { puzzle, state, conflicts = [], locked, onMove } = props;
  const { size } = puzzle;
  const { peers } = useMemo(() => createNumberGrid(size), [size]);
  return (
    <NumberBoard
      {...props}
      label={`Skyscrapers board, ${size} by ${size}`}
      peers={peers}
      margin={clueRoom}
    >
      <Clues puzzle={puzzle} state={state} conflicts={conflicts} locked={locked} onMark={onMove} />
    </NumberBoard>
  );
}

export function SkyscrapersPad(
  props: PadProps<SkyscrapersPuzzle, SkyscrapersState, SkyscrapersMove>,
) {
  const { size } = props.puzzle;
  const { peers } = useMemo(() => createNumberGrid(size), [size]);
  return <NumberPad {...props} peers={peers} />;
}
