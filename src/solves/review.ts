import { applyMove, createGame, currentState, type Game } from '../game/game';
import type { AnyPuzzleLogic } from '../puzzles/types';
import type { Solve, SolveEvent } from './types';

/** Moves that follow each other this fast belong together, as with several taps in a row. */
const together = 2500;

/** The time spent with the board in view up to each event, in milliseconds. */
export function activeTimes(events: readonly SolveEvent[]): number[] {
  let active = 0;
  const away = { hidden: false, paused: false, left: true };
  return events.map((event, index) => {
    const isAway = away.hidden || away.paused || away.left;
    // Without a `leave` before it, the app was closed at some unknown time.
    if (!isAway && event.type !== 'open') active += event.at - events[index - 1]!.at;
    if (event.type === 'open') Object.assign(away, { hidden: false, paused: false, left: false });
    if (event.type === 'leave') away.left = true;
    if (event.type === 'hidden' || event.type === 'visible') away.hidden = event.type === 'hidden';
    if (event.type === 'pause' || event.type === 'resume') away.paused = event.type === 'pause';
    return active;
  });
}

export interface Pause {
  /** How long the player looked at the board. */
  duration: number;
  /** Which event ended it, and the last one of those made right after it. */
  first: number;
  last: number;
}

/** The longest time without a move, before the puzzle was solved. Writing a note isn't one. */
export function findLongestPause(
  logic: AnyPuzzleLogic,
  events: readonly SolveEvent[],
): Pause | null {
  const active = activeTimes(events);
  let longest: Pause | null = null;
  let [before, previous] = [0, -1];
  for (const [index, event] of events.entries()) {
    if (event.type !== 'move' || event.isHint || logic.isNote(event.move)) continue;
    const duration = active[index]! - before;
    if (!longest || duration > longest.duration) longest = { duration, first: index, last: index };
    else if (longest.last === previous && duration < together) longest.last = index;
    [before, previous] = [active[index]!, index];
  }
  return longest;
}

interface Answers {
  felt: number;
  distracted: 'no' | 'some' | 'much';
  spotted: string;
  note: string;
}

/** The last answer to a question, if there was one. */
export function findAnswer<Question extends keyof Answers>(
  events: readonly SolveEvent[],
  question: Question,
): Answers[Question] | undefined {
  const last = events.findLast((event) => event.type === 'answer' && event.question === question);
  return last?.type === 'answer' ? (last.answer as Answers[Question]) : undefined;
}

/** The game as it was after these events of a recording, without its time. */
function replay(
  logic: AnyPuzzleLogic,
  { variantId, seed, puzzle, setup, generatorVersion }: Solve,
  events: readonly SolveEvent[],
): { game: Game; state: unknown } {
  const start = { ...createGame(logic, variantId, seed, puzzle), generatorVersion, setup };
  let moves: unknown[] = [];
  let position = 0;
  /** After each number of moves. Working them out again for every event would take too long. */
  let states = [currentState(logic, start)];
  for (const event of events) {
    if (event.type === 'undo') position = Math.max(position - 1, 0);
    if (event.type === 'redo') position = Math.min(position + 1, moves.length);
    if (event.type !== 'move') continue;
    // The same as in `play`.
    if (event.joinsLast && position > 0 && position === moves.length) {
      position -= 1;
      moves = moves.slice(0, position);
    }
    const before = states[position];
    const after = applyMove(logic, puzzle, before, event.move);
    if (after === before) continue;
    moves = [...moves.slice(0, position), event.move];
    position += 1;
    states = [...states.slice(0, position), after];
  }
  const state = states[position];
  const completed = logic.isComplete(puzzle, state);
  return { game: { ...start, moves, position, completed }, state };
}

/** What was on the board just before this event. */
export function stateBefore(logic: AnyPuzzleLogic, solve: Solve, event: number): unknown {
  return replay(logic, solve, solve.events.slice(0, event)).state;
}

/** The game that a recording was made of. */
export function gameFromSolve(logic: AnyPuzzleLogic, solve: Solve): Game {
  const { events, startedAt, id } = solve;
  // Without it this is -1, which gives the time of the last event.
  const solved = events.findIndex(({ type }) => type === 'solved');
  const felt = findAnswer(events, 'felt');
  return {
    ...replay(logic, solve, events).game,
    elapsedMs: activeTimes(events).at(solved) ?? 0,
    startedAt,
    solveId: id,
    ...(felt !== undefined && { felt }),
  };
}
