import { describe, expect, it } from 'vitest';
import {
  canRedo,
  canUndo,
  createGame,
  currentState,
  formatTime,
  play,
  redo,
  restartGame,
  undo,
  type Game,
} from '../src/game/game';
import { readGame } from '../src/game/store';
import { parks, type ParksMove, type ParksPuzzle, type ParksState } from '../src/puzzles/parks';

const puzzle = parks.generate('easy-6-k1', 'game');
const start = createGame(parks, 'easy-6-k1', 'game', puzzle);
const marksOf = (game: Game) => (currentState(parks, game) as ParksState).marks;
const cross = (...cells: number[]): ParksMove => ({ cells, mark: 'cross' });
const other = puzzle.regions.findIndex((_, cell) => !puzzle.solution.includes(cell));

describe('a game', () => {
  it('undoes every move back to the start, and redoes them', () => {
    const played = [cross(0, 1, 2), cross(5), { cells: [1], mark: 'empty' }].reduce(
      (game, move) => play(parks, game, move),
      start,
    );
    expect(played.position).toBe(3);
    const undone = undo(undo(undo(played)));
    expect(marksOf(undone)).toEqual(marksOf(start));
    expect(canUndo(undone)).toBe(false);
    expect(undo(undone)).toBe(undone);
    expect(marksOf(redo(redo(redo(undone))))).toEqual(marksOf(played));
  });

  it('drops undone moves once another is made', () => {
    const game = play(parks, undo(play(parks, start, cross(0))), cross(1));
    expect(game.moves).toHaveLength(1);
    expect(canRedo(game)).toBe(false);
  });

  it('ignores moves that change nothing, keeping what can be redone', () => {
    const undone = undo(play(parks, start, cross(0)));
    expect(play(parks, undone, { cells: [3], mark: 'empty' })).toBe(undone);
  });

  it('finishes when solved, and then stays as it is', () => {
    const { solution } = puzzle as ParksPuzzle;
    const almost = play(parks, start, { cells: solution.slice(1), mark: 'piece' });
    expect(almost.completed).toBe(false);
    const done = play(parks, almost, { cells: solution.slice(0, 1), mark: 'piece' });
    expect(done.completed).toBe(true);
    expect(play(parks, done, cross(other))).toBe(done);
    expect(undo(done)).toBe(done);
  });

  it('takes back a move together with one that joined it', () => {
    const piece = { cells: [0], mark: 'piece' } as const;
    const first = play(parks, start, cross(1));
    const joined = play(parks, play(parks, first, cross(0)), piece, true);
    expect(joined.moves).toEqual([cross(1), piece]);
    expect(marksOf(undo(joined))).toEqual(marksOf(first));
    // Together they may come to nothing.
    const nothing = play(parks, joined, { cells: [0], mark: 'empty' }, true);
    expect(nothing.moves).toEqual(first.moves);
    // After undoing there is nothing to join.
    const undone = undo(play(parks, first, cross(0)));
    expect(play(parks, undone, piece, true).moves).toEqual([cross(1), piece]);
    expect(play(parks, start, piece, true).moves).toEqual([piece]);
  });

  it('takes back everything that was filled in at once', () => {
    const filled = play(parks, play(parks, start, cross(1)), [cross(2), { cells: [0], mark: 'piece' }]);
    expect(marksOf(filled).slice(0, 3)).toEqual(['piece', 'cross', 'cross']);
    expect(marksOf(undo(filled)).slice(0, 3)).toEqual(['empty', 'cross', 'empty']);
    expect(marksOf(redo(undo(filled)))).toEqual(marksOf(filled));
    expect(play(parks, filled, [cross(1), cross(2)])).toBe(filled);
  });

  it('can start again, also from a position that undo never goes behind', () => {
    const { solution } = puzzle as ParksPuzzle;
    const done = play(parks, start, { cells: solution, mark: 'piece' });
    const again = restartGame(parks, done);
    expect(again).toMatchObject({ completed: false, elapsedMs: 0, seed: 'game' });
    expect(marksOf(again)).toEqual(marksOf(start));

    const partway = restartGame(parks, done, [cross(other), { cells: [solution[0]!], mark: 'piece' }]);
    expect(marksOf(partway)[other]).toBe('cross');
    expect(marksOf(partway)[solution[0]!]).toBe('piece');
    expect(canUndo(partway)).toBe(false);
    const played = play(parks, partway, { cells: solution.slice(1), mark: 'piece' });
    expect(played.completed).toBe(true);
    const cleared = play(parks, partway, { cells: solution, mark: 'empty' });
    expect(marksOf(undo(cleared))).toEqual(marksOf(partway));
  });

  it('survives being stored', () => {
    const game = play(parks, start, cross(4));
    expect(readGame(JSON.parse(JSON.stringify(game)))).toEqual(game);
    expect(readGame(undefined)).toBeNull();
    expect(readGame({ version: 99 })).toBeNull();
  });
});

describe('formatTime', () => {
  it('shows minutes and seconds, and hours when needed', () => {
    expect(formatTime(0)).toBe('0:00');
    expect(formatTime(247_900)).toBe('4:07');
    expect(formatTime(3_729_000)).toBe('1:02:09');
  });
});
