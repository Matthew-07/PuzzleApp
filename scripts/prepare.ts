/**
 * Finds puzzles for every level and lists their seeds and scores in
 * `src/puzzles/parks/prepared.json`:
 *
 *     npm run levels             # adds puzzles until every variant has 200
 *     npm run levels -- 300      # or any other number
 *     npm run levels -- 200 new  # starts with empty lists, after changing the scores
 *
 * Boards are made at random and go to the level that matches their score. Puzzles with two
 * pieces per group take seconds each to score, so this can take an hour. The lists are saved
 * along the way, and running it again carries on from there.
 */
import { fork } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { randomSeed } from '../src/game/seed';
import { parks } from '../src/puzzles/parks';
import { boardFor, findVariant, scoreRanges, variants, type Board } from '../src/puzzles/parks/levels';
import { begin } from '../src/puzzles/parks/progress';
import { pruneSteps } from '../src/puzzles/parks/prune';
import { toDifficulty } from '../src/puzzles/score';
import { findEasiestRoute, rateRoute, scoreRoute } from '../src/puzzles/parks/score';
import type { ParksPuzzle } from '../src/puzzles/parks/types';
import type { PreparedList } from '../src/puzzles/prepared';

const file = 'src/puzzles/parks/prepared.json';
const saveEvery = 30_000;

interface Task {
  board: Board;
  /** The variants that still need puzzles. */
  wanted: string[];
}

interface Found {
  variant: string;
  seed: string;
  score: number;
}

if (process.send) {
  process.on('message', (task: Task) => process.send!(search(task)));
} else {
  await prepare(Number(process.argv[2] ?? 200), process.argv[3] === 'new');
}

/** Looks at boards until one fits, or for a few seconds, in case others are needed more. */
function search({ board, wanted }: Task): Found | null {
  const end = performance.now() + 5000;
  while (performance.now() < end) {
    const seed = randomSeed();
    const puzzle = boardFor(board, seed, parks.generatorVersion);
    if (!puzzle || !parks.solveLogically(puzzle).solved || !mayFit(puzzle, wanted)) continue;
    const score = Math.round(parks.score(puzzle) * 100) / 100;
    const variant = findVariant(puzzle, score)?.id;
    if (variant && wanted.includes(variant)) return { variant, seed, score };
  }
  return null;
}

/**
 * Whether the score could be one that is needed, going by the easiest route. That takes a
 * twentieth of the time. For 98% of the test puzzles it is at most 0.5 lower or 1 higher.
 */
function mayFit(puzzle: ParksPuzzle, wanted: string[]): boolean {
  const start = begin(puzzle);
  const route = findEasiestRoute(start);
  const estimate = toDifficulty(scoreRoute(rateRoute(puzzle, pruneSteps(start, route))).total);
  return variants
    .filter(({ id }) => wanted.includes(id))
    .map(({ difficulty }) => scoreRanges[difficulty])
    .some(({ from, to }) => estimate + 0.5 >= from && estimate - 1 < to);
}

async function prepare(count: number, isNew: boolean): Promise<void> {
  const known: PreparedList =
    !isNew && existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
  const list: PreparedList = Object.fromEntries(variants.map(({ id }) => [id, known[id] ?? []]));
  const isFull = (id: string) => list[id]!.length >= count;
  const timer = setInterval(() => save(list), saveEvery);

  const processes = Array.from({ length: Math.max(1, availableParallelism() - 1) }, () => {
    const child = fork(process.argv[1]!);
    return new Promise<void>((resolve, reject) => {
      const next = () => {
        const needed = variants.filter(({ id }) => !isFull(id));
        if (needed.length === 0) return child.disconnect();
        // More often for those that need more, along with others that use the same boards.
        const tickets = needed.flatMap((each) => Array(count - list[each.id]!.length).fill(each));
        const { size, k }: Board = tickets[Math.floor(Math.random() * tickets.length)];
        const wanted = needed.filter((each) => each.size === size && each.k === k);
        child.send({ board: { size, k }, wanted: wanted.map(({ id }) => id) } satisfies Task);
      };
      child.on('message', (found: Found | null) => {
        const own = found && list[found.variant]!;
        if (own && !isFull(found.variant) && !own.some(([seed]) => seed === found.seed)) {
          own.push([found.seed, found.score]);
        }
        next();
      });
      child.on('exit', (code) => (code ? reject(new Error(`Exit code ${code}`)) : resolve()));
      next();
    });
  });
  await Promise.all(processes);
  clearInterval(timer);
  save(list);
}

/** Sorted by score, one puzzle on each line. */
function save(list: PreparedList): void {
  const variantLines = Object.entries(list).map(([id, own]) => {
    const sorted = own.toSorted((a, b) => a[1] - b[1] || a[0].localeCompare(b[0]));
    return `  ${JSON.stringify(id)}: [\n${sorted.map((each) => `    ${JSON.stringify(each)}`).join(',\n')}\n  ]`;
  });
  writeFileSync(file, `{\n${variantLines.join(',\n')}\n}\n`);
  console.log(Object.entries(list).map(([id, own]) => `${id} ${own.length}`).join(', '));
}
