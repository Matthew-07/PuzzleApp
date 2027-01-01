import { useEffect, useLayoutEffect, useMemo, useState } from 'preact/hooks';
import { BoardSurface } from '../board/board-surface';
import {
  canRedo,
  canUndo,
  currentState,
  formatTime,
  play,
  redo,
  undo,
} from '../game/game';
import { useGame } from '../game/use-game';
import type { AnyPuzzleModule } from '../puzzles/module';
import type { Entry } from '../puzzles/numbers';
import type { Mistake } from '../puzzles/types';
import { navigate, redirect } from '../router';
import type { Settings } from '../settings/settings';
import { findAnswer } from '../solves/review';
import { Choice } from '../ui/choice';
import { Confirm } from '../ui/confirm';
import { CheckIcon, EraserIcon, RedoIcon, UndoIcon } from '../ui/icons';
import { PuzzleCode } from '../ui/puzzle-code';
import { Screen } from '../ui/screen';

const feelings = ['1', '2', '3', '4', '5'].map((value) => ({ value, label: value }));

interface Props {
  name: string;
  module: AnyPuzzleModule;
  settings: Settings;
}

export function Play({ name, module, settings }: Props) {
  const { logic, Board, Pad, Panel, tool } = module;
  const { game, status, update, restart, playAgain, isPaused, setPaused, recorder } =
    useGame(logic);
  const [felt, setFelt] = useState<number | null>(null);
  /** The result of the last check, until something changes. */
  const [mistakes, setMistakes] = useState<Mistake[] | null>(null);
  const [isClearing, setIsClearing] = useState(false);
  const [isToolOn, setIsToolOn] = useState(false);
  /** With the tool on: the move that removes what is selected on the board. */
  const [removal, setRemoval] = useState<unknown>(null);
  /** What the panel is open for. */
  const [selection, setSelection] = useState<number | null>(null);
  /** With a pad: the cell or digit that the next touch is about. */
  const [entry, setEntry] = useState<Entry | null>(null);
  const state = useMemo(
    () => game && currentState(logic, game),
    [logic, game?.puzzle, game?.setup, game?.moves, game?.position],
  );
  const conflicts = useMemo(
    () => (game && state ? (logic.findConflicts?.(game.puzzle, state) ?? []) : []),
    [logic, game?.puzzle, state],
  );

  useEffect(() => {
    if (status === 'none') redirect(`new/${logic.id}`);
  }, [status]);
  useEffect(() => setMistakes(null), [state]);
  useEffect(() => setIsToolOn(false), [game?.puzzle, game?.completed]);
  // Before anything else can be touched, or a quick tap on the board would be undone by it.
  useLayoutEffect(() => {
    setSelection(null);
    setEntry(null);
  }, [game?.puzzle, game?.completed, isToolOn, isPaused]);
  useEffect(() => {
    if (selection === null) return;
    /** Touching anything that does nothing itself closes the panel, even inside of it. */
    const close = ({ target }: Event) => {
      const isInUse = (target as Element).closest('.board-surface, button');
      if (!isInUse) setSelection(null);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [selection === null]);
  useEffect(() => {
    setFelt(recorder ? (findAnswer(recorder.solve.events, 'felt') ?? null) : null);
  }, [recorder]);
  useEffect(() => {
    recorder?.add({ type: 'settings', autoCross: settings.autoCross });
  }, [recorder, settings.autoCross]);

  if (!game || status !== 'ready') {
    return (
      <Screen title={name} back settings>
        <p class="muted centred" role="status">
          {status === 'failed' ? 'Something went wrong. Go back and try again.' : 'One moment…'}
        </p>
      </Screen>
    );
  }

  const move = (next: unknown, joinsLast = false) =>
    update((current) => play(logic, current, next, joinsLast), {
      type: 'move',
      move: next,
      ...(joinsLast && { joinsLast }),
    });
  const showSteps = () => {
    recorder?.add({ type: 'steps' });
    navigate(`steps/${logic.id}`);
  };
  const removeLabel = isToolOn ? tool?.removeLabel : undefined;
  const clearMove = module.clearMove(game.puzzle);
  const isEmpty = logic.applyMove(game.puzzle, state, clearMove) === state;
  const eraseMove = module.findEraseMove?.(game.puzzle, state, entry) ?? null;

  const footer = game.completed ? (
    <div class="finish">
      <p class="finish-title" role="status">
        {/* Knowing the time would sway the answer below. */}
        {recorder && felt === null ? 'Solved' : `Solved in ${formatTime(game.elapsedMs)}`}
      </p>
      {recorder && (
        <Choice
          legend="How hard did it feel?"
          name="felt"
          options={feelings}
          value={felt === null ? null : String(felt)}
          onChange={(value) => {
            const answer = Number(value);
            setFelt(answer);
            // In the game as well, for the history.
            update((current) => ({ ...current, felt: answer }), {
              type: 'answer',
              question: 'felt',
              answer,
            });
          }}
        />
      )}
      <div class="text-buttons">
        {recorder && felt !== null && (
          <button class="text-button" onClick={() => navigate(`review/${logic.id}`)}>
            Add details
          </button>
        )}
        <button class="text-button" onClick={() => void playAgain()}>
          Play it again
        </button>
      </div>
      <div class="controls">
        {module.steps && (
          <button class="button" onClick={showSteps}>
            See the steps
          </button>
        )}
        <button class="button button-primary" onClick={() => void restart(game.variantId)}>
          Next puzzle
        </button>
      </div>
    </div>
  ) : isPaused ? (
    <button class="button button-primary button-wide" onClick={() => setPaused(false)}>
      Continue
    </button>
  ) : (
    <>
      {Pad && (
        <Pad
          puzzle={game.puzzle}
          state={state}
          autoCross={settings.autoCross}
          entry={entry}
          onEntry={setEntry}
          onMove={move}
        />
      )}
      <div class="controls">
        <button
          class="control"
          aria-label={removeLabel ?? (eraseMove ? 'Erase' : 'Clear')}
          disabled={removeLabel ? removal === null : isEmpty}
          onClick={() => {
            if (removeLabel) move(removal);
            else if (eraseMove) move(eraseMove);
            else setIsClearing(true);
          }}
        >
          <EraserIcon />
        </button>
        <button class="control" aria-label="Undo" disabled={!canUndo(game)} onClick={() => update(undo, { type: 'undo' })}>
          <UndoIcon />
        </button>
        <button class="control" aria-label="Redo" disabled={!canRedo(game)} onClick={() => update(redo, { type: 'redo' })}>
          <RedoIcon />
        </button>
        <button
          class="control"
          aria-label="Check"
          onClick={() => {
            const found = logic.findMistakes(game.puzzle, state);
            setMistakes(found);
            // It would cover the result.
            setSelection(null);
            recorder?.add({ type: 'check', mistakes: found.length });
          }}
        >
          <CheckIcon />
        </button>
        {tool && (
          <button
            class="control"
            aria-label={tool.label}
            aria-pressed={isToolOn}
            onClick={() => {
              recorder?.add({ type: 'tool', on: !isToolOn });
              setIsToolOn(!isToolOn);
            }}
          >
            <tool.Icon />
          </button>
        )}
      </div>
    </>
  );

  return (
    <Screen title={name} back settings footer={footer} isTight={Pad !== undefined}>
      {/* Leaves room to look at the whole board, above everything there is to press at the end. */}
      {!game.completed && <p class="muted centred">{module.describeRule(game.puzzle)}</p>}
      {/* Hidden while paused, as looking at it would be playing. */}
      <div class={`board-area ${isPaused ? 'board-hidden' : ''}`}>
        <BoardSurface
          onTouch={recorder ? (type, x, y) => recorder.add({ type, x, y }) : undefined}
        >
          <Board
            puzzle={game.puzzle}
            state={state}
            mistakes={mistakes ?? []}
            conflicts={conflicts}
            autoCross={settings.autoCross}
            locked={game.completed}
            isToolOn={isToolOn}
            onMove={move}
            onRemovable={(next) => setRemoval(next)}
            selection={selection}
            onSelect={setSelection}
            entry={entry}
            onEntry={setEntry}
          />
        </BoardSurface>
        <div class="board-below">
          {!game.completed && (
            <p class="muted centred board-status" role="status">
              {mistakes
                ? describeCheck(mistakes.length)
                : (tool && isToolOn && tool.hint) || module.describeState?.(game.puzzle, state)}
            </p>
          )}
          {Panel && selection !== null && (
            <div class="board-panel">
              <Panel puzzle={game.puzzle} state={state} selection={selection} onMove={move} />
            </div>
          )}
        </div>
      </div>
      {/* Right below the panel, where a touch is most likely meant to close it. */}
      <div class={`play-extras ${selection === null ? '' : 'play-extras-hidden'}`}>
        {!game.completed && !isPaused && (
          <div class="text-buttons">
            {module.steps && (
              <button class="text-button" onClick={showSteps}>
                Show solving steps
              </button>
            )}
            {recorder && (
              <button class="text-button" onClick={() => setPaused(true)}>
                Pause
              </button>
            )}
          </div>
        )}
        <PuzzleCode game={game} />
      </div>
      {isClearing && (
        <Confirm
          question="Clear the board?"
          detail="This removes every mark. You can still undo it."
          action="Clear"
          onConfirm={() => move(clearMove)}
          onClose={() => setIsClearing(false)}
        />
      )}
    </Screen>
  );
}

function describeCheck(count: number): string {
  if (count === 0) return 'No mistakes so far';
  return count === 1 ? '1 mistake marked' : `${count} mistakes marked`;
}
