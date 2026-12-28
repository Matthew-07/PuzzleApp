import { useEffect, useMemo, useState } from 'preact/hooks';
import { BoardSurface } from '../board/board-surface';
import { canRedo, canUndo, currentState, formatTime, play, redo, undo } from '../game/game';
import { useGame } from '../game/use-game';
import type { AnyPuzzleModule } from '../puzzles/module';
import { navigate, redirect } from '../router';
import type { Settings } from '../settings/settings';
import { CheckIcon, EraserIcon, RedoIcon, UndoIcon } from '../ui/icons';
import { Screen } from '../ui/screen';

interface Props {
  name: string;
  module: AnyPuzzleModule;
  settings: Settings;
}

export function Play({ name, module, settings }: Props) {
  const { logic, Board } = module;
  const { game, status, update, restart } = useGame(logic);
  /** The result of the last check, until something changes. */
  const [mistakes, setMistakes] = useState<number[] | null>(null);
  const state = useMemo(
    () => game && currentState(logic, game),
    [logic, game?.puzzle, game?.moves, game?.position],
  );

  useEffect(() => {
    if (status === 'none') redirect(`new/${logic.id}`);
  }, [status]);
  useEffect(() => setMistakes(null), [state]);

  if (!game || status !== 'ready') {
    return (
      <Screen title={name} back settings>
        <p class="muted centred" role="status">
          {status === 'failed' ? 'Something went wrong. Go back and try again.' : 'One moment…'}
        </p>
      </Screen>
    );
  }

  const move = (next: unknown) => update((current) => play(logic, current, next));

  const footer = game.completed ? (
    <div class="finish">
      <p class="finish-title" role="status">
        Solved in {formatTime(game.elapsedMs)}
      </p>
      <div class="controls">
        <button class="button" onClick={() => navigate(`steps/${logic.id}`)}>
          See the steps
        </button>
        <button class="button button-primary" onClick={() => void restart(game.variantId)}>
          Next puzzle
        </button>
      </div>
    </div>
  ) : (
    <div class="controls">
      <button class="control" aria-label="Clear" onClick={() => move(module.clearMove(game.puzzle))}>
        <EraserIcon />
      </button>
      <button class="control" aria-label="Undo" disabled={!canUndo(game)} onClick={() => update(undo)}>
        <UndoIcon />
      </button>
      <button class="control" aria-label="Redo" disabled={!canRedo(game)} onClick={() => update(redo)}>
        <RedoIcon />
      </button>
      <button
        class="control"
        aria-label="Check"
        onClick={() => setMistakes(logic.findMistakes(game.puzzle, state))}
      >
        <CheckIcon />
      </button>
    </div>
  );

  return (
    <Screen title={name} back settings footer={footer}>
      <p class="muted centred">{module.describeRule(game.puzzle)}</p>
      <div class="board-area">
        <BoardSurface>
          <Board
            puzzle={game.puzzle}
            state={state}
            mistakes={mistakes ?? []}
            autoCross={settings.autoCross}
            locked={game.completed}
            onMove={move}
          />
        </BoardSurface>
        <p class="muted centred board-status" role="status">
          {mistakes && describeCheck(mistakes.length)}
        </p>
      </div>
      {!game.completed && (
        <button class="text-button" onClick={() => navigate(`steps/${logic.id}`)}>
          Show solving steps
        </button>
      )}
    </Screen>
  );
}

function describeCheck(count: number): string {
  if (count === 0) return 'No mistakes so far';
  return count === 1 ? '1 mistake marked' : `${count} mistakes marked`;
}
