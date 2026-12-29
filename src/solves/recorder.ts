import type { Game } from '../game/game';
import { loadSettings } from '../settings/settings';
import { deleteValues, getValue, getValues, setValue } from '../storage/db';
import type { Solve, SolveAction, SolveStart } from './types';

/**
 * Records solves on this device, if the player turned that on. Nothing here sends them
 * anywhere, see `export.ts`.
 */

const prefix = 'solve:';
const playerKey = 'player';

/** One for each time the app is started. */
const session = crypto.randomUUID();

export interface Recorder {
  readonly solve: Solve;
  add(action: SolveAction): void;
}

/** Shared by all screens, so that none of them saves an older version over another's. */
const recorders = new Map<string, Recorder>();

/** Starts a recording of a new game, and returns the game with a link to it. */
export async function startRecording(game: Game, start: SolveStart): Promise<Game> {
  if (!(await loadSettings()).recordSolves) return game;
  const { puzzleId, variantId, seed, generatorVersion, puzzle, setup = [] } = game;
  const now = new Date();
  const solve: Solve = {
    format: 1,
    id: crypto.randomUUID(),
    player: await loadPlayer(),
    puzzleId,
    variantId,
    seed,
    generatorVersion,
    puzzle,
    setup,
    start,
    startedAt: now.getTime(),
    utcOffset: -now.getTimezoneOffset(),
    events: [],
  };
  await setValue(prefix + solve.id, solve);
  return { ...game, solveId: solve.id };
}

/** Continues a game's recording. Null if there is none, or if recording is turned off. */
export async function openRecorder({ solveId }: Game): Promise<Recorder | null> {
  if (!solveId || !(await loadSettings()).recordSolves) return null;
  const known = recorders.get(solveId);
  if (known) return known;
  const solve = (await getValue(prefix + solveId)) as Solve | undefined;
  // It may have been deleted, or opened by another screen in the meantime.
  if (!solve) return null;
  const recorder = recorders.get(solveId) ?? createRecorder(solve);
  recorders.set(solveId, recorder);
  return recorder;
}

function createRecorder(solve: Solve): Recorder {
  let isSaving = false;
  let isChanged = false;

  /** One at a time, as events can come faster than they are saved. */
  async function save(): Promise<void> {
    isChanged = true;
    if (isSaving) return;
    isSaving = true;
    try {
      while (isChanged && recorders.has(solve.id)) {
        isChanged = false;
        await setValue(prefix + solve.id, solve);
      }
    } catch (error) {
      console.warn('Could not save the recording', error);
    } finally {
      isSaving = false;
    }
  }

  return {
    solve,
    add(action) {
      solve.events.push({ at: Date.now() - solve.startedAt, ...action });
      void save();
    },
  };
}

export const openAction = (): SolveAction => ({
  type: 'open',
  session,
  build: __BUILD__,
  screen: [innerWidth, innerHeight],
});

/** From the oldest to the newest. */
export async function loadSolves(): Promise<Solve[]> {
  const solves = (await getValues(prefix)) as Solve[];
  return solves.sort((a, b) => a.startedAt - b.startedAt);
}

export async function deleteSolves(): Promise<void> {
  recorders.clear();
  await deleteValues(prefix);
}

/** Made up the first time that it is needed. */
export async function loadPlayer(): Promise<string> {
  const stored = await getValue(playerKey);
  if (typeof stored === 'string') return stored;
  const player = crypto.randomUUID();
  await setValue(playerKey, player);
  return player;
}
