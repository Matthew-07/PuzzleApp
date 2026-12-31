import type { Settings, ThemeChoice } from '../settings/settings';
import { navigate } from '../router';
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
          <strong>Automatic marks</strong>
          <span class="muted">Cross out what your marks rule out, such as cells in finished lines and areas,
            and hide notes that a digit rules out. In Galaxies, add the opposite border, also
            of the edge of the board.</span>
        </span>
        <input
          type="checkbox"
          checked={settings.autoCross}
          onChange={(event) =>
            onChange({ ...settings, autoCross: event.currentTarget.checked })
          }
        />
      </label>
      <label class="switch">
        <span>
          <strong>Record my solves</strong>
          <span class="muted">
            Keep every move with its time, to help make the difficulty right. Stays on this device
            unless you send it.
          </span>
        </span>
        <input
          type="checkbox"
          checked={settings.recordSolves}
          onChange={(event) =>
            onChange({ ...settings, recordSolves: event.currentTarget.checked })
          }
        />
      </label>
      <button class="text-button" onClick={() => navigate('recordings')}>
        Recorded solves
      </button>
      <p class="muted build">Version {__BUILD__}</p>
    </Screen>
  );
}
