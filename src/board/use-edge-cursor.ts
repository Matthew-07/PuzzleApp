import { edgesOfCell } from '../puzzles/edges';
import { useCursor } from './use-cursor';

/** The keys for the edges above, to the right, below and to the left, by their place. */
const sides = ['KeyW', 'KeyD', 'KeyS', 'KeyA'];

/** Lets the arrow keys move over the cells, and W, A, S and D act on the edges of one. */
export function useEdgeCursor(size: number, locked: boolean, onPress: (edge: number) => void) {
  const { cursor, hideCursor, keys } = useCursor(size, locked, () => {});

  function onKeyDown(event: KeyboardEvent): void {
    const side = sides.indexOf(event.code);
    const isShortcut = event.ctrlKey || event.metaKey || event.altKey;
    if (side < 0 || cursor === null || locked || isShortcut) return keys.onKeyDown(event);
    event.preventDefault();
    onPress(edgesOfCell(size, cursor)[side]!);
  }

  return { cursor, hideCursor, keys: { ...keys, onKeyDown } };
}
