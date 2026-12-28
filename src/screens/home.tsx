import { puzzles } from '../puzzles/registry';
import { navigate } from '../router';
import { PuzzleIcon } from '../ui/icons';
import { Screen } from '../ui/screen';

export function Home() {
  return (
    <Screen title="Puzzles" settings>
      <ul class="tiles">
        {puzzles.map((puzzle) => (
          <li key={puzzle.id}>
            <button class="tile" data-puzzle={puzzle.id} onClick={() => navigate(`new/${puzzle.id}`)}>
              <span class="tile-art">
                <PuzzleIcon id={puzzle.id} />
              </span>
              <span>
                <span class="tile-name">{puzzle.name}</span>
                <span class="muted">{puzzle.tagline}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </Screen>
  );
}
