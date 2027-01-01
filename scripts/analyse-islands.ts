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
import { findRoute, pruneRoute, rateStep } from '../src/puzzles/islands/rate';
import { advance, settle, startProgress, type Progress } from '../src/puzzles/islands/steps';
import { nameStep } from '../src/puzzles/islands/ui/describe';
import { addUp, sum } from '../src/puzzles/score';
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
  /** The steps that lead to it, and how hard they are together. */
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
  const progress = startProgress(puzzle);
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
    let progress = start;
    const taken = steps.map((step) => {
      const difficulty = sum(rateStep(progress, step));
      progress = advance(progress, step);
      return { kind: nameStep(step), difficulty };
    });
    const place = `${solve.variantId} ${solve.seed}, event ${first}`;
    matched.push({ pause, names: taken.map(({ kind }) => kind), points: addUp(taken).total, place });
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
    puzzleId === 'islands' && !others.has(id) && events.some(({ type }) => type === 'solved'),
);

console.log('Solves, by how often they need Leaving room or Shared sizes\n');
const groups = new Map<string, { seconds: number; felt: number | undefined }[]>();
for (const solve of solves) {
  const { easiest } = islands.explain(solve.puzzle as IslandsPuzzle);
  const count = easiest.filter(({ technique }) => technique === 'room' || technique === 'pair').length;
  const key = `${solve.variantId.padEnd(12)} ${count > 2 ? '3+' : count}`;
  const seconds =
    activeTimes(solve.events)[solve.events.findIndex(({ type }) => type === 'solved')]! / 1000;
  groups.set(key, [...(groups.get(key) ?? []), { seconds, felt: findAnswer(solve.events, 'felt') }]);
}
for (const [key, each] of [...groups].sort(([a], [b]) => a.localeCompare(b))) {
  const felt = each.flatMap((solve) => solve.felt ?? []);
  const average = felt.reduce((all, one) => all + one, 0) / felt.length;
  console.log(
    `${key.padEnd(16)} ${String(each.length).padStart(3)} solves, ` +
      `median ${median(each.map(({ seconds }) => seconds)).toFixed(0)} s, felt ${average.toFixed(1)}`,
  );
}

const moves = solves.flatMap(matchMoves);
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
const hard = moves.filter(({ points, pause }) => points >= 2.3 && pause > follows);
console.log('\nHard by points but quick: is there a simpler way?\n');
for (const move of hard.sort((a, b) => a.pause - b.pause).slice(0, count)) console.log(line(move));
const easy = moves.filter(({ points }) => points < 1.7);
console.log('\nEasy by points but slow: what makes it hard to see?\n');
for (const move of easy.sort((a, b) => b.pause - a.pause).slice(0, count)) console.log(line(move));
