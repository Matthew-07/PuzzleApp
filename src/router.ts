import { useEffect, useState } from 'preact/hooks';

export type Route =
  | { screen: 'home' }
  | { screen: 'settings' }
  | { screen: 'recordings' }
  | { screen: 'history' }
  /** The game is one from the history. Without it, this is about the current one. */
  | { screen: PuzzleScreen; puzzleId: string; game?: string };

/** Screens that belong to one type of puzzle, with addresses such as `#/play/parks`. */
const puzzleScreens = ['new', 'play', 'steps', 'samples', 'review', 'past'] as const;
type PuzzleScreen = (typeof puzzleScreens)[number];

export function parseRoute(hash: string): Route {
  const [screen, puzzleId, game] = hash.replace(/^#\/?/, '').split('/');
  if (screen === 'settings' || screen === 'recordings' || screen === 'history') return { screen };
  const puzzleScreen = puzzleScreens.find((name) => name === screen);
  if (puzzleScreen && puzzleId) {
    return { screen: puzzleScreen, puzzleId, ...(game && { game }) };
  }
  return { screen: 'home' };
}

/** How many in-app navigations can be undone with history.back(). */
let depth = 0;

export function navigate(path: string): void {
  history.pushState({ depth: depth + 1 }, '', `#/${path}`);
  depth += 1;
  dispatchEvent(new PopStateEvent('popstate', { state: history.state }));
}

/** Goes to another screen without a way back to this one. */
export function redirect(path: string): void {
  history.replaceState({ depth }, '', `#/${path}`);
  dispatchEvent(new PopStateEvent('popstate', { state: history.state }));
}

export function goBack(): void {
  if (depth > 0) {
    history.back();
  } else {
    history.replaceState(null, '', '#/');
    dispatchEvent(new PopStateEvent('popstate'));
  }
}

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parseRoute(location.hash));
  useEffect(() => {
    depth = (history.state as { depth?: number } | null)?.depth ?? 0;
    const onPop = (event: PopStateEvent) => {
      depth = (event.state as { depth?: number } | null)?.depth ?? 0;
      setRoute(parseRoute(location.hash));
    };
    addEventListener('popstate', onPop);
    return () => removeEventListener('popstate', onPop);
  }, []);
  return route;
}
