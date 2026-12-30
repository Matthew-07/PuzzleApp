import { useState } from 'preact/hooks';

/** Lets the arrow keys move over a square board, and space or enter act on a cell. */
export function useCursor(size: number, locked: boolean, onPress: (cell: number) => void) {
  /** Where the keyboard is, once it has been used. */
  const [cursor, setCursor] = useState<number | null>(null);

  function onKeyDown(event: KeyboardEvent): void {
    if (locked || event.ctrlKey || event.metaKey || event.altKey) return;
    const at = cursor ?? 0;
    const row = Math.floor(at / size);
    const column = at % size;
    const moves: Record<string, number> = {
      ArrowUp: row > 0 ? at - size : at,
      ArrowDown: row < size - 1 ? at + size : at,
      ArrowLeft: column > 0 ? at - 1 : at,
      ArrowRight: column < size - 1 ? at + 1 : at,
    };
    const target = moves[event.key];
    if (target !== undefined) setCursor(cursor === null ? at : target);
    else if ((event.key === ' ' || event.key === 'Enter') && cursor !== null) onPress(cursor);
    else return;
    event.preventDefault();
  }

  const hideCursor = () => setCursor(null);
  return { cursor, hideCursor, keys: { tabIndex: 0, onKeyDown, onBlur: hideCursor } };
}
