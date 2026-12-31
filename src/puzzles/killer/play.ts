import { addPeers } from '../candidates';
import { findEqualDigits, type Peers } from '../numbers';
import type { Mistake } from '../types';
import { shapeOf } from './solve';
import type { KillerPuzzle, KillerState } from './types';

const allPeers = new WeakMap<KillerPuzzle, Peers>();

/** Cells in the same row, column, box or cage, which can't have the same digit. */
export function findPeers(puzzle: KillerPuzzle): Peers {
  const known = allPeers.get(puzzle);
  if (known) return known;
  const { size, cages } = puzzle;
  const peers = addPeers(
    shapeOf(size).grid.peers,
    cages.map(({ cells }) => cells),
  );
  allPeers.set(puzzle, peers);
  return peers;
}

/**
 * Equal digits, and cages that can't get their sum any more: over it, or already there with
 * cells left to fill, or full without it. Those come with their number, as a clue.
 */
export function findConflicts(puzzle: KillerPuzzle, state: KillerState): Mistake[] {
  const { values } = state;
  const broken = puzzle.cages.flatMap(({ cells, sum }, clue): Mistake[] => {
    const filled = cells.filter((cell) => values[cell] !== null);
    const left = sum - filled.reduce((total, cell) => total + values[cell]!, 0);
    const isFull = filled.length === cells.length;
    const isPossible = isFull ? left === 0 : left > 0;
    return isPossible ? [] : [{ clue }, ...filled.map((cell) => ({ cell }))];
  });
  return [...findEqualDigits(state, findPeers(puzzle)), ...broken];
}
