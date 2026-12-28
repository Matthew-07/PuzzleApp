import { getValue, setValue } from '../storage/db';

export type ThemeChoice = 'system' | 'light' | 'dark';

export interface Settings {
  version: 1;
  theme: ThemeChoice;
  /** Draw crosses that follow from the pieces placed. */
  autoCross: boolean;
}

export const defaultSettings: Settings = { version: 1, theme: 'system', autoCross: false };

const KEY = 'settings';

export function isThemeChoice(value: unknown): value is ThemeChoice {
  return value === 'system' || value === 'light' || value === 'dark';
}

/** Turns whatever was stored into current settings. Add migrations here. */
export function migrateSettings(stored: unknown): Settings {
  if (typeof stored !== 'object' || stored === null) return defaultSettings;
  const { theme, autoCross } = stored as { theme?: unknown; autoCross?: unknown };
  return {
    version: 1,
    theme: isThemeChoice(theme) ? theme : defaultSettings.theme,
    autoCross: typeof autoCross === 'boolean' ? autoCross : defaultSettings.autoCross,
  };
}

export async function loadSettings(): Promise<Settings> {
  return migrateSettings(await getValue(KEY));
}

export function saveSettings(settings: Settings): Promise<void> {
  return setValue(KEY, settings);
}
