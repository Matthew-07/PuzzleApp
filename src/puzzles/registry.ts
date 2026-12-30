import type { AnyPuzzleModule } from './module';
import { nonogramsModule } from './nonograms/ui/module';
import { parksModule } from './parks/ui/module';

export interface PuzzleInfo {
  id: string;
  name: string;
  tagline: string;
  /** Missing until the puzzle can be played. */
  module?: AnyPuzzleModule;
}

/** Every puzzle type is listed here, in the order of the home screen. */
export const puzzles: readonly PuzzleInfo[] = [
  { id: 'parks', name: 'Parks', tagline: 'Rows, columns and regions', module: parksModule },
  { id: 'bridges', name: 'Bridges', tagline: 'Connect every island' },
  {
    id: 'nonograms',
    name: 'Nonograms',
    tagline: 'Fill cells from the clues',
    module: nonogramsModule,
  },
];

export function findPuzzle(id: string): PuzzleInfo | undefined {
  return puzzles.find((puzzle) => puzzle.id === id);
}
