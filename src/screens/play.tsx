import { useState } from 'preact/hooks';
import { BoardSurface } from '../board/board-surface';
import { emptyBoard, TestBoard, type Mark } from '../board/test-board';
import type { PuzzleInfo } from '../puzzles/registry';
import { EraserIcon, HintIcon, UndoIcon } from '../ui/icons';
import { Screen } from '../ui/screen';

/** Placeholder play screen: a throwaway board for trying input on a real phone. */
export function Play({ puzzle }: { puzzle: PuzzleInfo }) {
  const [marks, setMarks] = useState<Mark[]>(emptyBoard);

  return (
    <Screen
      title={puzzle.name}
      back
      settings
      footer={
        <div class="controls">
          <button class="control" aria-label="Clear" onClick={() => setMarks(emptyBoard())}>
            <EraserIcon />
          </button>
          <button class="control" aria-label="Undo" disabled>
            <UndoIcon />
          </button>
          <button class="control" aria-label="Hint" disabled>
            <HintIcon />
          </button>
        </div>
      }
    >
      <p class="muted centred">Test board: tap to cycle, drag to mark or clear.</p>
      <BoardSurface>
        <TestBoard marks={marks} onChange={setMarks} />
      </BoardSurface>
    </Screen>
  );
}
