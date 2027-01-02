import type { AnyPuzzleLogic } from '../puzzles/types';

/**
 * A puzzle being played. Moves are kept instead of positions: undo and redo only change
 * how many of them are applied. The whole puzzle is stored as well as its seed, so a
 * change to the generator can't break a game in progress.
 */
export interface Game {
  version: 1;
  puzzleId: string;
  variantId: string;
  seed: string;
  generatorVersion: number;
  puzzle: unknown;
  /** Moves that were made for the player, to start partway. They can't be undone. */
  setup?: unknown[];
  moves: unknown[];
  /** How many of `moves` are applied. Those after it can be redone. */
  position: number;
  /** Time spent with the puzzle on screen. */
  elapsedMs: number;
  completed: boolean;
  /** Real time in milliseconds since 1970. Missing in games from before there was a history. */
  startedAt?: number;
  /** How hard it felt from 1 to 5, if the player was asked. */
  felt?: number;
  /** Its recording, if the player wants those. */
  solveId?: string;
}

/** Which version of the generator makes the puzzles of a variant. */
export const versionOf = (logic: AnyPuzzleLogic, variantId: string): number =>
  logic.variantVersions?.[variantId] ?? logic.generatorVersion;

export function createGame(
  logic: AnyPuzzleLogic,
  variantId: string,
  seed: string,
  puzzle: unknown,
): Game {
  return {
    version: 1,
    puzzleId: logic.id,
    variantId,
    seed,
    generatorVersion: versionOf(logic, variantId),
    puzzle,
    moves: [],
    position: 0,
    elapsedMs: 0,
    completed: false,
  };
}

/** The same puzzle from the start, or from the position after the `setup` moves. */
export function restartGame(logic: AnyPuzzleLogic, game: Game, setup: unknown[] = []): Game {
  const { variantId, seed, puzzle, generatorVersion } = game;
  return { ...createGame(logic, variantId, seed, puzzle), generatorVersion, setup };
}

/** Makes a move, or several that were filled in for the player in one go, as a list. */
export function applyMove(logic: AnyPuzzleLogic, puzzle: unknown, state: unknown, move: unknown) {
  const moves: unknown[] = Array.isArray(move) ? move : [move];
  return moves.reduce((before, each) => logic.applyMove(puzzle, before, each), state);
}

export function currentState(logic: AnyPuzzleLogic, game: Game): unknown {
  return [...(game.setup ?? []), ...game.moves.slice(0, game.position)].reduce<unknown>(
    (state, move) => applyMove(logic, game.puzzle, state, move),
    logic.initialState(game.puzzle),
  );
}

/**
 * Makes a move, dropping any that were undone. If it `joinsLast`, it takes the place of the
 * move before it, unless that was undone. A finished game no longer changes.
 */
export function play(
  logic: AnyPuzzleLogic,
  game: Game,
  move: unknown,
  joinsLast = false,
): Game {
  if (game.completed) return game;
  if (joinsLast && canUndo(game) && !canRedo(game)) {
    const shorter = { ...game, moves: game.moves.slice(0, -1), position: game.position - 1 };
    return play(logic, shorter, move);
  }
  const before = currentState(logic, game);
  const after = applyMove(logic, game.puzzle, before, move);
  if (after === before) return game;
  return {
    ...game,
    moves: [...game.moves.slice(0, game.position), move],
    position: game.position + 1,
    completed: logic.isComplete(game.puzzle, after),
  };
}

/** Whether anything was done in it, so that it belongs in the history. */
export const isTouched = (game: Game) => game.completed || game.moves.length > 0;

export const canUndo = (game: Game) => !game.completed && game.position > 0;
export const canRedo = (game: Game) => !game.completed && game.position < game.moves.length;

export function undo(game: Game): Game {
  return canUndo(game) ? { ...game, position: game.position - 1 } : game;
}

export function redo(game: Game): Game {
  return canRedo(game) ? { ...game, position: game.position + 1 } : game;
}

/** For example 4:07, or 1:02:09 for very long games. */
export function formatTime(milliseconds: number): string {
  const seconds = Math.floor(milliseconds / 1000);
  const parts = [Math.floor(seconds / 60) % 60, seconds % 60];
  const hours = Math.floor(seconds / 3600);
  const [minutes, rest] = parts.map(String);
  return hours > 0
    ? `${hours}:${minutes!.padStart(2, '0')}:${rest!.padStart(2, '0')}`
    : `${minutes}:${rest!.padStart(2, '0')}`;
}
