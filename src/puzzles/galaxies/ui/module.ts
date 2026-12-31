import { canZoomEdges } from '../../../board/use-edges';
import { clearEdges } from '../../edges';
import type { PuzzleModule } from '../../module';
import type { Variant } from '../../types';
import { galaxies } from '..';
import { hasLooseBorders } from '../play';
import type { GalaxiesMove, GalaxiesPuzzle, GalaxiesState } from '../types';
import { GalaxiesBoard } from './board';

export const galaxiesModule: PuzzleModule<GalaxiesPuzzle, GalaxiesState, GalaxiesMove, Variant> = {
  logic: galaxies,
  describeVariant: ({ size }) => `${size}×${size}`,
  describeRule: ({ size }) =>
    'Draw borders around galaxies. Each has one dot and looks the same upside down.' +
    (canZoomEdges(size) ? ' Pinch to zoom.' : ''),
  describeState: (puzzle, state) =>
    hasLooseBorders(puzzle, state) ? 'Some borders are inside a galaxy' : null,
  clearMove: clearEdges,
  Board: GalaxiesBoard,
  spottedExample: 'Only one dot can reach the cell in the corner',
};
