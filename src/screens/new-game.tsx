import { useEffect, useState } from 'preact/hooks';
import { isTouched } from '../game/game';
import { loadGame, loadVariant, startFromCode, startNewGame } from '../game/store';
import { difficultyNames } from '../puzzles/describe';
import type { AnyPuzzleModule } from '../puzzles/module';
import { difficulties, type Variant } from '../puzzles/types';
import { navigate, redirect } from '../router';
import { Choice } from '../ui/choice';
import { Screen } from '../ui/screen';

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

/** Outside the component, so that it only runs when the field appears. */
const focusOn = (input: HTMLInputElement | null) => {
  input?.focus();
};

export function NewGame({ name, module }: { name: string; module: AnyPuzzleModule }) {
  const { logic } = module;
  const variants: readonly Variant[] = logic.variants;
  const [selected, setSelected] = useState<Variant>(variants[0]!);
  const [replaces, setReplaces] = useState(false);
  const [isMaking, setIsMaking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  /** What was typed to play a certain puzzle, or null if that wasn't asked for. */
  const [seed, setSeed] = useState<string | null>(null);

  useEffect(() => {
    void loadVariant(logic).then((id) => {
      const last = variants.find((variant) => variant.id === id);
      if (last) setSelected(last);
    });
    void loadGame(logic.id).then((game) => setReplaces(!!game && !game.completed && isTouched(game)));
  }, [logic]);

  async function start(): Promise<void> {
    setIsMaking(true);
    setProblem(null);
    try {
      const found = seed?.trim()
        ? await startFromCode(logic, selected.id, seed)
        : void (await startNewGame(logic, selected.id));
      if (!found) return redirect(`play/${logic.id}`);
      setProblem(found);
    } catch (error) {
      console.warn('Could not make a puzzle', error);
      setProblem('Something went wrong. Please try again.');
    }
    setIsMaking(false);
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
            {problem ?? (replaces && 'Your game in progress moves to the history.')}
          </p>
          <button
            class="button button-primary button-wide"
            disabled={isMaking}
            onClick={() => void start()}
          >
            {isMaking ? 'Making a puzzle…' : 'Start'}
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
          options={offered.map((value) => ({ value, label: difficultyNames[value] }))}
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
      {seed === null ? (
        <button class="text-button" onClick={() => setSeed('')}>
          Play from a seed
        </button>
      ) : (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (!isMaking) void start();
          }}
        >
          <label class="field">
            Seed
            <input
              ref={focusOn}
              placeholder="k7f-4xp"
              enterkeyhint="go"
              autocomplete="off"
              autocapitalize="off"
              spellcheck={false}
              value={seed}
              onInput={(event) => {
                setSeed(event.currentTarget.value);
                setProblem(null);
              }}
            />
            <span class="muted footnote">
              From the small print below a board. With the whole line, the board above doesn’t
              matter.
            </span>
          </label>
        </form>
      )}
      {module.hasSamples && (
        <button class="button" onClick={() => navigate(`samples/${logic.id}`)}>
          Test puzzles
        </button>
      )}
    </Screen>
  );
}
