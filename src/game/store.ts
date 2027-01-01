import { findLogic } from '../puzzles/logic';
import { loadSolves, startRecording } from '../solves/recorder';
import { gameFromSolve } from '../solves/review';
import type { SolveStart } from '../solves/types';
import type { AnyPuzzleLogic } from '../puzzles/types';
import { loadPrepared, pickSeed, type PreparedList } from '../puzzles/prepared';
import { generate } from '../puzzles/worker-client';
import { deleteValues, getValue, getValues, setValue } from '../storage/db';
import { createGame, isTouched, type Game, versionOf } from './game';
import { randomSeed, readCode } from './seed';

/** There is one saved game for each type of puzzle. */
const gameKey = (puzzleId: string) => `game:${puzzleId}`;
const variantKey = (puzzleId: string) => `variant:${puzzleId}`;
/** The seeds started for each variant, in order, so that puzzles don't come back. */
const playedKey = (puzzleId: string) => `played:${puzzleId}`;
/** Games that made way for another one. */
const pastKey = (puzzleId: string, startedAt: number | string) => `past:${puzzleId}:${startedAt}`;
const importedKey = 'recordings-imported';

export type PastGame = Game & { startedAt: number };

export interface HistoryEntry {
  game: Game;
  /** Whether it is still the saved game of its type. */
  isCurrent: boolean;
}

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
  const [prepared, played] = await Promise.all([loadPrepared(logic.id), loadPlayed(logic.id)]);
  const seeds = (prepared?.[variantId] ?? []).map(([seed]) => seed);
  const seed = prepared ? pickSeed(seeds, played[variantId] ?? [], Math.random()) : randomSeed();
  const game = await startGame(logic, variantId, seed, { source: 'new', scoreShown: false });
  await setValue(variantKey(logic.id), variantId);
  // Random seeds hardly ever come back, so there is no need to remember them.
  if (prepared) await rememberPlayed(logic.id, variantId, seed);
  return game;
}

/**
 * Starts the puzzle for a seed or a whole code that the player typed. A seed alone is for the
 * chosen variant. Returns what is wrong if there is no such puzzle.
 */
export async function startFromCode(
  logic: AnyPuzzleLogic,
  chosen: string,
  text: string,
): Promise<string | null> {
  const code = readCode(text);
  if (!code) return 'That isn’t a seed.';
  if (code.version !== undefined && code.version !== versionOf(logic, code.variantId ?? chosen)) {
    return 'This puzzle is from another version of the app.';
  }
  const isKnown = (id: string) => Object.hasOwn(logic.replaced, id) || logic.variants.some((v) => v.id === id);
  if (code.variantId && !isKnown(code.variantId)) return `There is no ${code.variantId} board here.`;
  const prepared = await loadPrepared(logic.id);
  const variantId = code.variantId ?? findLevel(logic, prepared, chosen, code.seed);
  // Any other seed would give a puzzle too, but not one of that level.
  if (!variantId) return 'There is no puzzle with this seed for this board.';
  await startGame(logic, variantId, code.seed, { source: 'seed', scoreShown: false });
  if (prepared?.[variantId]) await rememberPlayed(logic.id, variantId, code.seed);
  return null;
}

/** The variant with this seed: the chosen one, or another level of the same board. */
function findLevel(
  { variants }: AnyPuzzleLogic,
  prepared: PreparedList | null,
  chosen: string,
  seed: string,
): string | undefined {
  if (!prepared) return chosen;
  const { mode, size } = variants.find(({ id }) => id === chosen)!;
  return variants.find(
    (each) =>
      each.mode === mode &&
      each.size === size &&
      prepared[each.id]?.some(([listed]) => listed === seed),
  )?.id;
}

async function loadPlayed(puzzleId: string): Promise<Record<string, string[]>> {
  return ((await getValue(playedKey(puzzleId))) ?? {}) as Record<string, string[]>;
}

async function rememberPlayed(puzzleId: string, variantId: string, seed: string): Promise<void> {
  const played = await loadPlayed(puzzleId);
  const others = (played[variantId] ?? []).filter((each) => each !== seed);
  await setValue(playedKey(puzzleId), { ...played, [variantId]: [...others, seed] });
}

/** Makes the puzzle for this seed and starts it. */
export async function startGame(
  logic: AnyPuzzleLogic,
  variantId: string,
  seed: string,
  start: SolveStart,
): Promise<Game> {
  const puzzle = await generate(logic.id, variantId, seed);
  return beginGame(createGame(logic, variantId, seed, puzzle), start);
}

/** Saves a new game, with a recording if the player wants those. The last one goes to the history. */
export async function beginGame(game: Game, start: SolveStart): Promise<Game> {
  const begun = await startRecording({ ...game, startedAt: Date.now() }, start);
  await keepCurrent(game.puzzleId);
  await saveGame(begun);
  return begun;
}

/** Puts the current game of this type in the history, if anything was done in it. */
async function keepCurrent(puzzleId: string): Promise<void> {
  const current = await loadGame(puzzleId);
  if (!current || !isTouched(current)) return;
  const startedAt = current.startedAt ?? Date.now();
  await setValue(pastKey(puzzleId, startedAt), { ...current, startedAt });
}

/** Goes on with an unfinished game from the history, which takes the place of the current one. */
export async function continuePast(game: PastGame): Promise<void> {
  await keepCurrent(game.puzzleId);
  await saveGame(game);
  await deleteValues(pastKey(game.puzzleId, game.startedAt));
}

export async function loadPast(puzzleId: string, startedAt: string): Promise<PastGame | null> {
  return readGame(await getValue(pastKey(puzzleId, startedAt))) as PastGame | null;
}

/** Every game that something was done in, the newest first. */
export async function loadHistory(): Promise<HistoryEntry[]> {
  await importRecordings();
  const [current, past] = await Promise.all([loadGames('game:'), loadGames('past:')]);
  const entries = [
    ...current.filter(isTouched).map((game) => ({ game, isCurrent: true })),
    ...past.map((game) => ({ game, isCurrent: false })),
  ];
  const known = new Set<string>();
  return entries
    .filter(({ game: { puzzleId, startedAt } }) => {
      const key = `${puzzleId}:${startedAt}`;
      return startedAt === undefined || (!known.has(key) && known.add(key));
    })
    .sort((a, b) => (b.game.startedAt ?? Infinity) - (a.game.startedAt ?? Infinity));
}

async function loadGames(prefix: string): Promise<Game[]> {
  return (await getValues(prefix)).map(readGame).filter((game) => game !== null);
}

/** Once: adds what was recorded before there was a history. */
async function importRecordings(): Promise<void> {
  if (await getValue(importedKey)) return;
  const games = [...(await loadGames('game:')), ...(await loadGames('past:'))];
  const known = new Set(games.map(({ solveId }) => solveId));
  const missing = (await loadSolves()).filter(({ id }) => !known.has(id));
  await Promise.all(
    missing.map(async (solve) => {
      try {
        const game = gameFromSolve(findLogic(solve.puzzleId), solve);
        if (isTouched(game)) await setValue(pastKey(game.puzzleId, solve.startedAt), game);
      } catch (error) {
        console.warn('Could not add a recording to the history', error);
      }
    }),
  );
  await setValue(importedKey, true);
}
