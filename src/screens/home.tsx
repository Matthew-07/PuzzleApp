import { useEffect, useState } from 'preact/hooks';
import { loadGame } from '../game/store';
import { puzzles, type PuzzleInfo } from '../puzzles/registry';
import { navigate } from '../router';
import { PuzzleIcon } from '../ui/icons';
import { Screen } from '../ui/screen';

export function Home() {
  return (
    <Screen title="Puzzles" settings>
      <ul class="tiles">
        {puzzles.map((puzzle) => (
          <li key={puzzle.id}>
            <Tile puzzle={puzzle} />
          </li>
        ))}
      </ul>
    </Screen>
  );
}

/** Opens the game in progress if there is one, with a separate button for a new one. */
function Tile({ puzzle }: { puzzle: PuzzleInfo }) {
  const { id, name, tagline, module } = puzzle;
  const [inProgress, setInProgress] = useState(false);

  useEffect(() => {
    if (!module) return;
    loadGame(id)
      .then((game) => setInProgress(!!game && !game.completed))
      .catch((error: unknown) => console.warn('Could not look for a saved game', error));
  }, [id]);

  return (
    <div class="tile" data-puzzle={id}>
      <button
        class="tile-main"
        disabled={!module}
        onClick={() => navigate(`${inProgress ? 'play' : 'new'}/${id}`)}
      >
        <span class="tile-art">
          <PuzzleIcon id={id} />
        </span>
        <span>
          <span class="tile-name">{name}</span>
          <span class="muted">{!module ? 'Coming later' : inProgress ? 'Continue' : tagline}</span>
        </span>
      </button>
      {inProgress && (
        <button class="button" aria-label={`New ${name} game`} onClick={() => navigate(`new/${id}`)}>
          New
        </button>
      )}
    </div>
  );
}
