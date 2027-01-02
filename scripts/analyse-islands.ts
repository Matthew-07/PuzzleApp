/**
 * Compares recorded Islands solves with the steps that the app would take:
 *
 *     npm run analyse:islands
 *
 * For each move, it finds the easiest steps that lead to it from the position before. Moves made
 * quickly although their steps are rated as hard are the most interesting: the player may know
 * a simpler way, which the solver should learn.
 */
import { parseArgs } from 'node:util';
import { islands, type IslandsPuzzle, type IslandsState } from '../src/puzzles/islands';
import { knownSizes, ruledOutCells } from '../src/puzzles/islands/play';
import { findRoute, pruneRoute } from '../src/puzzles/islands/rate';
import { settle, startProgress, type Progress } from '../src/puzzles/islands/steps';
import { nameStep } from '../src/puzzles/islands/ui/describe';
import { activeTimes, findAnswer, stateBefore } from '../src/solves/review';
import type { Solve, SolveEvent } from '../src/solves/types';
import { readOthers, readSolves } from './solve-files';

const { values } = parseArgs({
  options: {
    folder: { type: 'string', default: 'data/solves' },
    /** How many of the quickest hard moves and the slowest easy ones to list. */
    list: { type: 'string', default: '15' },
  },
});

interface MatchedMove {
  /** Seconds without a move before this one. */
  pause: number;
  /** The steps that lead to it, and how hard they are together: a point more takes twice as long. */
  names: string[];
  points: number;
  place: string;
}

const isFilling = (event: SolveEvent) =>
  event.type === 'move' && 'cells' in (event.move as object);

/** What the player can see on the board, without anything that is wrong. */
function seenIn(puzzle: IslandsPuzzle, { marks, sizes }: IslandsState): Progress {
  const isFilled = new Set(puzzle.solution);
  const known = knownSizes(puzzle, { sizes });
  const ruledOut = ruledOutCells(puzzle, marks, known);
  // What the player wrote down is on the board as well.
  const progress = { ...startProgress(puzzle), shown: known };
  marks.forEach((mark, cell) => {
    const isCrossed = mark === 'cross' || ruledOut.has(cell);
    const seen = mark === 'filled' ? true : isCrossed ? false : null;
    if (seen === isFilled.has(cell)) progress.known[cell] = seen;
  });
  known.forEach((size, area) => {
    const right = puzzle.solution.filter((cell) => puzzle.areas[cell] === area).length;
    if (size === right) progress.sizes[area] = 1 << size;
  });
  settle(progress);
  return progress;
}

function matchMoves(solve: Solve): MatchedMove[] {
  const puzzle = solve.puzzle as IslandsPuzzle;
  const isFilled = new Set(puzzle.solution);
  const times = activeTimes(solve.events);
  const end = solve.events.findIndex(({ type }) => type === 'solved');
  const moves = solve.events.slice(0, end).flatMap((event, index) => (isFilling(event) ? [index] : []));
  const matched: MatchedMove[] = [];
  let [first, before] = [0, 0];
  moves.forEach((index, at) => {
    const event = solve.events[index] as SolveEvent & { type: 'move' };
    if (!event.joinsLast) first = index;
    // Two taps cross a cell out. What counts is the position before the first.
    const next = solve.events[moves[at + 1] ?? -1];
    if (next?.type === 'move' && next.joinsLast) return;
    const pause = (times[first]! - before) / 1000;
    before = times[index]!;
    const { cells, mark } = event.move as { cells: number[]; mark: string };
    if (mark === 'empty' || cells.some((cell) => isFilled.has(cell) !== (mark === 'filled'))) return;

    const start = seenIn(puzzle, stateBefore(islands, solve, first) as IslandsState);
    const isDone = ({ known }: Progress) => cells.every((cell) => known[cell] !== null);
    if (isDone(start)) return;
    const steps = pruneRoute(start, findRoute(start, isDone).steps, isDone);
    const points = Math.log2(steps.reduce((all, { rating }) => all + 2 ** rating.total, 0));
    const place = `${solve.variantId} ${solve.seed}, event ${first}`;
    matched.push({ pause, names: steps.map(nameStep), points, place });
  });
  return matched;
}

function median(items: readonly number[]): number {
  const sorted = [...items].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? NaN;
}

const others = readOthers(values.folder);
const solves = readSolves(values.folder).filter(
  ({ id, puzzleId, events }) =>
    puzzleId === 'islands' &&
    !others.has(id) &&
    events.some(({ type }) => type === 'solved') &&
    // Nobody knows how long they would have taken alone.
    !events.some(({ type }) => type === 'hint'),
);

const played = solves.map((solve) => {
  const end = solve.events.findIndex(({ type }) => type === 'solved');
  const moves = matchMoves(solve);
  return {
    level: `${solve.variantId} v${solve.generatorVersion}`,
    difficulty: islands.score(solve.puzzle as IslandsPuzzle),
    seconds: activeTimes(solve.events)[end]! / 1000,
    longest: Math.max(0, ...moves.map(({ pause }) => pause)),
    felt: findAnswer(solve.events, 'felt'),
    moves,
  };
});

/** The longest pause matters most, as a puzzle that only takes long isn't difficult. */
function summarize(name: string, group: typeof played): void {
  if (group.length === 0) return;
  const felt = group.flatMap((each) => each.felt ?? []);
  const average = felt.reduce((all, one) => all + one, 0) / felt.length;
  console.log(
    `${name.padEnd(16)} ${String(group.length).padStart(3)} solves, ` +
      `difficulty ${median(group.map((each) => each.difficulty)).toFixed(1)}, ` +
      `felt ${average.toFixed(1)}, ` +
      `longest pause ${median(group.map((each) => each.longest)).toFixed(0)} s, ` +
      `time ${median(group.map((each) => each.seconds)).toFixed(0)} s (medians)`,
  );
}

console.log('By level\n');
for (const level of [...new Set(played.map((each) => each.level))].sort()) {
  summarize(level, played.filter((each) => each.level === level));
}
console.log('\nBy difficulty\n');
for (let from = 0; from < 5; from += 0.5) {
  summarize(
    `${from} to ${from + 0.5}`,
    played.filter(({ difficulty }) => difficulty >= from && difficulty < from + 0.5),
  );
}

const moves = played.flatMap((each) => each.moves);
console.log(`\nPauses before ${moves.length} moves, by the only step that they take\n`);
for (const name of new Set(moves.flatMap(({ names }) => names))) {
  const pauses = moves.flatMap(({ names, pause }) =>
    names.length === 1 && names[0] === name ? [pause] : [],
  );
  if (pauses.length === 0) continue;
  console.log(
    `${name.padEnd(16)} ${String(pauses.length).padStart(5)} moves, median ${median(pauses).toFixed(1)} s`,
  );
}

const line = ({ pause, points, names, place }: MatchedMove) =>
  `${pause.toFixed(1).padStart(6)} s  ${points.toFixed(2)}  ${place}: ${names.join(', ')}`;
const count = Number(values.list);
/** Right after another move, a player often carries out what they saw before that one. */
const follows = 1;
const hard = moves.filter(({ points, pause }) => points >= 5 && pause > follows);
console.log('\nHard by points but quick: is there a simpler way?\n');
for (const move of hard.sort((a, b) => a.pause - b.pause).slice(0, count)) console.log(line(move));
const easy = moves.filter(({ points }) => points < 2.5);
console.log('\nEasy by points but slow: what makes it hard to see?\n');
for (const move of easy.sort((a, b) => b.pause - a.pause).slice(0, count)) console.log(line(move));
