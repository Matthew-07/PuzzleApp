import { parks } from './parks';
import type { AnyPuzzleLogic } from './types';

/** The logic of every playable puzzle, without anything that needs a page. */
const logics: readonly AnyPuzzleLogic[] = [parks];

export function findLogic(id: string): AnyPuzzleLogic {
  const logic = logics.find((candidate) => candidate.id === id);
  if (!logic) throw new Error(`Unknown puzzle: ${id}`);
  return logic;
}
