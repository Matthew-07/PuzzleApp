import { useEffect, useState } from 'preact/hooks';
import { loadGame } from '../game/store';
import type { Game } from '../game/game';
import type { AnyPuzzleModule, StepPage } from '../puzzles/module';
import type { Score } from '../puzzles/types';
import { explain } from '../puzzles/worker-client';
import { Choice } from '../ui/choice';
import { BackIcon, ForwardIcon } from '../ui/icons';
import { Screen } from '../ui/screen';

type Route = 'shortest' | 'easiest';

interface Solution {
  game: Game;
  pages: Record<Route, StepPage[]>;
  score: Score;
}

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
  const [route, setRoute] = useState<Route>('shortest');
  const [index, setIndex] = useState(0);

  useEffect(() => {
    void (async () => {
      const game = await loadGame(logic.id);
      if (!game) throw new Error('There is no saved game');
      const { shortest, easiest, score } = await explain(logic.id, game.puzzle);
      const pages = {
        shortest: module.createPages(game.puzzle, shortest),
        easiest: module.createPages(game.puzzle, easiest),
      };
      setSolution({ game, pages, score });
    })().catch((error: unknown) => {
      console.warn('Could not show the steps', error);
      setFailed(true);
    });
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
    setRoute(newRoute);
    setIndex(newIndex);
  };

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
            onClick={() => setIndex(index - 1)}
          >
            <BackIcon />
          </button>
          <button
            class="control"
            aria-label="Next step"
            disabled={index >= pages.length - 1}
            onClick={() => setIndex(index + 1)}
          >
            <ForwardIcon />
          </button>
        </div>
      }
    >
      <p class="muted centred footnote">
        Difficulty {score.total.toFixed(2)}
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
                Difficulty {page.rating.total.toFixed(2)}, {nameOptions(page.rating.options)}
              </span>
            )}
          </p>
          <StepView puzzle={game.puzzle} page={page} />
          {page.rating && <p class="muted footnote">{page.ratingText}</p>}
          {index === pages.length - 1 && <p>That completes the puzzle.</p>}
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
    </Screen>
  );
}

interface ScoreTableProps {
  /** Of the easiest route, which the score is based on. */
  pages: StepPage[];
  score: Score;
  onSelect: (page: number) => void;
}

/** Shows how the steps add up to the score, for tuning it. */
function ScoreTable({ pages, score, onSelect }: ScoreTableProps) {
  const rated = pages.flatMap((page, index) => (page.rating ? [{ ...page, index }] : []));
  return (
    <details class="score">
      <summary>How the difficulty adds up</summary>
      <p class="muted footnote">
        The steps of the easiest route, from the easiest to the hardest. Each raises the score to
        at least its own difficulty, and then a little further.
      </p>
      <table>
        <thead>
          <tr>
            <th>Step</th>
            <th>Its difficulty</th>
            <th>Score</th>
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
