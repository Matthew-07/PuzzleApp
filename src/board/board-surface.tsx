import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';

interface Props {
  children: ComponentChildren;
  isHidden?: boolean | undefined;
  /** Told about every touch or click, at a place from 0 to 1 across and down. */
  onTouch?: ((type: 'down' | 'up', x: number, y: number) => void) | undefined;
}

/**
 * Wraps a board so touches on it only ever reach the puzzle: no scrolling,
 * double-tap zoom or magnifier. Pointer events still fire as usual.
 */
export function BoardSurface({ children, isHidden, onTouch }: Props) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // iOS does not reliably apply `touch-action` to SVG, so cancel here too.
    const element = ref.current!;
    const cancel = (event: Event) => event.preventDefault();
    element.addEventListener('touchstart', cancel, { passive: false });
    return () => element.removeEventListener('touchstart', cancel);
  }, []);

  const report = (type: 'down' | 'up') => (event: PointerEvent) => {
    if (!onTouch) return;
    const box = ref.current!.getBoundingClientRect();
    const round = (value: number) => Math.round(value * 1000) / 1000;
    onTouch(
      type,
      round((event.clientX - box.left) / box.width),
      round((event.clientY - box.top) / box.height),
    );
  };

  return (
    // While going down, to come before the move that a touch makes.
    <div
      class="board-surface"
      ref={ref}
      hidden={isHidden}
      onPointerDownCapture={report('down')}
      onPointerUpCapture={report('up')}
    >
      {children}
    </div>
  );
}
