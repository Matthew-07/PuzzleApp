import type { View } from './geometry';

/** A place on the board, in cells from its top left corner. */
export interface Point {
  x: number;
  y: number;
}

/**
 * Where a pointer is on a board that can be zoomed. The handler has to be on an element that
 * covers the cells in view, and as many cells around them as `margin` says. The point can lie
 * outside the board, and `cellAt` finds its cell.
 */
export function pointAt(event: PointerEvent, view: View, size: number, margin = 0): Point {
  const box = (event.currentTarget as Element).getBoundingClientRect();
  const shown = size + 2 * margin;
  return {
    x: view.x + (((event.clientX - box.left) / box.width) * shown - margin) / view.scale,
    y: view.y + (((event.clientY - box.top) / box.height) * shown - margin) / view.scale,
  };
}
