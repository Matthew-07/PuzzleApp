import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import {
  defaultSettings,
  loadSettings,
  migrateSettings,
  saveSettings,
} from '../src/settings/settings';

describe('settings', () => {
  it('starts with the defaults, then returns what was saved', async () => {
    expect(await loadSettings()).toEqual(defaultSettings);
    const changed = { version: 1, theme: 'dark', autoCross: true, recordSolves: true } as const;
    await saveSettings(changed);
    expect(await loadSettings()).toEqual(changed);
  });

  it('falls back to defaults for unreadable data', () => {
    expect(migrateSettings('nonsense')).toEqual(defaultSettings);
    expect(migrateSettings({ theme: 'purple', autoCross: 'yes' })).toEqual(defaultSettings);
  });

  it('adds what older versions did not have', () => {
    expect(migrateSettings({ version: 1, theme: 'dark' })).toEqual({
      ...defaultSettings,
      theme: 'dark',
    });
  });
});
