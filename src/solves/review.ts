import { createGame, currentState, play, redo, restartGame, undo } from '../game/game';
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
    if (event.type !== 'move' || logic.isNote(event.move)) continue;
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

/** What was on the board just before this event. */
export function stateBefore(logic: AnyPuzzleLogic, solve: Solve, event: number): unknown {
  const start = createGame(logic, solve.variantId, solve.seed, solve.puzzle);
  const game = solve.events.slice(0, event).reduce((before, action) => {
    if (action.type === 'move') return play(logic, before, action.move);
    if (action.type === 'undo') return undo(before);
    return action.type === 'redo' ? redo(before) : before;
  }, restartGame(logic, start, solve.setup));
  return currentState(logic, game);
}
