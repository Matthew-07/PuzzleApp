import { isThemeChoice, type ThemeChoice } from './settings';

const CACHE_KEY = 'theme';

export function cachedTheme(): ThemeChoice {
  try {
    const value = localStorage.getItem(CACHE_KEY);
    return isThemeChoice(value) ? value : 'system';
  } catch {
    return 'system';
  }
}

export function applyTheme(theme: ThemeChoice): void {
  const root = document.documentElement;
  if (theme === 'system') delete root.dataset.theme;
  else root.dataset.theme = theme;
  try {
    localStorage.setItem(CACHE_KEY, theme);
  } catch {
    // Only affects the colour of the first paint.
  }
  updateThemeColor();
}

/** Keeps the browser and status bar colour in step with the page background. */
export function updateThemeColor(): void {
  const background = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
  if (background) {
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', background);
  }
}
