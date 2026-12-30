/**
 * Makes the list of test puzzles, `src/samples/samples.json`: for each variant some spread
 * over the scores, and some for each kind of step. Run it after changing the scores:
 *
 *     npm run samples -- 0   # only scores the puzzles in the list again
 *     npm run samples        # also looks for others, in several minutes
 *     npm run samples -- 4   # looks at four times as many puzzles, for rare steps
 *
 * Puzzles already in the list are looked at again, so that rare ones don't get lost.
 */
import { fork } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { seedCharacters } from '../src/game/seed';
import { gradedVariants } from '../src/puzzles/parks/graded';
import { createRng } from '../src/puzzles/random';
import { describeSample, type Sample } from '../src/samples/samples';

const file = 'src/samples/samples.json';
const perKind = 8;
const perVariant = 16;

/** How many puzzles to look at. Fewer of the slow ones. */
const counts: Record<string, number> = {
  'easy-6-k1': 200,
  'easy-7-k1': 300,
  'medium-7-k1': 400,
  'medium-8-k1': 500,
  'hard-9-k1': 600,
  'hard-10-k1': 500,
  'medium-9-k2': 100,
  'hard-9-k2': 80,
  'hard-10-k2': 60,
  'expert-10-k2': 40,
};

interface Task {
  variant: string;
  seed: string;
}

if (process.send) {
  process.on('message', ({ variant, seed }: Task) => {
    process.send!(describeSample(variant, seed));
  });
} else {
  const times = Number(process.argv[2] ?? 1);
  const found = await lookAt(listTasks(times));
  const chosen = gradedVariants.flatMap(({ id }) => {
    const own = found.filter(({ variant }) => variant === id).sort(byScore);
    return times > 0 ? choose(own) : own;
  });
  writeFileSync(file, `[\n${chosen.map((sample) => `  ${JSON.stringify(sample)}`).join(',\n')}\n]\n`);
  console.log(`Looked at ${found.length} puzzles and chose ${chosen.length}.`);
}

function listTasks(times: number): Task[] {
  const known: Sample[] = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : [];
  const rng = createRng('samples');
  const pick = () => Array.from({ length: 3 }, () => rng.pick([...seedCharacters])).join('');
  const tasks = new Map<string, Task>();
  const add = (variant: string, seed: string) => tasks.set(`${variant} ${seed}`, { variant, seed });
  for (const { variant, seed } of known) add(variant, seed);
  for (const [variant, count] of Object.entries(counts)) {
    for (let index = 0; index < count * times; index++) add(variant, `${pick()}-${pick()}`);
  }
  // The slowest first, so that no process is left working on them at the end.
  return [...tasks.values()].reverse();
}

function lookAt(tasks: Task[]): Promise<Sample[]> {
  const samples: Sample[] = [];
  const processes = Array.from({ length: Math.max(1, availableParallelism() - 1) }, () => {
    const child = fork(process.argv[1]!);
    return new Promise<void>((resolve, reject) => {
      const next = () => {
        const task = tasks.shift();
        if (task) child.send(task);
        else child.disconnect();
      };
      child.on('message', (sample: Sample) => {
        samples.push(sample);
        next();
      });
      child.on('exit', (code) => (code ? reject(new Error(`Exit code ${code}`)) : resolve()));
      next();
    });
  });
  return Promise.all(processes).then(() => samples);
}

function byScore(a: Sample, b: Sample): number {
  return a.score - b.score || a.seed.localeCompare(b.seed);
}

/** From a sorted list. Prefers puzzles in which a kind of step decides the score. */
function choose(samples: Sample[]): Sample[] {
  const chosen = new Set(spread(samples, perVariant));
  for (const kind of new Set(samples.flatMap(({ steps }) => Object.keys(steps)))) {
    const deciding = spread(samples.filter(({ hardest }) => hardest === kind), perKind);
    const others = samples.filter(({ steps, hardest }) => kind in steps && hardest !== kind);
    for (const sample of deciding) chosen.add(sample);
    for (const sample of spread(others, perKind - deciding.length)) chosen.add(sample);
  }
  return samples.filter((sample) => chosen.has(sample));
}

/** Evenly spread over a sorted list, including both ends. */
function spread<T>(items: T[], count: number): T[] {
  if (items.length <= count) return items;
  if (count <= 0) return [];
  if (count === 1) return [items[Math.floor(items.length / 2)]!];
  return Array.from(
    { length: count },
    (_, index) => items[Math.round((index * (items.length - 1)) / (count - 1))]!,
  );
}
