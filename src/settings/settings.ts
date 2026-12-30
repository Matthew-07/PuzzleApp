import { getValue, setValue } from '../storage/db';

export type ThemeChoice = 'system' | 'light' | 'dark';

export interface Settings {
  version: 1;
  theme: ThemeChoice;
  /** Draw crosses that follow from the player's marks. */
  autoCross: boolean;
  /** Keep a recording of every solve on this device, see `src/solves/`. */
  recordSolves: boolean;
}

export const defaultSettings: Settings = {
  version: 1,
  theme: 'system',
  autoCross: false,
  recordSolves: false,
};

const KEY = 'settings';

export function isThemeChoice(value: unknown): value is ThemeChoice {
  return value === 'system' || value === 'light' || value === 'dark';
}

/** Turns whatever was stored into current settings. Add migrations here. */
export function migrateSettings(stored: unknown): Settings {
  if (typeof stored !== 'object' || stored === null) return defaultSettings;
  const { theme, autoCross, recordSolves } = stored as Partial<Record<keyof Settings, unknown>>;
  return {
    version: 1,
    theme: isThemeChoice(theme) ? theme : defaultSettings.theme,
    autoCross: typeof autoCross === 'boolean' ? autoCross : defaultSettings.autoCross,
    recordSolves:
      typeof recordSolves === 'boolean' ? recordSolves : defaultSettings.recordSolves,
  };
}

export async function loadSettings(): Promise<Settings> {
  return migrateSettings(await getValue(KEY));
}

export function saveSettings(settings: Settings): Promise<void> {
  return setValue(KEY, settings);
}
