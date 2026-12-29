import { randomSeed } from './seed';
import { startRecording } from '../solves/recorder';
import type { SolveStart } from '../solves/types';
import type { AnyPuzzleLogic } from '../puzzles/types';
import { generate } from '../puzzles/worker-client';
import { getValue, setValue } from '../storage/db';
import { createGame, type Game } from './game';

/** There is one saved game for each type of puzzle. */
const gameKey = (puzzleId: string) => `game:${puzzleId}`;
const variantKey = (puzzleId: string) => `variant:${puzzleId}`;

/** Turns whatever was stored into a current game. Add migrations here. */
export function readGame(stored: unknown): Game | null {
  if (typeof stored !== 'object' || stored === null) return null;
  return (stored as Partial<Game>).version === 1 ? (stored as Game) : null;
}

export async function loadGame(puzzleId: string): Promise<Game | null> {
  return readGame(await getValue(gameKey(puzzleId)));
}

export function saveGame(game: Game): Promise<void> {
  return setValue(gameKey(game.puzzleId), game);
}

/** The variant chosen last time. */
export async function loadVariant(puzzleId: string): Promise<string | null> {
  const stored = await getValue(variantKey(puzzleId));
  return typeof stored === 'string' ? stored : null;
}

/** Makes a puzzle and saves it, replacing the game in progress. */
export async function startGame(
  logic: AnyPuzzleLogic,
  variantId: string,
  seed = randomSeed(),
  start: SolveStart = { source: 'new', scoreShown: false },
): Promise<Game> {
  const puzzle = await generate(logic.id, variantId, seed);
  const game = await startRecording(createGame(logic, variantId, seed, puzzle), start);
  await Promise.all([saveGame(game), setValue(variantKey(logic.id), variantId)]);
  return game;
}
