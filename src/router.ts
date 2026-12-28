import { useEffect, useState } from 'preact/hooks';

export type Route =
  | { screen: 'home' }
  | { screen: 'settings' }
  | { screen: 'new' | 'play'; puzzleId: string };

export function parseRoute(hash: string): Route {
  const [screen, puzzleId] = hash.replace(/^#\/?/, '').split('/');
  if (screen === 'settings') return { screen };
  if ((screen === 'new' || screen === 'play') && puzzleId) return { screen, puzzleId };
  return { screen: 'home' };
}

/** How many in-app navigations can be undone with history.back(). */
let depth = 0;

export function navigate(path: string): void {
  history.pushState({ depth: depth + 1 }, '', `#/${path}`);
  depth += 1;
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
