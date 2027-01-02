import { useEffect, useState } from 'preact/hooks';
import { restartGame, type Game } from '../game/game';
import { beginGame, loadGame, loadPast } from '../game/store';
import type { AnyStepsModule, StepPage } from '../puzzles/module';
import { loadScores } from '../puzzles/prepared';
import type { Score } from '../puzzles/types';
import { explain, score as findScore, stopScoring } from '../puzzles/worker-client';
import { goBack, redirect } from '../router';
import { Choice } from '../ui/choice';
import { Confirm } from '../ui/confirm';
import { BackIcon, ForwardIcon } from '../ui/icons';
import { PuzzleCode } from '../ui/puzzle-code';
import { Screen } from '../ui/screen';

type Route = 'shortest' | 'easiest';

interface Solution {
  game: Game;
  pages: Record<Route, StepPage[] | null>;
  score: Score | undefined;
}

/** To return to the same page after trying something on the board. */
let lastShown: { puzzle: string; route: Route; index: number } | null = null;

const routes = [
  { value: 'shortest', label: 'Shortest' },
  { value: 'easiest', label: 'Easiest' },
] as const;

const keyOf = ({ puzzleId, variantId, seed }: Game) => `${puzzleId}/${variantId}/${seed}`;

const nameOptions = (count: number) =>
  count === 0 ? 'no others as easy' : `${count} ${count === 1 ? 'other' : 'others'} about as easy`;

interface Props {
  name: string;
  steps: AnyStepsModule;
  /** Which game from the history, instead of the current one. */
  past?: string | undefined;
}

/** Goes through the logical solution of a game, one page at a time. */
export function Steps({ name, steps, past }: Props) {
  const { logic, StepView } = steps;
  const [solution, setSolution] = useState<Solution | null>(null);
  const [failed, setFailed] = useState(false);
  /** The puzzle's own score. It can take seconds if it wasn't worked out beforehand. */
  const [average, setAverage] = useState<number | null>(null);
  const [route, setRoute] = useState<Route>('shortest');
  const [index, setIndex] = useState(0);
  /** Which picture of the page. */
  const [picture, setPicture] = useState(0);
  const [isAsking, setIsAsking] = useState(false);

  useEffect(() => {
    let hasLeft = false;
    void (async () => {
      const game = await (past ? loadPast(logic.id, past) : loadGame(logic.id));
      if (!game) throw new Error('There is no saved game');
      const { shortest, easiest, score } = await explain(logic.id, game.puzzle);
      const pages = {
        shortest: shortest ? steps.createPages(game.puzzle, shortest) : null,
        easiest: steps.createPages(game.puzzle, easiest),
      };
      const before = lastShown?.puzzle === keyOf(game) ? lastShown : null;
      if (before && before.index < (pages[before.route]?.length ?? 0)) {
        setRoute(before.route);
        setIndex(before.index);
      } else if (!pages.shortest) {
        setRoute('easiest');
      }
      if (!logic.score) {
        setSolution({ game, pages, score });
        return;
      }
      const known = (await loadScores(logic.id))(game.variantId, game.seed);
      setSolution({ game, pages, score });
      if (known !== undefined) setAverage(known);
      if (hasLeft || known !== undefined) return;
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
  }, [logic, past]);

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
  const pages = solution.pages[route]!;
  const page = pages[index];
  const countPictures = (at: number) => pages[at]?.pictures ?? 1;
  const counts = new Map<string, number>();
  for (const { title, rating } of pages) {
    if (rating || !logic.score) counts.set(title, (counts.get(title) ?? 0) + 1);
  }

  const show = (newRoute: Route, newIndex: number, newPicture = 0) => {
    lastShown = { puzzle: keyOf(game), route: newRoute, index: newIndex };
    setRoute(newRoute);
    setIndex(newIndex);
    setPicture(newPicture);
  };
  const goNext = () =>
    picture < countPictures(index) - 1
      ? show(route, index, picture + 1)
      : show(route, index + 1);
  const goPrevious = () =>
    picture > 0
      ? show(route, index, picture - 1)
      : show(route, index - 1, countPictures(index - 1) - 1);

  /** Puts the position before this step on the board, to look for other ways to go on. */
  async function playFromHere(): Promise<void> {
    try {
      const next = restartGame(logic, game, steps.movesBefore(page!));
      await beginGame(next, { source: 'step', scoreShown: true });
      if (past) redirect(`play/${logic.id}`);
      else goBack();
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
            disabled={index === 0 && picture === 0}
            onClick={goPrevious}
          >
            <BackIcon />
          </button>
          <button
            class="control"
            aria-label="Next step"
            disabled={index >= pages.length - 1 && picture >= countPictures(index) - 1}
            onClick={goNext}
          >
            <ForwardIcon />
          </button>
        </div>
      }
    >
      <p class="muted centred footnote">
        {logic.score && (
          <>
            Difficulty {average?.toFixed(1) ?? '…'}
            <br />
          </>
        )}
        {[...counts].map(([title, count]) => `${title}\u00a0${count}`).join(' · ')}
      </p>
      {page && (
        <>
          <p class="step-heading">
            <strong>
              {index + 1} of {pages.length}: {page.title}
              {countPictures(index) > 1 && `, ${picture + 1} of ${countPictures(index)}`}
            </strong>
            <span class="muted">
              {page.rating
                ? `${page.rating.total.toFixed(2)} points, ${nameOptions(page.rating.options)}`
                : page.place}
            </span>
          </p>
          <StepView puzzle={game.puzzle} page={page} picture={picture} />
          <p class="step-text">{steps.describePage(game.puzzle, page, picture)}</p>
          {page.rating && <p class="muted footnote">{page.ratingText}</p>}
          {index === pages.length - 1 && picture === countPictures(index) - 1 && <p>That completes the puzzle.</p>}
          <button
            class="button"
            onClick={() => {
              if (!past && !game.completed && game.position > 0) setIsAsking(true);
              else void playFromHere();
            }}
          >
            Play from before this step
          </button>
        </>
      )}
      {solution.pages.shortest && (
        <Choice
          legend="Route"
          name="route"
          options={routes}
          value={route}
          onChange={(chosen) => show(chosen, 0)}
        />
      )}
      {score && (
        <ScoreTable
          pages={solution.pages.easiest!}
          score={score}
          difficultyText={steps.difficultyText ?? ''}
          onSelect={(chosen) => show('easiest', chosen)}
        />
      )}
      <PuzzleCode game={game} />
      {isAsking && (
        <Confirm
          question="Play from here?"
          detail="The board as it is now moves to the history."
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
  difficultyText: string;
  onSelect: (page: number) => void;
}

/** Shows how the steps of the easiest route add up, for tuning the score. */
function ScoreTable({ pages, score, difficultyText, onSelect }: ScoreTableProps) {
  const rated = pages.flatMap((page, index) => (page.rating ? [{ ...page, index }] : []));
  return (
    <details class="score">
      <summary>How the easiest route adds up</summary>
      <p class="muted footnote">
        Its steps, from the easiest to the hardest. {difficultyText}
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
