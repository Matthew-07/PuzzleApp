import { bridges } from './bridges';
import { islands } from './islands';
import { lightUp } from './light-up';
import { nonograms } from './nonograms';
import { parks } from './parks';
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
  sudoku,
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
