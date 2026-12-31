import { bridgesModule } from './bridges/ui/module';
import { calcudokuModule } from './calcudoku/ui/module';
import { galaxiesModule } from './galaxies/ui/module';
import { islandsModule } from './islands/ui/module';
import { killerModule } from './killer/ui/module';
import { lightUpModule } from './light-up/ui/module';
import { litsModule } from './lits/ui/module';
import type { AnyPuzzleModule } from './module';
import { nonogramsModule } from './nonograms/ui/module';
import { parksModule } from './parks/ui/module';
import { skyscrapersModule } from './skyscrapers/ui/module';
import { slitherlinkModule } from './slitherlink/ui/module';
import { sudokuModule } from './sudoku/ui/module';

export interface PuzzleInfo {
  id: string;
  name: string;
  /** Other names that people may know it by. */
  otherNames: readonly string[];
  /** Missing until the puzzle can be played. */
  module?: AnyPuzzleModule;
}

/** Every puzzle type is listed here, in the order of the home screen. */
export const puzzles: readonly PuzzleInfo[] = [
  {
    id: 'parks',
    name: 'Parks',
    otherNames: ['Star Battle', 'Queens', 'Kings', 'Two Not Touch'],
    module: parksModule,
  },
  {
    id: 'islands',
    name: 'Islands',
    otherNames: ['Shimaguni', 'The City Rises'],
    module: islandsModule,
  },
  {
    id: 'nonograms',
    name: 'Nonograms',
    otherNames: ['Picross', 'Griddlers', 'Hanjie'],
    module: nonogramsModule,
  },
  {
    id: 'bridges',
    name: 'Bridges',
    otherNames: ['Hashi', 'Hashiwokakero', 'Atoms'],
    module: bridgesModule,
  },
  {
    id: 'light-up',
    name: 'Light Up',
    otherNames: ['Akari', 'Bijutsukan'],
    module: lightUpModule,
  },
  {
    id: 'slitherlink',
    name: 'Slitherlink',
    otherNames: ['Loop the Loop', 'Fences', 'Loopy'],
    module: slitherlinkModule,
  },
  {
    id: 'sudoku',
    name: 'Sudoku',
    otherNames: ['Number Place', 'Nanpure'],
    module: sudokuModule,
  },
  {
    id: 'killer',
    name: 'Killer Sudoku',
    otherNames: ['Sumdoku', 'Addoku', 'Samunanpure'],
    module: killerModule,
  },
  {
    id: 'skyscrapers',
    name: 'Skyscrapers',
    otherNames: ['Towers', 'Building Heights'],
    module: skyscrapersModule,
  },
  {
    id: 'calcudoku',
    name: 'Calcudoku',
    otherNames: ['KenKen', 'Mathdoku', 'KenDoku'],
    module: calcudokuModule,
  },
  {
    id: 'galaxies',
    name: 'Galaxies',
    otherNames: ['Tentai Show', 'Spiral Galaxies', 'Sym-a-Pix'],
    module: galaxiesModule,
  },
  {
    id: 'lits',
    name: 'LITS',
    otherNames: ['Nuruomino'],
    module: litsModule,
  },
];

export function findPuzzle(id: string): PuzzleInfo | undefined {
  return puzzles.find((puzzle) => puzzle.id === id);
}
