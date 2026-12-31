import { useEffect, useState } from 'preact/hooks';
import { currentState, restartGame } from '../game/game';
import { beginGame, continuePast, loadPast, type PastGame } from '../game/store';
import { nameVariant } from '../puzzles/describe';
import type { AnyPuzzleModule } from '../puzzles/module';
import { loadScores } from '../puzzles/prepared';
import { navigate, redirect } from '../router';
import type { Settings } from '../settings/settings';
import { openRecorder } from '../solves/recorder';
import { PuzzleCode } from '../ui/puzzle-code';
import { Screen } from '../ui/screen';
import { describeResult, formatDay } from './past-text';

interface Props {
  name: string;
  module: AnyPuzzleModule;
  settings: Settings;
  /** When the game was started, which tells it apart from others. */
  startedAt: string;
}

/** A game from the history, as it was left. */
export function Past({ name, module, settings, startedAt }: Props) {
  const { logic, Board } = module;
  const [game, setGame] = useState<PastGame | null>(null);
  const [score, setScore] = useState<number>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    void (async () => {
      const [loaded, findScore] = await Promise.all([
        loadPast(logic.id, startedAt),
        loadScores(logic.id),
      ]);
      if (!loaded) throw new Error('It is not in the history');
      setScore(findScore(loaded.variantId, loaded.seed));
      setGame(loaded);
    })().catch((error: unknown) => {
      console.warn('Could not show the game', error);
      setFailed(true);
    });
  }, [logic, startedAt]);

  if (!game) {
    return (
      <Screen title={name} back>
        <p class="muted centred" role="status">
          {failed ? 'This game can’t be shown.' : 'One moment…'}
        </p>
      </Screen>
    );
  }

  async function open(start: () => Promise<unknown>): Promise<void> {
    try {
      await start();
      redirect(`play/${logic.id}`);
    } catch (error) {
      console.warn('Could not open the game', error);
    }
  }
  const playAgain = () =>
    open(() => beginGame(restartGame(logic, game), { source: 'again', scoreShown: true }));

  async function showSteps(): Promise<void> {
    // Seeing them matters for the recording if the game isn't finished yet.
    (await openRecorder(game!))?.add({ type: 'steps' });
    navigate(`steps/${logic.id}/${startedAt}`);
  }

  return (
    <Screen
      title={name}
      back
      footer={
        <div class="controls">
          {module.steps && (
            <button class="button" onClick={() => void showSteps()}>
              See the steps
            </button>
          )}
          {game.completed ? (
            <button class="button button-primary" onClick={() => void playAgain()}>
              Play it again
            </button>
          ) : (
            <button
              class="button button-primary"
              onClick={() => void open(() => continuePast(game))}
            >
              Continue
            </button>
          )}
        </div>
      }
    >
      <p class="muted centred">
        {formatDay(game.startedAt)} · {nameVariant(module, game.variantId)}
        <br />
        {describeResult(game, false, score)}
      </p>
      <div class="board-area">
        <Board
          puzzle={game.puzzle}
          state={currentState(logic, game)}
          mistakes={[]}
          autoCross={settings.autoCross}
          locked
          onMove={() => {}}
        />
      </div>
      <PuzzleCode game={game} />
    </Screen>
  );
}
