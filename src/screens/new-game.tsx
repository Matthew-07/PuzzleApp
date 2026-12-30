import { useEffect, useState } from 'preact/hooks';
import { loadGame, loadVariant, startNewGame } from '../game/store';
import type { AnyPuzzleModule } from '../puzzles/module';
import { difficulties, type Difficulty, type Variant } from '../puzzles/types';
import { navigate, redirect } from '../router';
import { Choice } from '../ui/choice';
import { Screen } from '../ui/screen';

const names: Record<Difficulty, string> = {
  easy: 'Easy',
  medium: 'Medium',
  hard: 'Hard',
  expert: 'Expert',
  extreme: 'Extreme',
};

/** The variant with this mode that is most like the wanted one. Difficulty comes first. */
function findClosest(variants: readonly Variant[], wanted: Omit<Variant, 'id'>): Variant {
  const levelOf = ({ difficulty }: Pick<Variant, 'difficulty'>) =>
    difficulty ? difficulties.indexOf(difficulty) : 0;
  const distance = (variant: Variant) => {
    const { mode, size } = variant;
    const levels = levelOf(variant) - levelOf(wanted);
    return [mode === wanted.mode ? 0 : 1, Math.abs(levels), Math.abs(size - wanted.size)];
  };
  return variants.reduce((best, each) => {
    const [a, b] = [distance(each), distance(best)];
    const first = a.findIndex((value, index) => value !== b[index]);
    return first >= 0 && a[first]! < b[first]! ? each : best;
  });
}

export function NewGame({ name, module }: { name: string; module: AnyPuzzleModule }) {
  const { logic } = module;
  const variants: readonly Variant[] = logic.variants;
  const [selected, setSelected] = useState<Variant>(variants[0]!);
  const [replaces, setReplaces] = useState(false);
  const [status, setStatus] = useState<'choosing' | 'making' | 'failed'>('choosing');

  useEffect(() => {
    void loadVariant(logic).then((id) => {
      const last = variants.find((variant) => variant.id === id);
      if (last) setSelected(last);
    });
    void loadGame(logic.id).then((game) => setReplaces(!!game && !game.completed));
  }, [logic]);

  async function start(): Promise<void> {
    setStatus('making');
    try {
      await startNewGame(logic, selected.id);
      redirect(`play/${logic.id}`);
    } catch (error) {
      console.warn('Could not make a puzzle', error);
      setStatus('failed');
    }
  }

  const ofMode = variants.filter(({ mode }) => mode === selected.mode);
  const offered = difficulties.filter((each) => ofMode.some((v) => v.difficulty === each));
  const boards = ofMode.filter(({ difficulty }) => difficulty === selected.difficulty);
  const change = (changed: Partial<Variant>) =>
    setSelected(findClosest(variants, { ...selected, ...changed }));

  return (
    <Screen
      title={name}
      back
      settings
      footer={
        <>
          <p class="muted centred footnote" role="status">
            {status === 'failed'
              ? 'Something went wrong. Please try again.'
              : replaces && 'This replaces your game in progress.'}
          </p>
          <button
            class="button button-primary button-wide"
            disabled={status === 'making'}
            onClick={() => void start()}
          >
            {status === 'making' ? 'Making a puzzle…' : 'Start'}
          </button>
        </>
      }
    >
      {module.modes && (
        <Choice
          legend={module.modes.legend}
          name="mode"
          options={module.modes.options}
          value={selected.mode ?? null}
          onChange={(mode) => change({ mode })}
        />
      )}
      {selected.difficulty && (
        <Choice
          legend="Difficulty"
          name="difficulty"
          options={offered.map((value) => ({ value, label: names[value] }))}
          value={selected.difficulty}
          onChange={(difficulty) => change({ difficulty })}
        />
      )}
      <Choice
        legend="Board"
        name="board"
        options={boards.map((v) => ({ value: v.id, label: module.describeVariant(v) }))}
        value={selected.id}
        onChange={(id) => setSelected(variants.find((v) => v.id === id)!)}
      />
      {module.hasSamples && (
        <button class="button" onClick={() => navigate(`samples/${logic.id}`)}>
          Test puzzles
        </button>
      )}
    </Screen>
  );
}
