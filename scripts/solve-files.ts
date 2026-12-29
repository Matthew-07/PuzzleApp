import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Solve, SolveExport } from '../src/solves/types';

/**
 * Every solve in a folder. Files with one solve, as `npm run solves` stores them, and files
 * saved by the app can be mixed. Of a solve that is there more than once, the longest
 * recording counts, as they only ever grow.
 */
export function readSolves(folder: string): Solve[] {
  const solves = new Map<string, Solve>();
  for (const name of readdirSync(folder).filter((each) => each.endsWith('.json'))) {
    const content = JSON.parse(readFileSync(join(folder, name), 'utf8')) as Solve | SolveExport;
    for (const solve of 'solves' in content ? content.solves : [content]) {
      const known = solves.get(solve.id);
      if (!known || solve.events.length > known.events.length) solves.set(solve.id, solve);
    }
  }
  return [...solves.values()].sort((a, b) => a.startedAt - b.startedAt);
}
