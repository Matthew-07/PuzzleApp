import { useEffect, useRef } from 'preact/hooks';

/** How long everything has to be still before the text moves, in milliseconds. */
const calm = 1500;
/** How long it waits at the far end, in milliseconds. */
const rest = 1500;
/** In pixels per second. */
const speed = 30;

/**
 * One line of text. If it doesn't fit, it slides to its end and back once after the page has
 * stopped scrolling. For people who prefer less motion it is cut off instead.
 */
export function PassingLine({ text }: { text: string }) {
  const line = useRef<HTMLSpanElement>(null);
  const inner = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    let timer = 0;
    let animation: Animation | undefined;

    function slide(): void {
      const hidden = inner.current!.offsetWidth - line.current!.clientWidth;
      if (hidden <= 0 || reduced.matches) return;
      const way = (hidden / speed) * 1000;
      const duration = 2 * way + rest;
      const there = { transform: `translateX(${-hidden}px)` };
      animation = inner.current!.animate(
        [
          { transform: 'none' },
          { ...there, offset: way / duration },
          { ...there, offset: (way + rest) / duration },
          { transform: 'none' },
        ],
        { duration },
      );
    }
    function wait(): void {
      animation?.cancel();
      clearTimeout(timer);
      timer = window.setTimeout(slide, calm);
    }

    // Scrolling doesn't bubble, but can be caught on its way down.
    document.addEventListener('scroll', wait, { capture: true, passive: true });
    // Also reports the size at the start.
    const resized = new ResizeObserver(wait);
    resized.observe(line.current!);
    return () => {
      document.removeEventListener('scroll', wait, { capture: true });
      resized.disconnect();
      clearTimeout(timer);
      animation?.cancel();
    };
  }, [text]);

  return (
    <span class="passing-line" ref={line}>
      <span ref={inner}>{text}</span>
    </span>
  );
}
