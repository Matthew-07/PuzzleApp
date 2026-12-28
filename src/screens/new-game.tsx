import type { PuzzleInfo } from '../puzzles/registry';
import { navigate } from '../router';
import { Screen } from '../ui/screen';

export function NewGame({ puzzle }: { puzzle: PuzzleInfo }) {
  return (
    <Screen
      title={puzzle.name}
      back
      settings
      footer={
        <button class="button button-primary button-wide" onClick={() => navigate(`play/${puzzle.id}`)}>
          Open test board
        </button>
      }
    >
      <p class="muted centred">
        {puzzle.name} isn’t ready yet. The test board is for checking how touch input feels.
      </p>
    </Screen>
  );
}
