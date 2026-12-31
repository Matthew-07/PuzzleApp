import { bridges } from './bridges';
import { calcudoku } from './calcudoku';
import { galaxies } from './galaxies';
import { islands } from './islands';
import { killer } from './killer';
import { lightUp } from './light-up';
import { lits } from './lits';
import { nonograms } from './nonograms';
import { parks } from './parks';
import { skyscrapers } from './skyscrapers';
import { slitherlink } from './slitherlink';
import { sudoku } from './sudoku';
import type { AnyExplainedLogic, AnyPuzzleLogic } from './types';

/** The logic of every playable puzzle, without anything that needs a page. */
const logics: readonly AnyPuzzleLogic[] = [
  parks,
  islands,
  nonograms,
  bridges,
  lightUp,
  slitherlink,
  skyscrapers,
  calcudoku,
  sudoku,
  killer,
  galaxies,
  lits,
];

export function findLogic(id: string): AnyPuzzleLogic {
  const logic = logics.find((candidate) => candidate.id === id);
  if (!logic) throw new Error(`Unknown puzzle: ${id}`);
  return logic;
}

export function findExplainedLogic(id: string): AnyExplainedLogic {
  const logic = findLogic(id);
  if (!('explain' in logic)) throw new Error(`${id} can't be explained`);
  return logic as AnyExplainedLogic;
}
