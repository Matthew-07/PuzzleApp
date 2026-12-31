import { useEffect, useRef, useState } from 'preact/hooks';
import type { AnyPuzzleLogic } from '../puzzles/types';
import { openAction, openRecorder, type Recorder } from '../solves/recorder';
import type { SolveAction } from '../solves/types';
import { restartGame, type Game } from './game';
import { beginGame, loadGame, saveGame, startNewGame } from './store';

export type GameStatus = 'loading' | 'none' | 'ready' | 'failed';

/** Loads the saved game, keeps its clock, and saves it after every change. */
export function useGame(logic: AnyPuzzleLogic) {
  const [game, setGame] = useState<Game | null>(null);
  const [status, setStatus] = useState<GameStatus>('loading');
  /** The latest game, for handlers that run between renders. */
  const latest = useRef<Game | null>(null);
  /** When the clock was last read, or null while it is stopped. */
  const clock = useRef<number | null>(null);
  const [recorder, setRecorder] = useState<Recorder | null>(null);
  const [isPaused, setIsPaused] = useState(false);
  const paused = useRef(false);
  /** The same as `recorder`, for handlers that run between renders. */
  const recording = useRef<Recorder | null>(null);
  const hasLeft = useRef(false);

  /** Shows a game that was just loaded or made, with its recording if it has one. */
  async function open(next: Game): Promise<void> {
    const opened = await openRecorder(next);
    if (hasLeft.current) return;
    recording.current = opened;
    setRecorder(opened);
    opened?.add(openAction());
    if (document.hidden) opened?.add({ type: 'hidden' });
    show(next);
  }

  const record = (action: SolveAction) => recording.current?.add(action);

  function show(next: Game): void {
    paused.current = false;
    setIsPaused(false);
    latest.current = next;
    setGame(next);
    setStatus('ready');
    clock.current = document.hidden ? null : performance.now();
  }

  /** Adds the time since the last reading. */
  function withTime(current: Game): Game {
    if (clock.current === null || current.completed) return current;
    const now = performance.now();
    const elapsedMs = current.elapsedMs + now - clock.current;
    clock.current = now;
    return { ...current, elapsedMs };
  }

  function save(next: Game): void {
    saveGame(next).catch((error: unknown) => console.warn('Could not save the game', error));
  }

  /** Changes the game, and records why if that made a difference. */
  function update(change: (game: Game) => Game, action: SolveAction): void {
    if (!latest.current) return;
    const timed = withTime(latest.current);
    const next = change(timed);
    latest.current = next;
    if (next === timed) return;
    record(action);
    if (next.completed && !timed.completed) record({ type: 'solved' });
    setGame(next);
    save(next);
  }

  /** Stops or starts the clock, for when the player is away from the screen. */
  function setPaused(next: boolean): void {
    if (!latest.current) return;
    latest.current = withTime(latest.current);
    clock.current = next ? null : performance.now();
    paused.current = next;
    setIsPaused(next);
    record({ type: next ? 'pause' : 'resume' });
    save(latest.current);
  }

  /** Starts the same puzzle from an empty board. */
  async function playAgain(): Promise<void> {
    if (!latest.current) return;
    // The steps, and with them the score, could be seen after solving it.
    const start = { source: 'again', scoreShown: true } as const;
    try {
      await open(await beginGame(restartGame(logic, latest.current), start));
    } catch (error) {
      console.warn('Could not start again', error);
    }
  }

  /** Replaces the game with a new puzzle of the same or another variant. */
  async function restart(variantId: string): Promise<void> {
    setStatus('loading');
    try {
      await open(await startNewGame(logic, variantId));
    } catch (error) {
      console.warn('Could not make a puzzle', error);
      setStatus('failed');
    }
  }

  useEffect(() => {
    hasLeft.current = false;
    loadGame(logic.id)
      .then(async (stored) => {
        if (hasLeft.current) return;
        if (stored) await open(stored);
        else setStatus('none');
      })
      .catch((error: unknown) => {
        console.warn('Could not load the game', error);
        if (!hasLeft.current) setStatus('failed');
      });

    /** Stops the clock and stores the time, since the app may never come back. */
    function pause(): void {
      if (!latest.current) return;
      latest.current = withTime(latest.current);
      clock.current = null;
      save(latest.current);
    }
    function onVisibility(): void {
      record({ type: document.hidden ? 'hidden' : 'visible' });
      if (document.hidden) pause();
      else if (!paused.current) clock.current = performance.now();
    }
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      hasLeft.current = true;
      record({ type: 'leave' });
      document.removeEventListener('visibilitychange', onVisibility);
      pause();
    };
  }, [logic]);

  return { game, status, update, restart, playAgain, isPaused, setPaused, recorder };
}
