import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createGame, play, undo, type Game } from '../src/game/game';
import {
  beginGame,
  continuePast,
  loadGame,
  loadHistory,
  loadPast,
  saveGame,
  startFromCode,
  type PastGame,
} from '../src/game/store';
import { findLogic } from '../src/puzzles/logic';
import { nonograms } from '../src/puzzles/nonograms';
import { parks } from '../src/puzzles/parks';
import { loadPrepared, loadScores } from '../src/puzzles/prepared';
import { formatDay, describeResult } from '../src/screens/past-text';
import { defaultSettings, saveSettings } from '../src/settings/settings';
import { openRecorder, startRecording } from '../src/solves/recorder';
import { gameFromSolve, stateBefore } from '../src/solves/review';
import type { Solve, SolveEvent } from '../src/solves/types';
import { deleteValues, getValue } from '../src/storage/db';

// The worker needs a browser.
vi.mock('../src/puzzles/worker-client', () => ({
  generate: (puzzleId: string, variantId: string, seed: string) =>
    Promise.resolve(findLogic(puzzleId).generate(variantId, seed)),
}));

const start = { source: 'new', scoreShown: false } as const;
const newGame = (seed: string) =>
  createGame(nonograms, '8x8', seed, nonograms.generate('8x8', seed));
const fill = (cell: number) => ({ cells: [cell], mark: 'filled' }) as const;
const pause = () => new Promise((resolve) => setTimeout(resolve, 3));

beforeEach(async () => {
  await deleteValues('');
});

describe('the history', () => {
  it('keeps games that make way for another, unless nothing was done in them', async () => {
    const first = await beginGame(newGame('a'), start);
    await saveGame(play(nonograms, first, fill(0)));
    await pause();
    await beginGame(newGame('untouched'), start);
    await pause();
    const last = play(nonograms, await beginGame(newGame('b'), start), fill(1));
    await saveGame(last);

    const entries = await loadHistory();
    expect(entries.map(({ game, isCurrent }) => [game.seed, isCurrent])).toEqual([
      ['b', true],
      ['a', false],
    ]);
  });

  it('gives an unfinished game back, in exchange for the current one', async () => {
    const first = play(nonograms, await beginGame(newGame('a'), start), fill(0));
    await saveGame(first);
    await pause();
    const second = play(nonograms, await beginGame(newGame('b'), start), fill(1));
    await saveGame(second);

    const past = (await loadPast('nonograms', String(first.startedAt)))!;
    expect(past).toEqual(first);
    await continuePast(past);
    expect(await loadGame('nonograms')).toEqual(first);
    const entries = await loadHistory();
    expect(entries.map(({ game }) => game)).toEqual([second, first]);
    expect(entries.map(({ isCurrent }) => isCurrent)).toEqual([false, true]);
  });

  it('starts with what was recorded before, but adds nothing twice', async () => {
    await saveSettings({ ...defaultSettings, recordSolves: true });
    const recorded: Game[] = [];
    for (const seed of ['old', 'current']) {
      const game = await startRecording(newGame(seed), start);
      const recorder = (await openRecorder(game))!;
      recorder.add({ type: 'open', session: '', build: '', screen: [0, 0] });
      recorder.add({ type: 'move', move: fill(3) });
      recorder.add({ type: 'answer', question: 'felt', answer: 2 });
      recorded.push(play(nonograms, game, fill(3)));
      await pause();
    }
    // The first was replaced without a trace, as games used to be.
    await saveGame(recorded[1]!);
    for (let time = 0; time < 2; time++) {
      const entries = await loadHistory();
      expect(entries.map(({ game }) => game.seed)).toEqual(['current', 'old']);
      expect(entries[1]!.game).toMatchObject({ ...recorded[0], elapsedMs: expect.any(Number), felt: 2 });
    }
  });
});

describe('a game from its recording', () => {
  it('has the same moves and undo steps, also where quick taps were joined', () => {
    let game = newGame('joined');
    const events: SolveEvent[] = [];
    const add = (cells: number[], mark: 'filled' | 'cross' | 'empty', joinsLast = false) => {
      game = play(nonograms, game, { cells, mark }, joinsLast);
      events.push({ at: 0, type: 'move', move: { cells, mark }, ...(joinsLast && { joinsLast }) });
    };
    add([0], 'filled');
    add([1], 'filled');
    add([1], 'cross', true);
    const crossed = game;
    add([1], 'empty', true); // Back to how it was, so that nothing is left of it.
    expect(game.moves).toHaveLength(1);
    add([2], 'filled');
    game = undo(game);
    events.push({ at: 0, type: 'undo' });

    const { variantId, seed, puzzle, generatorVersion } = game;
    const solve = {
      ...{ format: 1, id: 'x', player: '', puzzleId: 'nonograms', variantId, seed, puzzle },
      ...{ generatorVersion, setup: [], start, startedAt: 5, utcOffset: 0, events },
    } satisfies Solve;
    expect(gameFromSolve(nonograms, solve)).toMatchObject({ ...game, elapsedMs: 0, startedAt: 5 });
    const { marks } = stateBefore(nonograms, solve, 3) as { marks: string[] };
    expect(marks.slice(0, 3)).toEqual(['filled', 'cross', 'empty']);
    expect(crossed.moves).toHaveLength(2);
  });
});

describe('startFromCode', () => {
  it('takes a seed for the chosen board, or a whole line for any', async () => {
    expect(await startFromCode(nonograms, '8x8', ' K7F4XP ')).toBeNull();
    expect(await loadGame('nonograms')).toMatchObject({ variantId: '8x8', seed: 'k7f-4xp' });
    expect(await startFromCode(nonograms, '8x8', '10x10 · k7f-4xp · v1')).toBeNull();
    expect(await loadGame('nonograms')).toMatchObject({ variantId: '10x10', seed: 'k7f-4xp' });
  });

  it('finds the level that a Parks seed belongs to', async () => {
    const [seed] = (await loadPrepared('parks'))!['k1-expert-9']![0]!;
    expect(await startFromCode(parks, 'k1-hard-9', seed)).toBeNull();
    expect(await loadGame('parks')).toMatchObject({ variantId: 'k1-expert-9', seed });
    expect(await getValue('played:parks')).toEqual({ 'k1-expert-9': [seed] });
    expect(await startFromCode(parks, 'k1-hard-10', seed)).toContain('no puzzle');
  });

  it('says what is wrong and leaves the current game alone', async () => {
    await startFromCode(nonograms, '8x8', 'aaa-aaa');
    for (const text of ['8x8 · k7f-4xp · v99', 'k1-easy-6 · k7f-4xp · v1', 'constructor k7f-4xp', '·', 'a b c d']) {
      expect(await startFromCode(nonograms, '8x8', text)).toEqual(expect.any(String));
    }
    expect(await loadGame('nonograms')).toMatchObject({ seed: 'aaa-aaa' });
  });
});

describe('texts in the history', () => {
  const now = new Date(2027, 0, 1, 12);
  it('name the day', () => {
    const on = (year: number, month: number, day: number) =>
      formatDay(new Date(year, month, day, 23).getTime(), now);
    expect(on(2027, 0, 1)).toBe('Today');
    expect(on(2026, 11, 31)).toBe('Yesterday');
    expect(on(2026, 11, 29)).toMatch(/^Tuesday,? 29 December 2026$/);
  });

  it('keep the time and score back until the player has said how hard it felt', async () => {
    const [seed, score] = (await loadPrepared('parks'))!['k1-easy-6']![0]!;
    expect((await loadScores('parks'))('k1-easy-6', seed)).toBe(score);
    const game = { completed: true, elapsedMs: 61_000, solveId: 'x' } as PastGame;
    expect(describeResult(game, true, 1.23)).toBe('Solved');
    expect(describeResult({ ...game, felt: 3 }, true, 1.23)).toBe(
      'Solved in 1:01 · difficulty 1.2 · felt 3',
    );
    expect(describeResult({ ...game, completed: false }, false, 1.23)).toBe(
      'Not finished, 1:01 so far',
    );
  });
});
