import { useEffect, useState } from 'preact/hooks';
import { loadGame } from '../game/store';
import type { Game } from '../game/game';
import type { AnyPuzzleModule } from '../puzzles/module';
import { solve } from '../puzzles/worker-client';
import { BackIcon, ForwardIcon } from '../ui/icons';
import { Screen } from '../ui/screen';

/** What this screen shows about a step besides the puzzle's own drawing of it. */
interface ScoredStep {
  technique: string;
  effort?: number;
  choices?: number;
}

/** Goes through the logical solution of the saved game, one notable step at a time. */
export function Steps({ name, module }: { name: string; module: AnyPuzzleModule }) {
  const { logic, StepView } = module;
  const [solution, setSolution] = useState<{ game: Game; steps: ScoredStep[] } | null>(null);
  const [failed, setFailed] = useState(false);
  const [index, setIndex] = useState(0);

  useEffect(() => {
    void (async () => {
      const game = await loadGame(logic.id);
      if (!game) throw new Error('There is no saved game');
      const { steps } = await solve(logic.id, game.puzzle);
      setSolution({ game, steps });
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

  const { game, steps } = solution;
  // Routine steps in between are applied without comment.
  const notable = steps.flatMap((step, at) => (module.isNotable(step) ? [at] : []));
  const at = notable[index];
  const step = at === undefined ? undefined : steps[at];
  const counts = new Map<string, number>();
  for (const each of notable) {
    const { technique } = steps[each]!;
    counts.set(technique, (counts.get(technique) ?? 0) + 1);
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
            disabled={index >= notable.length - 1}
            onClick={() => setIndex(index + 1)}
          >
            <ForwardIcon />
          </button>
        </div>
      }
    >
      <p class="muted centred footnote">
        {[...counts].map(([technique, count]) => `${module.nameTechnique(technique)} ${count}`).join(' · ')}
      </p>
      {step && (
        <>
          <p class="step-heading">
            <strong>
              {index + 1} of {notable.length}: {module.nameTechnique(step.technique)}
            </strong>
            <span class="muted">
              Effort {step.effort}, {step.choices} to choose from
            </span>
          </p>
          <StepView puzzle={game.puzzle} steps={steps.slice(0, at! + 1)} />
        </>
      )}
      <p class="muted build">
        {game.variantId} · seed {game.seed} · v{game.generatorVersion}
      </p>
    </Screen>
  );
}
