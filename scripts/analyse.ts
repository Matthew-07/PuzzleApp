/**
 * Compares the difficulty scores with recorded solves:
 *
 *     npm run analyse
 *
 * It reads every file in `data/solves/`, so files saved by the app can simply be put there.
 * Only solves of Parks in which the score wasn't shown are used. What happens after looking at
 * the steps doesn't count, because the player had help. Solves that were given up do count
 * until then.
 *
 * None of what it compares with is the truth. How hard a puzzle felt is swayed by the grade
 * it was meant to have, the time it took and the puzzles before it. Time grows with the
 * number of steps, however easy those are, and one distraction can make the longest pause.
 * So trust what several of them show, over many puzzles.
 */
import { fork } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { parks } from '../src/puzzles/parks';
import {
  placePiece,
  ruleOut,
  settle,
  startProgress,
  type Progress,
} from '../src/puzzles/parks/progress';
import { toDifficulty } from '../src/puzzles/score';
import { countOpen, findOptions, keyOf, rateStep, type Option } from '../src/puzzles/parks/score';
import type { ParksMove, ParksPuzzle, ParksState } from '../src/puzzles/parks/types';
import { nameStep } from '../src/puzzles/parks/ui/describe';
import { activeTimes, findAnswer, stateBefore } from '../src/solves/review';
import type { Solve } from '../src/solves/types';
import { matchSteps } from './match-steps';
import { readOthers, readSolves } from './solve-files';

const folder = 'data/solves';
/** Moves less than this many ms apart were probably worked out together. */
const together = 2500;

/** Time spent looking at a position, and what came of it. */
interface Pause {
  puzzle: string;
  ms: number;
  /** The easiest step there was, and what made it difficult. */
  easiest: string;
  reasons: string[];
  /** How many others were at most half a point harder. */
  others: number;
  /** The difficulty of that step alone. */
  rating: number;
  openCells: number;
  /** The steps that explain the next move most easily. Null if it takes too many. */
  taken: { names: string[]; difficulty: number } | null;
}

interface Result {
  puzzle: string;
  variant: string;
  felt: number | undefined;
  /** Whether the player looked at the steps or a hint before the end. */
  hadHelp: boolean;
  /** Until the end, or until the player had help. */
  time: number;
  longest: number;
  average: number;
  easiest: number;
  steps: number;
  pauses: Pause[];
}

function run(index: number, count: number): Promise<Result[]> {
  return new Promise((resolve, reject) => {
    let results: Result[] | undefined;
    const child = fork(process.argv[1]!, [String(index), String(count)]);
    child.on('message', (message) => (results = message as Result[]));
    child.on('exit', (code) => (results ? resolve(results) : reject(new Error(`Exit code ${code}`))));
  });
}

function usableSolves(): Solve[] {
  const others = readOthers(folder);
  return readSolves(folder).filter(
    ({ id, puzzleId, start, setup, events }) =>
      puzzleId === parks.id &&
      !others.has(id) &&
      !start.scoreShown &&
      setup.length === 0 &&
      findEnd(events) >= 0,
  );
}

const isHelp = (type: Solve['events'][number]['type']) => type === 'steps' || type === 'hint';

/** The event up to which the player worked alone, or -1 if the solve was simply left. */
function findEnd(events: Solve['events']): number {
  return events.findIndex(({ type }) => type === 'solved' || isHelp(type));
}

function analyse(solve: Solve): Result {
  const puzzle = solve.puzzle as ParksPuzzle;
  const name = `${solve.variantId} ${solve.seed}`;
  const { easiest, score } = parks.explain(puzzle);
  const pauses = findPauses(solve, puzzle, name);
  const end = findEnd(solve.events);
  return {
    puzzle: name,
    variant: solve.variantId,
    felt: findAnswer(solve.events, 'felt'),
    hadHelp: isHelp(solve.events[end]!.type),
    time: activeTimes(solve.events)[end]!,
    longest: Math.max(0, ...pauses.map(({ ms }) => ms)),
    average: parks.score(puzzle),
    easiest: toDifficulty(score.total),
    steps: easiest.length,
    pauses,
  };
}

/** The position after what the player marked and all that follows, or null after a mistake. */
function positionBefore(solve: Solve, puzzle: ParksPuzzle, event: number): Progress | null {
  const { marks } = stateBefore(parks, solve, event) as ParksState;
  const solution = new Set(puzzle.solution);
  const progress = startProgress(puzzle);
  for (const [cell, mark] of marks.entries()) {
    if (mark !== 'piece' && mark !== 'cross') continue;
    if ((mark === 'piece') !== solution.has(cell)) return null;
    if (mark === 'piece') placePiece(progress, cell);
    else ruleOut(progress, [cell]);
  }
  settle(progress);
  return progress;
}

function findPauses(solve: Solve, puzzle: ParksPuzzle, name: string): Pause[] {
  const { events } = solve;
  const times = activeTimes(events);
  const end = findEnd(events);
  const pauses: Pause[] = [];
  let position = positionBefore(solve, puzzle, 0);
  let previous = 0;
  /** Time spent on this position, and whether anything new has come of it. */
  let ms = 0;
  for (let index = 0; index < end; index++) {
    const { type } = events[index]!;
    if (type !== 'move' && type !== 'undo' && type !== 'redo') continue;
    // Outlining, or undoing that, is part of thinking about the same position.
    if (marksBefore(solve, index) === marksBefore(solve, index + 1)) continue;
    const gap = times[index]! - previous;
    // Placing a piece takes two taps, the first of which leaves a cross.
    if (isFirstTap(solve, index)) index = nextMove(solve, index);
    previous = times[index]!;
    ms = Math.max(ms, gap);
    const next = positionBefore(solve, puzzle, index + 1);
    if (position && next && keyOf(next) === keyOf(position)) continue;
    if (position && next && ms >= together) {
      const options = findOptions(position, Infinity);
      if (options.length > 0) pauses.push({ puzzle: name, ms, ...explain(position, next, options) });
    }
    position = next;
    ms = 0;
  }
  return pauses;
}

const marksBefore = (solve: Solve, event: number) =>
  (stateBefore(parks, solve, event) as ParksState).marks.join();

function nextMove({ events }: Solve, index: number): number {
  return events.findIndex(({ type }, at) => at > index && type === 'move');
}

function isFirstTap(solve: Solve, index: number): boolean {
  const moveAt = (at: number) => {
    const event = solve.events[at];
    const move = event?.type === 'move' ? (event.move as ParksMove) : null;
    return move && 'mark' in move ? move : null;
  };
  const [first, second] = [moveAt(index), moveAt(nextMove(solve, index))];
  return (
    first?.mark === 'cross' &&
    second?.mark === 'piece' &&
    first.cells.length === 1 &&
    first.cells[0] === second.cells[0]
  );
}

function explain(before: Progress, after: Progress, options: Option[]) {
  const inOrder = options.toSorted((a, b) => a.difficulty - b.difficulty);
  const easiest = inOrder[0]!;
  const match = matchSteps(before, after);
  return {
    easiest: nameStep(easiest.step),
    reasons: rateStep(before, easiest.step).map(({ reason }) => reason),
    others: inOrder.filter(({ difficulty }) => difficulty <= easiest.difficulty + 0.5).length - 1,
    rating: easiest.difficulty,
    openCells: countOpen(before),
    taken: match && { names: match.steps.map(nameStep), difficulty: match.difficulty },
  };
}

function report(results: Result[]): void {
  console.log(`${results.length} solves\n\nHow well each ranking of the puzzles agrees with`);
  console.log(row('', 'felt', 'longest pause', 'time'));
  const variants = [...new Set(results.map(({ variant }) => variant))];
  for (const variant of [null, ...variants]) {
    const own = results.filter((each) => !variant || each.variant === variant);
    if (own.length < 8) continue;
    console.log(`${variant ?? 'all'} (${own.length})`);
    const rated = own.filter(({ felt }) => felt !== undefined);
    // Nobody knows how long the others would have taken.
    const alone = own.filter(({ hadHelp }) => !hadHelp);
    for (const measure of ['average', 'easiest', 'steps'] as const) {
      const agree = (list: Result[], other: 'felt' | 'longest' | 'time') =>
        rankCorrelation(list.map((each) => each[measure]), list.map((each) => each[other]!)).toFixed(2);
      console.log(row(`  ${measure}`, agree(rated, 'felt'), agree(alone, 'longest'), agree(alone, 'time')));
    }
  }

  const pauses = results.flatMap((each) => each.pauses);
  table('Pauses, by the easiest step there was', pauses, ({ easiest }) => [easiest]);
  table('By the steps that explain the next move most easily', pauses, ({ taken }) => [
    nameMatch(taken),
  ]);
  const matched = pauses.filter(({ taken }) => taken);
  const lengths = matched.map(({ ms }) => ms);
  console.log(`\nHow well the length of ${matched.length} pauses agrees with the difficulty of`);
  console.log(row('  the easiest step', rankCorrelation(lengths, matched.map((each) => each.rating)).toFixed(2)));
  console.log(row('  what was done next', rankCorrelation(lengths, matched.map((each) => each.taken!.difficulty)).toFixed(2)));
  table('By the number of others about as easy', pauses, ({ others }) => [others > 2 ? '3 or more' : `${others}`]);
  for (const [name, isHard] of [['simple', false], ['harder', true]] as const) {
    const own = pauses.filter(({ rating }) => rating >= 1.5 === isHard);
    table(`By the number of open cells, if the easiest step was a ${name} one`, own, ({ openCells }) => {
      const from = Math.min(3, Math.floor(openCells / 15)) * 15;
      return [from === 45 ? '45 or more' : `${from} to ${from + 14}`];
    });
  }
  table('By what made the easiest step difficult', pauses, ({ reasons }) => reasons);

  // Compared with others that felt the same, so that it doesn't matter what 1 to 5 mean.
  const rated = results.filter(({ felt }) => felt !== undefined);
  const surprises = rated
    .map((each) => {
      const same = rated.filter(({ felt }) => felt === each.felt).map(({ average }) => average);
      return { ...each, by: each.average - median(same) };
    })
    .sort((a, b) => b.by - a.by);
  const show = (title: string, list: typeof surprises) => {
    console.log(`\n${title}`);
    for (const { puzzle, felt, average, easiest, time, by } of list) {
      const offset = `${by > 0 ? '+' : ''}${by.toFixed(2)}`;
      console.log(`  ${puzzle.padEnd(22)} felt ${felt}, average ${average.toFixed(2)} (${offset}), easiest ${easiest.toFixed(2)}, ${seconds(time)}`);
    }
  };
  show('Scored high for how they felt', surprises.slice(0, 6));
  show('Scored low for how they felt', surprises.slice(-6).reverse());

  console.log('\nLooked at the steps or a hint before the end');
  for (const { puzzle, felt, average, time } of results.filter(({ hadHelp }) => hadHelp)) {
    console.log(`  ${puzzle.padEnd(22)} felt ${felt ?? '-'}, average ${average.toFixed(2)}, after ${seconds(time)}`);
  }
}

/** Chains are too varied to list one by one. */
function nameMatch(taken: Pause['taken']): string {
  if (!taken) return 'more than 3 steps';
  return taken.names.length === 1 ? taken.names[0]! : `${taken.names.length} steps together`;
}

function table(title: string, pauses: Pause[], keysOf: (pause: Pause) => string[]): void {
  const groups = new Map<string, Pause[]>();
  for (const pause of pauses) {
    for (const key of keysOf(pause)) groups.set(key, [...(groups.get(key) ?? []), pause]);
  }
  console.log(`\n${title}\n${row('', 'pauses', 'puzzles', 'median', 'over 10 s')}`);
  for (const [key, own] of [...groups].sort((a, b) => b[1].length - a[1].length)) {
    const long = own.filter(({ ms }) => ms >= 10_000).length;
    const puzzles = new Set(own.map(({ puzzle }) => puzzle)).size;
    console.log(row(`  ${key}`, `${own.length}`, `${puzzles}`, seconds(median(own.map(({ ms }) => ms))), `${long}`));
  }
}

const row = (name: string, ...cells: string[]) =>
  name.padEnd(28) + cells.map((cell) => cell.padStart(14)).join('');
const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`;

function median(values: number[]): number {
  const sorted = values.toSorted((a, b) => a - b);
  const middle = sorted.length >> 1;
  return sorted.length % 2 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
}

/** Spearman's: 1 if both put the puzzles in the same order, 0 if they have nothing in common. */
function rankCorrelation(a: number[], b: number[]): number {
  const [x, y] = [ranks(a), ranks(b)];
  const mean = (a.length + 1) / 2;
  const sum = (f: (index: number) => number) => a.reduce((all, _, index) => all + f(index), 0);
  const both = sum((i) => (x[i]! - mean) * (y[i]! - mean));
  return both / Math.sqrt(sum((i) => (x[i]! - mean) ** 2) * sum((i) => (y[i]! - mean) ** 2));
}

/** Equal values share the average of their ranks. */
function ranks(values: number[]): number[] {
  return values.map((value) => {
    const below = values.filter((other) => other < value).length;
    const equal = values.filter((other) => other === value).length;
    return below + (equal + 1) / 2;
  });
}

if (process.send) {
  const [index, count] = process.argv.slice(2).map(Number) as [number, number];
  const own = usableSolves().filter((_, at) => at % count === index);
  process.send!(own.map(analyse), () => process.disconnect!());
} else {
  const count = Math.max(1, Math.min(6, availableParallelism() - 1));
  const parts = await Promise.all(Array.from({ length: count }, (_, index) => run(index, count)));
  report(parts.flat());
}
