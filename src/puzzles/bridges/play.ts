import type { Mistake } from '../types';
import { areCrossing, countBridges, mostBridges } from './links';
import type { BridgesMove, BridgesPuzzle, BridgesState } from './types';

export function initialState({ links }: BridgesPuzzle): BridgesState {
  return { bridges: links.map(() => 0) };
}

/**
 * Leaves out links that a bridge crosses. Returns the same object if the move changes
 * nothing, so undo can skip it.
 */
export function applyMove(
  puzzle: BridgesPuzzle,
  state: BridgesState,
  move: BridgesMove,
): BridgesState {
  const changed = move.links.filter(
    (link) =>
      state.bridges[link] !== move.bridges &&
      (move.bridges === 0 || findInTheWay(puzzle, state, link).length === 0),
  );
  if (changed.length === 0) return state;
  const bridges = [...state.bridges];
  for (const link of changed) bridges[link] = move.bridges;
  return { bridges };
}

/** The links with bridges that cross this one. */
export function findInTheWay(
  { size, links }: BridgesPuzzle,
  { bridges }: BridgesState,
  link: number,
): number[] {
  return links.flatMap((other, index) =>
    bridges[index]! > 0 && areCrossing(size, links[link]!, other) ? [index] : [],
  );
}

/**
 * How many bridges a link gets when it is touched: one more, or none after the most it can
 * have. A second bridge is skipped if either island only needs one.
 */
export function nextBridges(
  { islands, links }: BridgesPuzzle,
  { bridges }: BridgesState,
  link: number,
): number {
  const { from, to } = links[link]!;
  const numbers = islands.flatMap(({ cell, number }) =>
    cell === from || cell === to ? [number] : [],
  );
  const next = bridges[link]! + 1;
  return next > Math.min(mostBridges, ...numbers) ? 0 : next;
}

export function isComplete({ solution }: BridgesPuzzle, { bridges }: BridgesState): boolean {
  return solution.every((count, link) => bridges[link] === count);
}

/** Links with more bridges than in the solution. Others could just not be finished. */
export function findMistakes({ solution }: BridgesPuzzle, { bridges }: BridgesState): Mistake[] {
  return bridges.flatMap((count, link) => (count > solution[link]! ? [{ link }] : []));
}

/**
 * Whether every number is right and only the connection between the islands is missing.
 * There is just one solution, so anything else with the right numbers falls apart.
 */
export function isSplit(puzzle: BridgesPuzzle, state: BridgesState): boolean {
  return (
    !isComplete(puzzle, state) &&
    puzzle.islands.every(
      ({ cell, number }) => countBridges(puzzle.links, state.bridges, cell) === number,
    )
  );
}
