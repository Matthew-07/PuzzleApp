import { useEffect, useState } from 'preact/hooks';
import { restartGame, type Game } from '../game/game';
import { loadGame, saveGame } from '../game/store';
import type { AnyPuzzleModule, StepPage } from '../puzzles/module';
import type { Score } from '../puzzles/types';
import { explain, score as findScore, stopScoring } from '../puzzles/worker-client';
import { goBack } from '../router';
import { startRecording } from '../solves/recorder';
import { Choice } from '../ui/choice';
import { Confirm } from '../ui/confirm';
import { BackIcon, ForwardIcon } from '../ui/icons';
import { Screen } from '../ui/screen';

type Route = 'shortest' | 'easiest';

interface Solution {
  game: Game;
  pages: Record<Route, StepPage[]>;
  score: Score;
}

/** To return to the same page after trying something on the board. */
let lastShown: { seed: string; route: Route; index: number } | null = null;

const routes = [
  { value: 'shortest', label: 'Shortest' },
  { value: 'easiest', label: 'Easiest' },
] as const;

const nameOptions = (count: number) =>
  count === 0 ? 'no others as easy' : `${count} ${count === 1 ? 'other' : 'others'} about as easy`;

/** Goes through the logical solution of the saved game, one page at a time. */
export function Steps({ name, module }: { name: string; module: AnyPuzzleModule }) {
  const { logic, StepView } = module;
  const [solution, setSolution] = useState<Solution | null>(null);
  const [failed, setFailed] = useState(false);
  /** The puzzle's own score, which can take seconds. */
  const [average, setAverage] = useState<number | null>(null);
  const [route, setRoute] = useState<Route>('shortest');
  const [index, setIndex] = useState(0);
  const [isAsking, setIsAsking] = useState(false);

  useEffect(() => {
    let hasLeft = false;
    void (async () => {
      const game = await loadGame(logic.id);
      if (!game) throw new Error('There is no saved game');
      const { shortest, easiest, score } = await explain(logic.id, game.puzzle);
      const pages = {
        shortest: module.createPages(game.puzzle, shortest),
        easiest: module.createPages(game.puzzle, easiest),
      };
      if (lastShown?.seed === game.seed && lastShown.index < pages[lastShown.route].length) {
        setRoute(lastShown.route);
        setIndex(lastShown.index);
      }
      setSolution({ game, pages, score });
      if (hasLeft) return;
      findScore(logic.id, game.puzzle).then(setAverage, (error: unknown) => {
        if (!hasLeft) console.warn('Could not score the puzzle', error);
      });
    })().catch((error: unknown) => {
      console.warn('Could not show the steps', error);
      setFailed(true);
    });
    return () => {
      hasLeft = true;
      stopScoring();
    };
  }, [logic]);

  if (!solution) {
    return (
      <Screen title={`${name} steps`} back>
        <p class="muted centred" role="status">
          {failed ? 'The steps can’t be shown.' : 'One moment…'}
        </p>
      </Screen>
    );
  }

  const { game, score } = solution;
  const pages = solution.pages[route];
  const page = pages[index];
  const counts = new Map<string, number>();
  for (const { title, rating } of pages) {
    if (rating) counts.set(title, (counts.get(title) ?? 0) + 1);
  }

  const show = (newRoute: Route, newIndex: number) => {
    lastShown = { seed: game.seed, route: newRoute, index: newIndex };
    setRoute(newRoute);
    setIndex(newIndex);
  };

  /** Puts the position before this step on the board, to look for other ways to go on. */
  async function playFromHere(): Promise<void> {
    try {
      const next = restartGame(logic, game, module.movesBefore(page!));
      await saveGame(await startRecording(next, { source: 'step', scoreShown: true }));
      goBack();
    } catch (error) {
      console.warn('Could not save the game', error);
    }
  }

  return (
    <Screen
      title={`${name} steps`}
      back
      footer={
        <div class="controls">
          <button
            class="control"
            aria-label="Previous step"
            disabled={index === 0}
            onClick={() => show(route, index - 1)}
          >
            <BackIcon />
          </button>
          <button
            class="control"
            aria-label="Next step"
            disabled={index >= pages.length - 1}
            onClick={() => show(route, index + 1)}
          >
            <ForwardIcon />
          </button>
        </div>
      }
    >
      <p class="muted centred footnote">
        Difficulty {average?.toFixed(1) ?? '…'}
        <br />
        {[...counts].map(([title, count]) => `${title} ${count}`).join(' · ')}
      </p>
      {page && (
        <>
          <p class="step-heading">
            <strong>
              {index + 1} of {pages.length}: {page.title}
            </strong>
            {page.rating && (
              <span class="muted">
                {page.rating.total.toFixed(2)} points, {nameOptions(page.rating.options)}
              </span>
            )}
          </p>
          <StepView puzzle={game.puzzle} page={page} />
          {page.rating && <p class="muted footnote">{page.ratingText}</p>}
          {index === pages.length - 1 && <p>That completes the puzzle.</p>}
          <button
            class="button"
            onClick={() => {
              if (!game.completed && game.position > 0) setIsAsking(true);
              else void playFromHere();
            }}
          >
            Play from before this step
          </button>
        </>
      )}
      <Choice
        legend="Route"
        name="route"
        options={routes}
        value={route}
        onChange={(chosen) => show(chosen, 0)}
      />
      <ScoreTable
        pages={solution.pages.easiest}
        score={score}
        onSelect={(chosen) => show('easiest', chosen)}
      />
      <p class="muted build">
        {game.variantId} · seed {game.seed} · v{game.generatorVersion}
      </p>
      {isAsking && (
        <Confirm
          question="Play from here?"
          detail="This replaces the marks on your board."
          action="Play"
          onConfirm={() => void playFromHere()}
          onClose={() => setIsAsking(false)}
        />
      )}
    </Screen>
  );
}

interface ScoreTableProps {
  /** Of the easiest route. */
  pages: StepPage[];
  score: Score;
  onSelect: (page: number) => void;
}

/** Shows how the steps of the easiest route add up, for tuning the score. */
function ScoreTable({ pages, score, onSelect }: ScoreTableProps) {
  const rated = pages.flatMap((page, index) => (page.rating ? [{ ...page, index }] : []));
  return (
    <details class="score">
      <summary>How the easiest route adds up</summary>
      <p class="muted footnote">
        Its steps, from the easiest to the hardest. Each raises the total to at least its own
        points, and then a little further. The puzzle’s difficulty is the average total over many
        routes that people could take, on a scale from 0 to about 10.
      </p>
      <table>
        <thead>
          <tr>
            <th>Step</th>
            <th>Points</th>
            <th>Total</th>
          </tr>
        </thead>
        <tbody>
          {score.build.map(({ step, after }) => {
            const { index, title, rating } = rated[step]!;
            return (
              <tr key={step}>
                <td>
                  <button onClick={() => onSelect(index)}>
                    {index + 1}: {title}
                  </button>
                </td>
                <td>{rating!.total.toFixed(2)}</td>
                <td>{after.toFixed(2)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </details>
  );
}
