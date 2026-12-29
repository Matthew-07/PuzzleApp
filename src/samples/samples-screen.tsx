import { useEffect, useState } from 'preact/hooks';
import { loadGame, startGame } from '../game/store';
import type { AnyPuzzleModule } from '../puzzles/module';
import type { Variant } from '../puzzles/types';
import { redirect } from '../router';
import { getValue, setValue } from '../storage/db';
import { Confirm } from '../ui/confirm';
import { Screen } from '../ui/screen';
import type { Sample } from './samples';

const any = '';
const ranges = [
  { label: 'Under 1.5', from: 0, to: 1.5 },
  { label: '1.5 to 2', from: 1.5, to: 2 },
  { label: '2 to 2.5', from: 2, to: 2.5 },
  { label: '2.5 to 3', from: 2.5, to: 3 },
  { label: '3 to 4', from: 3, to: 4 },
  { label: 'Over 4', from: 4, to: Infinity },
];

const playedKey = 'samples:played';
const nameOf = ({ variant, seed }: Sample) => `${variant} ${seed}`;

/** Filters live outside the screen, to be the same after playing a puzzle. */
let lastFilters = { variant: any, hardest: any, range: any, isBlind: false };

/** Finds test puzzles by score and by hardest step. Temporary, see `samples.ts`. */
export function SamplesScreen({ module }: { module: AnyPuzzleModule }) {
  const { logic } = module;
  const variants: readonly Variant[] = logic.variants;
  const [samples, setSamples] = useState<Sample[] | null>(null);
  const [played, setPlayed] = useState<string[]>([]);
  const [filters, setFilters] = useState(lastFilters);
  const [isReplacing, setIsReplacing] = useState(false);
  const [asking, setAsking] = useState<Sample | null>(null);
  const [status, setStatus] = useState<'choosing' | 'making' | 'failed'>('choosing');

  useEffect(() => {
    void import('./samples.json').then((loaded) => setSamples(loaded.default as unknown as Sample[]));
    void getValue(playedKey).then((stored) => Array.isArray(stored) && setPlayed(stored));
    void loadGame(logic.id).then((game) => setIsReplacing(!!game && !game.completed));
  }, [logic]);

  const change = (changed: Partial<typeof lastFilters>) => {
    lastFilters = { ...filters, ...changed };
    setFilters(lastFilters);
  };

  async function start(sample: Sample): Promise<void> {
    setStatus('making');
    try {
      await startGame(logic, sample.variant, sample.seed, {
        source: 'test',
        scoreShown: !filters.isBlind,
      });
      await setValue(playedKey, [...new Set([...played, nameOf(sample)])]);
      redirect(`play/${logic.id}`);
    } catch (error) {
      console.warn('Could not make a puzzle', error);
      setStatus('failed');
    }
  }

  const { variant, hardest, isBlind } = filters;
  const range = ranges.find(({ label }) => label === filters.range);
  const shown = (samples ?? [])
    .filter((sample) => variant === any || sample.variant === variant)
    .filter((sample) => hardest === any || sample.hardest === hardest)
    .filter(({ score }) => !range || (score >= range.from && score < range.to))
    // In order of score, that would still give it away.
    .sort((a, b) => (isBlind ? a.seed.localeCompare(b.seed) : a.score - b.score));
  const kinds = [...new Set(samples?.map((sample) => sample.hardest))].sort();

  return (
    <Screen title="Test puzzles" back>
      <div class="filters">
        <Filter
          label="Board"
          value={variant}
          options={variants.map(({ id }) => id)}
          onChange={(value) => change({ variant: value })}
        />
        <Filter
          label="Hardest step"
          value={hardest}
          options={kinds}
          onChange={(value) => change({ hardest: value })}
        />
        <Filter
          label="Score"
          value={filters.range}
          options={ranges.map(({ label }) => label)}
          onChange={(value) => change({ range: value })}
        />
      </div>
      <label class="switch">
        <span>
          <strong>Hide scores</strong>
          <span class="muted">To judge puzzles before knowing what they should be.</span>
        </span>
        <input
          type="checkbox"
          checked={isBlind}
          onChange={(event) => change({ isBlind: event.currentTarget.checked })}
        />
      </label>
      <p class="muted footnote" role="status">
        {status === 'making' && 'Making the puzzle…'}
        {status === 'failed' && 'Something went wrong. Please try again.'}
        {status === 'choosing' && samples && `${shown.length} of ${samples.length} puzzles`}
      </p>
      <ul class="samples">
        {shown.map((sample) => (
          <li key={nameOf(sample)}>
            <button
              disabled={status === 'making'}
              onClick={() => (isReplacing ? setAsking(sample) : void start(sample))}
            >
              <span>
                <strong>{sample.seed}</strong> {sample.variant}
                <span class="muted footnote">
                  {!isBlind && `Hardest: ${sample.hardest.toLowerCase()}`}
                  {played.includes(nameOf(sample)) && (isBlind ? 'Played' : ' · played')}
                </span>
              </span>
              {!isBlind && <span>{sample.score.toFixed(2)}</span>}
            </button>
          </li>
        ))}
      </ul>
      {asking && (
        <Confirm
          question="Start this puzzle?"
          detail="This replaces your game in progress."
          action="Start"
          onConfirm={() => void start(asking)}
          onClose={() => setAsking(null)}
        />
      )}
    </Screen>
  );
}

interface FilterProps {
  label: string;
  value: string;
  options: string[];
  onChange: (value: string) => void;
}

function Filter({ label, value, options, onChange }: FilterProps) {
  return (
    <label class="filter">
      {label}
      <select value={value} onChange={(event) => onChange(event.currentTarget.value)}>
        <option value={any}>Any</option>
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    </label>
  );
}
