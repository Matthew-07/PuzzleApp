import 'fake-indexeddb/auto';
import { spawn } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createGame, currentState, type Game } from '../src/game/game';
import { parks } from '../src/puzzles/parks';
import { defaultSettings, saveSettings } from '../src/settings/settings';
import { isBlocked, nameFile, readAddress } from '../src/solves/export';
import { deleteSolves, loadSolves, openRecorder, startRecording } from '../src/solves/recorder';
import { activeTimes, findAnswer, findLongestPause, stateBefore } from '../src/solves/review';
import { readSolves } from '../scripts/solve-files';
import type { SolveAction, SolveEvent } from '../src/solves/types';

const open: SolveAction = { type: 'open', session: '', build: '', screen: [1, 1] };
const move = { type: 'move', move: { cells: [0], mark: 'cross' } } as const;
const start = { source: 'new', scoreShown: false } as const;
const puzzle = parks.generate('easy-6-k1', 'solve');
const game = createGame(parks, 'easy-6-k1', 'solve', puzzle);

describe('the time spent on a puzzle', () => {
  it('leaves out being away, while the recording keeps real time', () => {
    const events: SolveEvent[] = [
      { at: 0, ...open },
      { at: 10_000, type: 'hidden' },
      { at: 500_000, type: 'visible' },
      { at: 503_000, ...move },
      { at: 505_000, type: 'pause' },
      // Going to the background while paused doesn't end the pause.
      { at: 506_000, type: 'hidden' },
      { at: 507_000, type: 'visible' },
      { at: 600_000, type: 'resume' },
      { at: 601_000, type: 'leave' },
      { at: 700_000, ...open },
      { at: 704_000, ...move },
      // The app was closed without a chance to record it.
      { at: 900_000, ...open },
      { at: 901_000, ...move },
    ];
    expect(activeTimes(events).at(-1)).toBe(10_000 + 3000 + 2000 + 1000 + 4000 + 1000);
  });

  it('has a longest pause, with the moves right after it', () => {
    const at = (...times: number[]): SolveEvent[] => [
      { at: 0, ...open },
      ...times.map((time) => ({ at: time, ...move })),
    ];
    expect(findLongestPause(parks, at())).toBeNull();
    // The moves at 30 and 31 seconds belong together, and the one at 40 doesn't.
    expect(findLongestPause(parks, at(5000, 30_000, 31_000, 40_000))).toEqual({
      duration: 25_000,
      first: 2,
      last: 3,
    });
    // Drawing an outline is still thinking.
    const outline = { type: 'move', move: { outline: 1, cells: [0] } } as const;
    const noted = [...at(5000), { at: 20_000, ...outline }, ...at(30_000).slice(1)];
    expect(findLongestPause(parks, noted)).toEqual({ duration: 25_000, first: 3, last: 3 });
  });
});

describe('recordings', () => {
  it('are only made when turned on, and only until turned off', async () => {
    await saveSettings(defaultSettings);
    expect(await startRecording(game, start)).toBe(game);
    await saveSettings({ ...defaultSettings, recordSolves: true });
    const recorded = await startRecording(game, start);
    expect(await openRecorder(recorded)).not.toBeNull();
    await saveSettings(defaultSettings);
    expect(await openRecorder(recorded)).toBeNull();
  });

  it('keep everything that was done, enough to see any position again', async () => {
    await saveSettings({ ...defaultSettings, recordSolves: true });
    await deleteSolves();
    const recorded: Game = await startRecording(game, start);
    const recorder = (await openRecorder(recorded))!;
    expect(await openRecorder(recorded)).toBe(recorder);
    recorder.add(open);
    recorder.add({ type: 'move', move: { cells: [0, 1], mark: 'cross' } });
    recorder.add({ type: 'undo' });
    recorder.add({ type: 'move', move: { cells: [2], mark: 'cross' } });
    recorder.add({ type: 'answer', question: 'felt', answer: 2 });
    recorder.add({ type: 'answer', question: 'felt', answer: 3 });

    await expect.poll(async () => (await loadSolves())[0]?.events.length).toBe(6);
    const [solve] = await loadSolves();
    expect(solve).toMatchObject({ seed: 'solve', puzzle, start });
    expect(findAnswer(solve!.events, 'felt')).toBe(3);
    const crossed = (event: number) =>
      (stateBefore(parks, solve!, event) as ReturnType<typeof parks.initialState>).marks.flatMap(
        (mark, cell) => (mark === 'cross' ? [cell] : []),
      );
    expect([1, 2, 3, 4].map(crossed)).toEqual([[], [0, 1], [], [2]]);
    expect(stateBefore(parks, solve!, 0)).toEqual(currentState(parks, game));
  });

  it('are gone once deleted, also for a game that is still open', async () => {
    const recorder = (await openRecorder(await startRecording(game, start)))!;
    await deleteSolves();
    recorder.add(open);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(await loadSolves()).toEqual([]);
  });
});

describe('saved files', () => {
  it('are named after the time they were made, on the player’s own clock', () => {
    expect(nameFile(new Date(2026, 11, 29, 9, 5, 7))).toBe('solves-2026-12-29-090507.json');
  });
});

describe('the address to send to', () => {
  it('is completed, and refused when a browser would not allow it', () => {
    expect(readAddress(' laptop.example.ts.net/ ')).toBe('https://laptop.example.ts.net');
    expect(readAddress('http://192.168.1.20:8787')).toBe('http://192.168.1.20:8787');
    expect(readAddress('')).toBeNull();
    expect(readAddress('not an address')).toBeNull();
    const [secure, plain] = [{ protocol: 'https:' }, { protocol: 'http:' }];
    expect(isBlocked('http://192.168.1.20:8787', secure)).toBe(true);
    expect(isBlocked('http://localhost:8787', secure)).toBe(false);
    expect(isBlocked('https://192.168.1.20:8787', secure)).toBe(false);
    expect(isBlocked('http://192.168.1.20:8787', plain)).toBe(false);
  });
});

describe('the program that receives solves', () => {
  const folder = mkdtempSync(join(tmpdir(), 'solves-'));
  const address = 'http://127.0.0.1:8799';
  const id = '01234567-89ab-cdef-0123-456789abcdef';
  const script = ['run', '--silent', 'solves', '--', '--port', '8799', '--folder', folder];
  const program = spawn('npm', script, { detached: true });

  beforeAll(async () => {
    await vi.waitFor(() => fetch(address), { timeout: 20_000, interval: 100 });
  }, 25_000);
  afterAll(() => {
    process.kill(-program.pid!);
    rmSync(folder, { recursive: true });
  });

  const post = async (solves: unknown[], origin = 'https://matthew-07.github.io') =>
    (
      await fetch(`${address}/solves`, {
        method: 'POST',
        headers: { Origin: origin },
        body: JSON.stringify({ format: 1, solves }),
      })
    ).status;
  const stored = () => JSON.parse(readFileSync(join(folder, `${id}.json`), 'utf8')).events.length;

  it('keeps the longest version of each solve', async () => {
    expect(await post([{ id, events: [1, 2] }])).toBe(200);
    expect(await post([{ id, events: [1] }])).toBe(200);
    expect(stored()).toBe(2);
    expect(await post([{ id, events: [1, 2, 3] }])).toBe(200);
    expect(stored()).toBe(3);
  });

  it('refuses other websites, and names that lead elsewhere', async () => {
    expect(await post([{ id, events: [1, 2, 3, 4] }], 'https://example.com')).toBe(403);
    expect(await post([{ id: '../../elsewhere', events: [] }])).toBe(400);
    expect(readdirSync(folder)).toEqual([`${id}.json`]);
    expect(stored()).toBe(3);
  });
});

describe('a folder of solves', () => {
  it('can hold files from the app next to single solves, with some in both', () => {
    const folder = mkdtempSync(join(tmpdir(), 'solves-'));
    const solve = (id: string, startedAt: number, events: number) => ({
      id,
      startedAt,
      events: Array.from({ length: events }, () => ({ at: 0, type: 'undo' })),
    });
    const write = (name: string, content: unknown) =>
      writeFileSync(join(folder, name), JSON.stringify(content));
    write('a.json', solve('a', 2, 3));
    write('first.json', { format: 1, solves: [solve('a', 2, 5), solve('b', 1, 1)] });
    write('later.json', { format: 1, solves: [solve('a', 2, 4), solve('c', 3, 1)] });
    const found = readSolves(folder).map(({ id, events }) => [id, events.length]);
    expect(found).toEqual([['b', 1], ['a', 5], ['c', 1]]);
    rmSync(folder, { recursive: true });
  });
});
