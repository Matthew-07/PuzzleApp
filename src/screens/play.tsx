import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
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
import type { AnyPuzzleModule, AnyStepsModule, StepPage } from '../puzzles/module';
import type { Entry } from '../puzzles/numbers';
import type { Mistake } from '../puzzles/types';
import { findHint } from '../puzzles/worker-client';
import { navigate, redirect } from '../router';
import type { Settings } from '../settings/settings';
import { findAnswer } from '../solves/review';
import { Choice } from '../ui/choice';
import { Confirm } from '../ui/confirm';
import {
  BackIcon,
  CheckIcon,
  EraserIcon,
  HintIcon,
  MoreIcon,
  PauseIcon,
  RedoIcon,
  StepsIcon,
  UndoIcon,
} from '../ui/icons';
import { Menu, type MenuItem } from '../ui/menu';
import { PuzzleCode } from '../ui/puzzle-code';
import { Screen } from '../ui/screen';

const feelings = ['1', '2', '3', '4', '5'].map((value) => ({ value, label: value }));

/** A step that the player asked about. First it only says where to look. */
interface Hint {
  technique: string;
  page: StepPage;
  question: string;
  cells: number[];
  isExplained: boolean;
  /** Which picture of the explanation. */
  picture: number;
}

interface Props {
  name: string;
  module: AnyPuzzleModule;
  settings: Settings;
}

export function Play({ name, module, settings }: Props) {
  const { logic, Board, Pad, Panel, tool, steps } = module;
  const { game, status, update, restart, playAgain, isPaused, setPaused, recorder } =
    useGame(logic);
  const [felt, setFelt] = useState<number | null>(null);
  /** The result of the last check, until something changes. */
  const [mistakes, setMistakes] = useState<Mistake[] | null>(null);
  const [hint, setHint] = useState<Hint | null>(null);
  /** Why there is no hint, until something changes. */
  const [noHint, setNoHint] = useState<string | null>(null);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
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
  const latestState = useRef(state);
  latestState.current = state;
  // Before the next touch, which could be meant for the board as it was.
  useLayoutEffect(() => {
    setMistakes(null);
    setNoHint(null);
    setHint(null);
  }, [state]);
  useLayoutEffect(() => {
    if (selection !== null) setHint(null);
  }, [selection]);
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
  const check = () => {
    const found = logic.findMistakes(game.puzzle, state);
    setMistakes(found);
    // They would cover the result.
    setSelection(null);
    setHint(null);
    recorder?.add({ type: 'check', mistakes: found.length });
    return found.length;
  };
  /** Says where to look. A hint relies on the marks, so mistakes come first. */
  async function askForHint({ hint: hints }: AnyStepsModule): Promise<void> {
    const count = check();
    if (count > 0) {
      const which = count === 1 ? 'the marked mistake' : `the ${count} marked mistakes`;
      setNoHint(`First fix ${which}`);
      return;
    }
    const step = await findHint(logic.id, game!.puzzle, state).catch((error: unknown) => {
      console.warn('Could not find a hint', error);
      return null;
    });
    if (latestState.current !== state) return;
    setMistakes(null);
    if (!step) {
      setNoHint('There is no hint for this position');
      return;
    }
    const page = hints.createPage(game!.puzzle, state, step);
    setHint({ technique: step.technique, page, ...hints.ask(game!.puzzle, page), isExplained: false, picture: 0 });
    recorder?.add({ type: 'hint', shown: 'place', technique: step.technique });
  }
  const showSteps = () => {
    recorder?.add({ type: 'steps' });
    navigate(`steps/${logic.id}`);
  };
  const removeLabel = isToolOn ? tool?.removeLabel : undefined;
  const clearMove = module.clearMove(game.puzzle);
  const isEmpty = logic.applyMove(game.puzzle, state, clearMove) === state;
  const eraseMove = module.findEraseMove?.(game.puzzle, state, entry) ?? null;

  /** From the top. What is used most comes last, closest to the thumb. */
  const menu: MenuItem[] = [
    {
      label: 'Clear board',
      Icon: EraserIcon,
      isDisabled: isEmpty,
      onChoose: () => setIsClearing(true),
    },
    ...(recorder ? [{ label: 'Pause', Icon: PauseIcon, onChoose: () => setPaused(true) }] : []),
    ...(steps ? [{ label: 'Solving steps', Icon: StepsIcon, onChoose: showSteps }] : []),
    {
      label: 'Check',
      Icon: CheckIcon,
      onChoose: () => {
        setNoHint(null);
        check();
      },
    },
    ...(steps
      ? [{ label: 'Hint', Icon: HintIcon, onChoose: () => void askForHint(steps) }]
      : []),
  ];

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
  ) : hint && steps ? (
    <div class="controls">
      <button class="button" onClick={() => setHint(null)}>
        Close
      </button>
      {hint.picture > 0 && (
        <button
          class="button button-icon"
          aria-label="Previous"
          onClick={() => setHint({ ...hint, picture: hint.picture - 1 })}
        >
          <BackIcon />
        </button>
      )}
      {hint.isExplained && hint.picture < (hint.page.pictures ?? 1) - 1 ? (
        <button
          class="button button-primary"
          onClick={() => setHint({ ...hint, picture: hint.picture + 1 })}
        >
          Next
        </button>
      ) : hint.isExplained ? (
        <button
          class="button button-primary"
          onClick={() => {
            const moves = steps.hint.movesFor(hint.page);
            const action = { type: 'move', move: moves, isHint: true } as const;
            update((current) => play(logic, current, moves), action);
          }}
        >
          Fill it in
        </button>
      ) : (
        <button
          class="button button-primary"
          onClick={() => {
            setHint({ ...hint, isExplained: true });
            recorder?.add({ type: 'hint', shown: 'step', technique: hint.technique });
          }}
        >
          Explain
        </button>
      )}
    </div>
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
        {(module.findEraseMove || removeLabel) && (
          <button
            class="control"
            aria-label={removeLabel ?? 'Erase'}
            disabled={(removeLabel ? removal : eraseMove) === null}
            onClick={() => move(removeLabel ? removal : eraseMove)}
          >
            <EraserIcon />
          </button>
        )}
        <button class="control" aria-label="Undo" disabled={!canUndo(game)} onClick={() => update(undo, { type: 'undo' })}>
          <UndoIcon />
        </button>
        <button class="control" aria-label="Redo" disabled={!canRedo(game)} onClick={() => update(redo, { type: 'redo' })}>
          <RedoIcon />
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
        <button
          class="control"
          aria-label="More"
          aria-haspopup="dialog"
          onClick={() => {
            // It would lie behind the menu.
            setSelection(null);
            setIsMenuOpen(true);
          }}
        >
          <MoreIcon />
        </button>
      </div>
    </>
  );

  return (
    <Screen title={name} back settings footer={footer} isTight={Pad !== undefined}>
      {/* Leaves room to look at the whole board, above everything there is to press at the end. */}
      {!game.completed && <p class="muted centred">{module.describeRule(game.puzzle)}</p>}
      {/* Hidden while paused, as looking at it would be playing. */}
      <div class={`board-area ${isPaused ? 'board-hidden' : ''}`}>
        {hint?.isExplained && steps && <steps.StepView puzzle={game.puzzle} page={hint.page} picture={hint.picture} />}
        {/* Stays there behind the explanation, so that it is the same afterwards. */}
        <BoardSurface
          isHidden={hint?.isExplained}
          onTouch={recorder ? (type, x, y) => recorder.add({ type, x, y }) : undefined}
        >
          <Board
            puzzle={game.puzzle}
            state={state}
            mistakes={mistakes ?? []}
            conflicts={conflicts}
            lookAt={hint?.cells}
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
              {noHint ??
                (mistakes
                  ? describeCheck(mistakes.length)
                  : (tool && isToolOn && tool.hint) || module.describeState?.(game.puzzle, state))}
            </p>
          )}
          {hint && steps && (
            <div class="board-panel hint" role="status">
              <strong>{hint.page.title}</strong>
              <p>{hint.isExplained ? steps.describePage(game.puzzle, hint.page, hint.picture) : hint.question}</p>
            </div>
          )}
          {Panel && selection !== null && (
            <div class="board-panel">
              <Panel puzzle={game.puzzle} state={state} selection={selection} onMove={move} />
            </div>
          )}
        </div>
      </div>
      {/* Makes room for the panel, and for a hint. */}
      <div class={`play-extras ${selection === null && !hint ? '' : 'play-extras-hidden'}`}>
        <PuzzleCode game={game} />
      </div>
      {isMenuOpen && <Menu label="More" items={menu} onClose={() => setIsMenuOpen(false)} />}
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
