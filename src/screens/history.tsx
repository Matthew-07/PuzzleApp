import { useEffect, useState } from 'preact/hooks';
import type { Game } from '../game/game';
import { loadHistory, type HistoryEntry } from '../game/store';
import { nameVariant } from '../puzzles/describe';
import { loadScores, type FindScore } from '../puzzles/prepared';
import { findPuzzle, puzzles } from '../puzzles/registry';
import { navigate } from '../router';
import { Filter } from '../ui/filter';
import { PuzzleIcon } from '../ui/icons';
import { Screen } from '../ui/screen';
import { describeResult, formatDay } from './past-text';

/** How many are listed at first, and more each time that is asked for. */
const pageSize = 50;

/** Lives outside the screen, to be the same after looking at a game. */
let last = { puzzle: '', count: pageSize, scrolled: 0 };

/** Every game that was played, to look at again or go on with. */
export function History() {
  const [entries, setEntries] = useState<HistoryEntry[] | null>(null);
  const [scores, setScores] = useState<Record<string, FindScore>>({});
  const [failed, setFailed] = useState(false);
  const [{ puzzle, count }, setView] = useState(last);

  useEffect(() => {
    void (async () => {
      const loaded = await loadHistory();
      const found = await Promise.all(
        puzzles.map(async ({ id }) => [id, await loadScores(id)] as const),
      );
      setScores(Object.fromEntries(found));
      setEntries(loaded.filter(({ game }) => findPuzzle(game.puzzleId)?.module));
    })().catch((error: unknown) => {
      console.warn('Could not load the history', error);
      setFailed(true);
    });
  }, []);

  // Back to the same place in the list.
  useEffect(() => {
    const list = document.querySelector('.content');
    if (!entries || !list) return;
    list.scrollTop = last.scrolled;
    const remember = () => {
      last = { ...last, scrolled: list.scrollTop };
    };
    list.addEventListener('scroll', remember, { passive: true });
    return () => list.removeEventListener('scroll', remember);
  }, [entries]);

  if (!entries) {
    return (
      <Screen title="History" back>
        <p class="muted centred" role="status">
          {failed ? 'The history can’t be shown.' : 'One moment…'}
        </p>
      </Screen>
    );
  }

  const change = (changed: Partial<typeof last>) => {
    last = { ...last, ...changed };
    setView(last);
  };
  const played = puzzles.filter(({ id }) => entries.some(({ game }) => game.puzzleId === id));
  const matching = entries.filter(({ game }) => !puzzle || game.puzzleId === puzzle);
  const days = new Map<string, HistoryEntry[]>();
  for (const entry of matching.slice(0, count)) {
    const day = formatDay(entry.game.startedAt);
    days.set(day, [...(days.get(day) ?? []), entry]);
  }

  return (
    <Screen title="History" back>
      {entries.length === 0 && (
        <p class="muted centred">Puzzles appear here once you have played them.</p>
      )}
      {played.length > 1 && (
        <Filter
          label="Puzzle"
          value={puzzle}
          options={played.map(({ id, name }) => ({ value: id, label: name }))}
          onChange={(value) => change({ puzzle: value, count: pageSize })}
        />
      )}
      {[...days].map(([day, group]) => (
        <section key={day}>
          <h2 class="day">{day}</h2>
          <ul class="samples">
            {group.map((entry) => (
              <li key={`${entry.game.puzzleId} ${entry.game.startedAt}`}>
                <Row
                  {...entry}
                  score={scores[entry.game.puzzleId]?.(entry.game.variantId, entry.game.seed)}
                />
              </li>
            ))}
          </ul>
        </section>
      ))}
      {matching.length > count && (
        <button class="button" onClick={() => change({ count: count + pageSize })}>
          Show more
        </button>
      )}
    </Screen>
  );
}

interface RowProps {
  game: Game;
  isCurrent: boolean;
  score: number | undefined;
}

function Row({ game, isCurrent, score }: RowProps) {
  const { puzzleId, variantId, startedAt } = game;
  const { name, module } = findPuzzle(puzzleId)!;
  return (
    <button
      data-puzzle={puzzleId}
      onClick={() => navigate(isCurrent ? `play/${puzzleId}` : `past/${puzzleId}/${startedAt}`)}
    >
      <span class="tile-art">
        <PuzzleIcon id={puzzleId} />
      </span>
      <span class="past-text">
        <strong>{name}</strong> {nameVariant(module!, variantId)}
        <span class="muted footnote">{describeResult(game, isCurrent, score)}</span>
      </span>
    </button>
  );
}
