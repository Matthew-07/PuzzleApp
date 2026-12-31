import { useEffect, useState } from 'preact/hooks';
import { UpdatePrompt } from './pwa/update-prompt';
import { useRoute, type Route } from './router';
import { findPuzzle } from './puzzles/registry';
import { SamplesScreen } from './samples/samples-screen';
import { History } from './screens/history';
import { Home } from './screens/home';
import { NewGame } from './screens/new-game';
import { Past } from './screens/past';
import { Play } from './screens/play';
import { Recordings } from './screens/recordings';
import { Review } from './screens/review';
import { SettingsScreen } from './screens/settings';
import { Steps } from './screens/steps';
import { defaultSettings, loadSettings, saveSettings, type Settings } from './settings/settings';
import { applyTheme, cachedTheme, updateThemeColor } from './settings/theme';

export function App() {
  const route = useRoute();
  const [settings, setSettings] = useState<Settings>(() => ({
    ...defaultSettings,
    theme: cachedTheme(),
  }));

  useEffect(() => {
    loadSettings()
      .then((stored) => {
        setSettings(stored);
        applyTheme(stored.theme);
      })
      .catch((error: unknown) => console.warn('Could not load settings', error));

    const scheme = matchMedia('(prefers-color-scheme: dark)');
    scheme.addEventListener('change', updateThemeColor);
    // Ask the browser not to clear saves. It may refuse.
    void navigator.storage?.persist?.();
    return () => scheme.removeEventListener('change', updateThemeColor);
  }, []);

  const changeSettings = (next: Settings) => {
    setSettings(next);
    applyTheme(next.theme);
    saveSettings(next).catch((error: unknown) => console.warn('Could not save settings', error));
  };

  return (
    <>
      {screenFor(route, settings, changeSettings)}
      <UpdatePrompt />
    </>
  );
}

function screenFor(route: Route, settings: Settings, onChange: (next: Settings) => void) {
  if (route.screen === 'settings') {
    return <SettingsScreen settings={settings} onChange={onChange} />;
  }
  if (route.screen === 'recordings') return <Recordings />;
  if (route.screen === 'history') return <History />;
  if (route.screen === 'home') return <Home />;
  const { name, module } = findPuzzle(route.puzzleId) ?? {};
  if (!name || !module) return <Home />;
  if (route.screen === 'new') return <NewGame name={name} module={module} />;
  if (route.screen === 'samples' && module.hasSamples) return <SamplesScreen module={module} />;
  if (route.screen === 'review') return <Review module={module} />;
  if (route.screen === 'steps' && module.steps) {
    return <Steps name={name} steps={module.steps} past={route.game} />;
  }
  if (route.screen === 'past' && route.game) {
    return <Past name={name} module={module} settings={settings} startedAt={route.game} />;
  }
  return <Play name={name} module={module} settings={settings} />;
}
