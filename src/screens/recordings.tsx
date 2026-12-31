import { useEffect, useState } from 'preact/hooks';
import {
  findUnsent,
  isBlocked,
  loadAddress,
  readAddress,
  saveAsFile,
  send,
} from '../solves/export';
import { deleteSolves, loadPlayer, loadSolves } from '../solves/recorder';
import type { Solve } from '../solves/types';
import { Confirm } from '../ui/confirm';
import { Screen } from '../ui/screen';

const count = (number: number) => `${number} ${number === 1 ? 'solve' : 'solves'}`;

/** Shows how much has been recorded, and gets it off this device. */
export function Recordings() {
  const [solves, setSolves] = useState<Solve[] | null>(null);
  const [unsent, setUnsent] = useState<Solve[]>([]);
  const [player, setPlayer] = useState('');
  const [address, setAddress] = useState('');
  const [message, setMessage] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  async function refresh(): Promise<void> {
    const loaded = await loadSolves();
    setSolves(loaded);
    setUnsent(await findUnsent(loaded));
  }

  useEffect(() => {
    void refresh();
    void loadAddress().then(setAddress);
    void loadPlayer().then(setPlayer);
  }, []);

  async function upload(): Promise<void> {
    const target = readAddress(address);
    if (!target) return setMessage('That address isn’t complete.');
    if (isBlocked(target)) return setMessage('The address has to start with https://.');
    setIsSending(true);
    setMessage('');
    try {
      await send(target, unsent);
      setMessage(`Sent ${count(unsent.length)}.`);
      setAddress(target);
      await refresh();
    } catch (error) {
      console.warn('Could not send', error);
      setMessage('Could not reach it. Is the program running there? Nothing is lost.');
    } finally {
      setIsSending(false);
    }
  }

  if (!solves) return <Screen title="Recorded solves" back children={null} />;
  const solved = solves.filter(({ events }) => events.some(({ type }) => type === 'solved'));

  return (
    <Screen title="Recorded solves" back>
      <p>
        {count(solves.length)} on this device, {solved.length} finished.
        <span class="muted">
          Every move with its time, when you were away, and your answers. They only leave this
          device when you save or send them here.
        </span>
      </p>
      <button
        class="button"
        disabled={solves.length === 0}
        onClick={() => {
          saveAsFile(solves).catch((error: unknown) => {
            console.warn('Could not save the file', error);
            setMessage('Could not save the file.');
          });
        }}
      >
        Save all as a file
      </button>
      <label class="field">
        Send to your computer
        <input
          type="url"
          inputMode="url"
          autocomplete="off"
          autocapitalize="off"
          spellcheck={false}
          placeholder="https://"
          value={address}
          onInput={(event) => setAddress(event.currentTarget.value)}
        />
      </label>
      <button
        class="button"
        disabled={isSending || unsent.length === 0 || !address.trim()}
        onClick={() => void upload()}
      >
        {isSending ? 'Sending…' : `Send ${count(unsent.length)} not sent yet`}
      </button>
      <p role="status">{message}</p>
      <button
        class="text-button"
        disabled={solves.length === 0}
        onClick={() => setIsDeleting(true)}
      >
        Delete recorded solves
      </button>
      <p class="muted build">Player {player.slice(0, 8)}</p>
      {isDeleting && (
        <Confirm
          question="Delete recorded solves?"
          detail={`This removes ${count(solves.length)} from this device for good${unsent.length > 0 ? `, ${unsent.length} of them never sent` : ''}. The games stay in your history.`}
          action="Delete"
          onConfirm={() => void deleteSolves().then(refresh)}
          onClose={() => setIsDeleting(false)}
        />
      )}
    </Screen>
  );
}
