import { useEffect, useState } from 'preact/hooks';
import type { Game } from '../game/game';
import { formatCode } from '../game/seed';

/** What it takes to make this puzzle again, in small print. A tap copies it. */
export function PuzzleCode({ game }: { game: Game }) {
  const { variantId, seed, generatorVersion: version } = game;
  const code = formatCode({ variantId, seed, version });
  const [isCopied, setIsCopied] = useState(false);

  useEffect(() => {
    if (!isCopied) return;
    const timer = setTimeout(() => setIsCopied(false), 1500);
    return () => clearTimeout(timer);
  }, [isCopied]);

  async function copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(code);
      setIsCopied(true);
    } catch (error) {
      console.warn('Could not copy the seed', error);
    }
  }

  return (
    <button class="muted build code" title="Copy" onClick={() => void copy()}>
      {isCopied ? 'Copied' : code}
    </button>
  );
}
