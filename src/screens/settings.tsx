import type { Settings, ThemeChoice } from '../settings/settings';
import { Screen } from '../ui/screen';

const themes: { value: ThemeChoice; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

interface Props {
  settings: Settings;
  onChange: (next: Settings) => void;
}

export function SettingsScreen({ settings, onChange }: Props) {
  return (
    <Screen title="Settings" back>
      <fieldset class="segmented">
        <legend>Theme</legend>
        {themes.map(({ value, label }) => (
          <label key={value}>
            <input
              type="radio"
              name="theme"
              value={value}
              checked={settings.theme === value}
              onChange={() => onChange({ ...settings, theme: value })}
            />
            <span>{label}</span>
          </label>
        ))}
      </fieldset>
      <p class="muted build">Version {__BUILD__}</p>
    </Screen>
  );
}
