import { useRef, useState } from 'preact/hooks';
import { pinch, wholeBoard, type Grip, type View } from './geometry';

/** On smaller boards the cells are large enough as they are. */
export const canZoom = (size: number) => size >= 12;

interface Finger {
  x: number;
  y: number;
}

/**
 * Lets two fingers zoom in on a square board and move it around, while one finger keeps
 * playing. `area` is the element that shows the board, and stays the same size. The
 * handlers go on an element around it, so that a finger can also land beside the board.
 */
export function useZoom(size: number, enabled: boolean, onStart: () => void) {
  const area = useRef<SVGRectElement>(null);
  const [view, setView] = useState(wholeBoard);
  const fingers = useRef(new Map<number, Finger>());
  /** How it all was when the second finger came down. */
  const start = useRef<{ view: View; grip: Grip } | null>(null);

  function track(event: PointerEvent): void {
    const box = area.current!.getBoundingClientRect();
    fingers.current.set(event.pointerId, {
      x: ((event.clientX - box.left) / box.width) * size,
      y: ((event.clientY - box.top) / box.height) * size,
    });
  }

  function findGrip(): Grip | null {
    const [a, b] = [...fingers.current.values()];
    if (!a || !b) return null;
    // Two fingers at the same place would mean zooming without end.
    const distance = Math.max(0.5, Math.hypot(a.x - b.x, a.y - b.y));
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, distance };
  }

  function onPointerDownCapture(event: PointerEvent): void {
    if (!enabled || event.pointerType === 'mouse') return;
    // The first finger. Any others must have been lifted without being noticed.
    if (event.isPrimary) fingers.current.clear();
    track(event);
    const grip = findGrip();
    start.current = grip && { view, grip };
    if (grip) onStart();
  }

  function onPointerMove(event: PointerEvent): void {
    if (!fingers.current.has(event.pointerId)) return;
    track(event);
    const grip = findGrip();
    if (start.current && grip) setView(pinch(start.current.view, start.current.grip, grip, size));
  }

  function onPointerUp(event: PointerEvent): void {
    fingers.current.delete(event.pointerId);
    // With a third finger, go on from here with the two that are left.
    const grip = findGrip();
    start.current = grip && { view, grip };
  }

  return {
    area,
    view,
    showAll: () => setView(wholeBoard),
    /** Whether several fingers are down, so that none of them plays. */
    isZooming: () => fingers.current.size > 1,
    fingers: { onPointerDownCapture, onPointerMove, onPointerUp, onPointerCancel: onPointerUp },
  };
}
