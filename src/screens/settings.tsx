import type { Settings, ThemeChoice } from '../settings/settings';
import { Choice } from '../ui/choice';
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
      <Choice
        legend="Theme"
        name="theme"
        options={themes}
        value={settings.theme}
        onChange={(theme) => onChange({ ...settings, theme })}
      />
      <label class="switch">
        <span>
          <strong>Automatic crosses</strong>
          <span class="muted">In Parks, cross out cells that the placed pieces rule out.</span>
        </span>
        <input
          type="checkbox"
          checked={settings.autoCross}
          onChange={(event) =>
            onChange({ ...settings, autoCross: event.currentTarget.checked })
          }
        />
      </label>
      <p class="muted build">Version {__BUILD__}</p>
    </Screen>
  );
}
