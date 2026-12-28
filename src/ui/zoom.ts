/**
 * Stops the browser zooming the interface. The CSS `touch-action` rules do most
 * of this; iOS Safari also needs its own pinch events cancelled. A board that
 * needs zooming must implement it itself, so that only the board scales.
 */
export function blockPageZoom(): void {
  for (const type of ['gesturestart', 'gesturechange']) {
    document.addEventListener(type, (event) => event.preventDefault(), { passive: false });
  }
}
