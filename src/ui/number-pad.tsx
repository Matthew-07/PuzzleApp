import type { PadProps } from '../puzzles/module';
import {
  findFinishedDigits,
  findShownNotes,
  isKeyIdle,
  pressKey,
  type NumberKey,
  type NumberMove,
  type NumberPuzzle,
  type NumberState,
  type Peers,
} from '../puzzles/numbers';
import './number-pad.css';

interface Props extends PadProps<NumberPuzzle, NumberState, NumberMove> {
  /** Cells that can't have the same digit. */
  peers: Peers;
}

/** A row of keys that write a digit, and one of keys that write it as a note. */
export function NumberPad({ puzzle, state, autoCross, entry, onEntry, onMove, peers }: Props) {
  const context = { puzzle, state, peers, autoCross };
  const finished = findFinishedDigits(puzzle, state);
  const selected = entry && 'cell' in entry ? entry.cell : null;
  const notes = selected === null ? [] : findShownNotes(context)[selected]!;

  /** Whether the key is picked up, or what it writes is in the selected cell. */
  function isOn({ digit, isNote }: NumberKey): boolean {
    if (entry && !('cell' in entry)) return entry.digit === digit && entry.isNote === isNote;
    if (selected === null) return false;
    return isNote ? notes.includes(digit) : state.values[selected] === digit;
  }

  function press(key: NumberKey): void {
    const { entry: next, move } = pressKey(context, entry, key);
    onEntry(next);
    if (move) onMove(move);
  }

  const digits = Array.from({ length: puzzle.size }, (_, index) => index + 1);
  const rowOf = (isNote: boolean) => (
    <div class="number-row" role="group" aria-label={isNote ? 'Notes' : 'Digits'}>
      {digits.map((digit) => {
        const key = { digit, isNote };
        const looks = [
          'number-key',
          isNote && 'number-key-note',
          !isNote && finished.has(digit) && 'number-key-finished',
        ];
        return (
          <button
            key={digit}
            class={looks.filter(Boolean).join(' ')}
            aria-label={isNote ? `Note ${digit}` : String(digit)}
            aria-pressed={isOn(key)}
            disabled={isKeyIdle(context, entry, key)}
            onClick={() => press(key)}
          >
            <span>{digit}</span>
          </button>
        );
      })}
    </div>
  );
  return (
    <div class="number-pad">
      {rowOf(false)}
      {rowOf(true)}
    </div>
  );
}
