import { getValue, setValue } from '../storage/db';
import type { Solve, SolveExport } from './types';

/** Gets recorded solves off this device, only when the player asks. */

const addressKey = 'solves:address';
const sentKey = 'solves:sent';

const pack = (solves: Solve[]): string =>
  JSON.stringify({ format: 1, exportedAt: Date.now(), solves } satisfies SolveExport);

/** Has the player's own time to the second, so that a later file never replaces an earlier one. */
export function nameFile(now: Date): string {
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60_000);
  // Not every system allows colons in file names.
  return `solves-${local.toISOString().slice(0, 19).replace('T', '-').replaceAll(':', '')}.json`;
}

/** Opens the share sheet, or downloads the file where there is none. */
export async function saveAsFile(solves: Solve[]): Promise<void> {
  const name = nameFile(new Date());
  const file = new File([pack(solves)], name, { type: 'application/json' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
    } catch (error) {
      // Closing the share sheet isn't a failure.
      if (!(error instanceof DOMException && error.name === 'AbortError')) throw error;
    }
    return;
  }
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}

export async function loadAddress(): Promise<string> {
  const stored = await getValue(addressKey);
  return typeof stored === 'string' ? stored : '';
}

/** Completes what was typed, such as `laptop:8787`, to an address. Null if it can't be one. */
export function readAddress(typed: string): string | null {
  const text = typed.trim();
  if (!text) return null;
  try {
    const { protocol, origin, pathname } = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
    return protocol.startsWith('http') ? origin + pathname.replace(/\/+$/, '') : null;
  } catch {
    return null;
  }
}

/** Browsers don't let a page that came over HTTPS send to a plain address, except its own. */
export function isBlocked(address: string, page: Pick<Location, 'protocol'> = location): boolean {
  const { protocol, hostname } = new URL(address);
  const isOwn = hostname === 'localhost' || hostname === '127.0.0.1';
  return page.protocol === 'https:' && protocol === 'http:' && !isOwn;
}

/** How many events of each solve have been sent. More can follow, such as answers. */
type Sent = Record<string, number>;

const loadSent = async () => ((await getValue(sentKey)) ?? {}) as Sent;

export async function findUnsent(solves: Solve[]): Promise<Solve[]> {
  const sent = await loadSent();
  return solves.filter(({ id, events }) => sent[id] !== events.length);
}

/** Sends solves to the program in `scripts/solves.ts`. Fails if it can't be reached. */
export async function send(address: string, solves: Solve[]): Promise<void> {
  await setValue(addressKey, address);
  const counts = solves.map(({ id, events }) => [id, events.length]);
  const response = await fetch(`${address}/solves`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: pack(solves),
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) throw new Error(`The computer answered with ${response.status}`);
  await setValue(sentKey, { ...(await loadSent()), ...Object.fromEntries(counts) });
}
