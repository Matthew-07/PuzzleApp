import { useEffect, useRef, useState } from 'preact/hooks';
import type { AnyPuzzleLogic } from '../puzzles/types';
import type { Game } from './game';
import { loadGame, saveGame, startGame } from './store';

export type GameStatus = 'loading' | 'none' | 'ready' | 'failed';

/** Loads the saved game, keeps its clock, and saves it after every change. */
export function useGame(logic: AnyPuzzleLogic) {
  const [game, setGame] = useState<Game | null>(null);
  const [status, setStatus] = useState<GameStatus>('loading');
  /** The latest game, for handlers that run between renders. */
  const latest = useRef<Game | null>(null);
  /** When the clock was last read, or null while it is stopped. */
  const clock = useRef<number | null>(null);

  function show(next: Game): void {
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

  function update(change: (game: Game) => Game): void {
    if (!latest.current) return;
    const timed = withTime(latest.current);
    const next = change(timed);
    latest.current = next;
    if (next === timed) return;
    setGame(next);
    save(next);
  }

  /** Replaces the game with a new puzzle of the same or another variant. */
  async function restart(variantId: string): Promise<void> {
    setStatus('loading');
    try {
      show(await startGame(logic, variantId));
    } catch (error) {
      console.warn('Could not make a puzzle', error);
      setStatus('failed');
    }
  }

  useEffect(() => {
    let left = false;
    loadGame(logic.id)
      .then((stored) => {
        if (left) return;
        if (stored) show(stored);
        else setStatus('none');
      })
      .catch((error: unknown) => {
        console.warn('Could not load the game', error);
        if (!left) setStatus('failed');
      });

    /** Stops the clock and stores the time, since the app may never come back. */
    function pause(): void {
      if (!latest.current) return;
      latest.current = withTime(latest.current);
      clock.current = null;
      save(latest.current);
    }
    function onVisibility(): void {
      if (document.hidden) pause();
      else clock.current = performance.now();
    }
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      left = true;
      document.removeEventListener('visibilitychange', onVisibility);
      pause();
    };
  }, [logic]);

  return { game, status, update, restart };
}
