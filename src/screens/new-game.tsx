import { useEffect, useState } from 'preact/hooks';
import { loadGame, loadVariant, startGame } from '../game/store';
import type { AnyPuzzleModule } from '../puzzles/module';
import type { Difficulty, Variant } from '../puzzles/types';
import { navigate, redirect } from '../router';
import { Choice } from '../ui/choice';
import { Screen } from '../ui/screen';

const difficulties: Record<Difficulty, string> = {
  easy: 'Easy',
  medium: 'Medium',
  hard: 'Hard',
  expert: 'Expert',
};

export function NewGame({ name, module }: { name: string; module: AnyPuzzleModule }) {
  const { logic } = module;
  const variants: readonly Variant[] = logic.variants;
  const [selected, setSelected] = useState<Variant>(variants[0]!);
  const [replaces, setReplaces] = useState(false);
  const [status, setStatus] = useState<'choosing' | 'making' | 'failed'>('choosing');

  useEffect(() => {
    void loadVariant(logic.id).then((id) => {
      const last = variants.find((variant) => variant.id === id);
      if (last) setSelected(last);
    });
    void loadGame(logic.id).then((game) => setReplaces(!!game && !game.completed));
  }, [logic]);

  async function start(): Promise<void> {
    setStatus('making');
    try {
      await startGame(logic, selected.id);
      redirect(`play/${logic.id}`);
    } catch (error) {
      console.warn('Could not make a puzzle', error);
      setStatus('failed');
    }
  }

  const offered = (Object.keys(difficulties) as Difficulty[]).filter((difficulty) =>
    variants.some((variant) => variant.difficulty === difficulty),
  );
  const boards = variants.filter((variant) => variant.difficulty === selected.difficulty);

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
      <Choice
        legend="Difficulty"
        name="difficulty"
        options={offered.map((value) => ({ value, label: difficulties[value] }))}
        value={selected.difficulty}
        onChange={(value) => setSelected(variants.find((v) => v.difficulty === value)!)}
      />
      <Choice
        legend="Board"
        name="board"
        options={boards.map((v) => ({ value: v.id, label: module.describeVariant(v) }))}
        value={selected.id}
        onChange={(id) => setSelected(variants.find((v) => v.id === id)!)}
      />
      <button class="button" onClick={() => navigate(`samples/${logic.id}`)}>
        Test puzzles
      </button>
    </Screen>
  );
}
