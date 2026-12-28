import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';

/**
 * Wraps a board so touches on it only ever reach the puzzle: no scrolling,
 * double-tap zoom or magnifier. Pointer events still fire as usual.
 */
export function BoardSurface({ children }: { children: ComponentChildren }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // iOS does not reliably apply `touch-action` to SVG, so cancel here too.
    const element = ref.current!;
    const cancel = (event: Event) => event.preventDefault();
    element.addEventListener('touchstart', cancel, { passive: false });
    return () => element.removeEventListener('touchstart', cancel);
  }, []);

  return (
    <div class="board-surface" ref={ref}>
      {children}
    </div>
  );
}
