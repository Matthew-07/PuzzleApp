import { startRecording } from '../solves/recorder';
import type { SolveStart } from '../solves/types';
import type { AnyPuzzleLogic } from '../puzzles/types';
import { loadPrepared, pickSeed } from '../puzzles/prepared';
import { generate } from '../puzzles/worker-client';
import { getValue, setValue } from '../storage/db';
import { createGame, type Game } from './game';
import { randomSeed } from './seed';

/** There is one saved game for each type of puzzle. */
const gameKey = (puzzleId: string) => `game:${puzzleId}`;
const variantKey = (puzzleId: string) => `variant:${puzzleId}`;
/** The seeds started for each variant, in order, so that puzzles don't come back. */
const playedKey = (puzzleId: string) => `played:${puzzleId}`;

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
export async function loadVariant({ id, replaced }: AnyPuzzleLogic): Promise<string | null> {
  const stored = await getValue(variantKey(id));
  return typeof stored === 'string' ? (replaced[stored] ?? stored) : null;
}

/** Starts a puzzle that the player hasn't had yet, a prepared one if there are any. */
export async function startNewGame(logic: AnyPuzzleLogic, wanted: string): Promise<Game> {
  const variantId = logic.replaced[wanted] ?? wanted;
  const [prepared, stored] = await Promise.all([
    loadPrepared(logic.id),
    getValue(playedKey(logic.id)),
  ]);
  const played = (stored ?? {}) as Record<string, string[]>;
  const own = played[variantId] ?? [];
  const seeds = (prepared?.[variantId] ?? []).map(([seed]) => seed);
  const seed = prepared ? pickSeed(seeds, own, Math.random()) : randomSeed();
  const game = await startGame(logic, variantId, seed, { source: 'new', scoreShown: false });
  await setValue(variantKey(logic.id), variantId);
  // Random seeds hardly ever come back, so there is no need to remember them.
  if (!prepared) return game;
  const others = own.filter((each) => each !== seed);
  await setValue(playedKey(logic.id), { ...played, [variantId]: [...others, seed] });
  return game;
}

/** Makes the puzzle for this seed and saves it, replacing the game in progress. */
export async function startGame(
  logic: AnyPuzzleLogic,
  variantId: string,
  seed: string,
  start: SolveStart,
): Promise<Game> {
  const puzzle = await generate(logic.id, variantId, seed);
  const game = await startRecording(createGame(logic, variantId, seed, puzzle), start);
  await saveGame(game);
  return game;
}
