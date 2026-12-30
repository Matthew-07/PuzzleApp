import type { PuzzleModule } from '../../module';
import type { Variant } from '../../types';
import { bridges } from '..';
import { isSplit } from '../play';
import type { BridgesMove, BridgesPuzzle, BridgesState } from '../types';
import { BridgesBoard } from './board';

export const bridgesModule: PuzzleModule<BridgesPuzzle, BridgesState, BridgesMove, Variant> = {
  logic: bridges,
  describeVariant: ({ size }) => `${size}×${size}`,
  describeRule: () =>
    'Connect all islands. Numbers count their bridges, at most two each way.',
  describeState: (puzzle, state) =>
    isSplit(puzzle, state) ? 'The islands aren’t all connected yet' : null,
  clearMove: ({ links }) => ({ links: [...links.keys()], bridges: 0 }),
  Board: BridgesBoard,
  spottedExample: 'The 4 in the corner needs two bridges both ways',
};
