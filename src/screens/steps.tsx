import { useEffect, useState } from 'preact/hooks';
import { loadGame } from '../game/store';
import type { Game } from '../game/game';
import type { AnyPuzzleModule, StepPage } from '../puzzles/module';
import type { LogicStep } from '../puzzles/types';
import { explain } from '../puzzles/worker-client';
import { BackIcon, ForwardIcon } from '../ui/icons';
import { Screen } from '../ui/screen';

/** What this screen shows about a step besides the puzzle's own drawing of it. */
interface ScoredStep extends LogicStep {
  effort?: number;
  choices?: number;
}

/** Goes through the logical solution of the saved game, one page at a time. */
export function Steps({ name, module }: { name: string; module: AnyPuzzleModule }) {
  const { logic, StepView } = module;
  const [solution, setSolution] = useState<{ game: Game; pages: StepPage[] } | null>(null);
  const [failed, setFailed] = useState(false);
  const [index, setIndex] = useState(0);

  useEffect(() => {
    void (async () => {
      const game = await loadGame(logic.id);
      if (!game) throw new Error('There is no saved game');
      const steps = await explain(logic.id, game.puzzle);
      setSolution({ game, pages: module.createPages(game.puzzle, steps) });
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

  const { game, pages } = solution;
  const page = pages[index];
  const step: ScoredStep | null | undefined = page?.step;
  const counts = new Map<string, number>();
  for (const { title, step: counted } of pages) {
    if (counted) counts.set(title, (counts.get(title) ?? 0) + 1);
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
        {[...counts].map(([title, count]) => `${title} ${count}`).join(' · ')}
      </p>
      {page && (
        <>
          <p class="step-heading">
            <strong>
              {index + 1} of {pages.length}: {page.title}
            </strong>
            {step && (
              <span class="muted">
                Effort {step.effort}, {step.choices} to choose from
              </span>
            )}
          </p>
          <StepView puzzle={game.puzzle} page={page} />
          {index === pages.length - 1 && <p>That completes the puzzle.</p>}
        </>
      )}
      <p class="muted build">
        {game.variantId} · seed {game.seed} · v{game.generatorVersion}
      </p>
    </Screen>
  );
}
