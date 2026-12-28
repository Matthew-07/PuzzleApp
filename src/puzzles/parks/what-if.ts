import { describeGroup } from './grid';
import { allows, commonCells, makeStep, waysFor, type Progress, type Way } from './progress';
import type { FoundStep } from './types';

/**
 * How many rounds of forced pieces to follow. A limit on depth rather than on the number
 * of pieces means that progress elsewhere can never put a known contradiction out of reach.
 */
const maxRounds = 3;

/** What is left once some pieces are imagined. */
interface Imagined {
  pieces: number[];
  /** Ways that include all the imagined pieces in the group. */
  ways: Map<number, readonly Way[]>;
  /** A group left without room, if there is one. */
  stuck: number | null;
}

interface Forced {
  cell: number;
  group: number;
}

/**
 * Tries a piece in every open cell and follows only what a person can keep track of:
 * pieces that are forced because a group has a single way left to use a cell. Every
 * contradiction is found, and `effort` says which ideas are natural and quick to settle.
 */
export function findWhatIf(progress: Progress): FoundStep[] {
  const start: Imagined = { pieces: [], ways: new Map(), stuck: null };
  progress.needed.forEach((count, group) => {
    if (count > 0) start.ways.set(group, waysFor(progress, group));
  });
  if ([...start.ways.values()].some((ways) => ways.length === 0)) return [];

  return progress.open.flatMap((open, cell) => {
    if (!open) return [];
    const all = findContradiction(progress, start, cell);
    if (!all) return [];
    const { forced, stuck } = dropUnneeded(progress, start, cell, all);
    const options = naturalOptions(progress, start, cell, forced[0]);
    const { size } = progress.grid;
    return [
      makeStep(progress, 'whatIf', {
        effort: forced.length + unnaturalness(options),
        groups: [stuck],
        evidence: [cell],
        whatIf: {
          cell,
          options,
          forced: forced.map((piece) => ({
            cell: piece.cell,
            group: describeGroup(size, piece.group),
          })),
          contradiction: describeGroup(size, stuck),
        },
        eliminated: [cell],
      }),
    ];
  });
}

/** First guesses, to be tuned against how puzzles feel to play. */
function unnaturalness(options: number): number {
  if (options <= 2) return 0;
  if (options <= 4) return 1;
  return options <= 8 ? 2 : 3;
}

/**
 * An idea comes naturally if its cell is one of few possibilities for some group, or if
 * it leaves an already tight group with only one.
 */
function naturalOptions(
  { grid }: Progress,
  start: Imagined,
  cell: number,
  first: Forced | undefined,
): number {
  const groups = [...grid.groupsOf[cell]!, ...(first ? [first.group] : [])];
  return Math.min(...groups.map((group) => start.ways.get(group)?.length ?? Infinity));
}

function imagine(progress: Progress, before: Imagined, cell: number): Imagined {
  const { grid, needed } = progress;
  const ways: Imagined['ways'] = new Map();
  let stuck: number | null = null;
  for (const [group, current] of before.ways) {
    const isIn = grid.groupsOf[cell]!.includes(group);
    const left = current.filter((way) => {
      if (way.includes(cell)) return true;
      if (isIn) return false;
      const others = before.pieces.filter((piece) => !way.includes(piece));
      return allows(progress, cell, others.length > 0 ? [...way, ...others] : way, needed);
    });
    ways.set(group, left);
    if (left.length === 0) stuck ??= group;
  }
  return { pieces: [...before.pieces, cell], ways, stuck };
}

function forcedPieces({ ways, pieces }: Imagined): Forced[] {
  return [...ways].flatMap(([group, left]) =>
    commonCells(left).flatMap((cell) => (pieces.includes(cell) ? [] : [{ cell, group }])),
  );
}

/** All the pieces forced before some group runs out of room, or null if none does. */
function findContradiction(progress: Progress, start: Imagined, cell: number): Forced[] | null {
  let current = imagine(progress, start, cell);
  const forced: Forced[] = [];
  for (let round = 0; round < maxRounds && current.stuck === null; round++) {
    const next = forcedPieces(current);
    if (next.length === 0) return null;
    for (const piece of next) {
      if (current.pieces.includes(piece.cell)) continue;
      current = imagine(progress, current, piece.cell);
      forced.push(piece);
      if (current.stuck !== null) break;
    }
  }
  return current.stuck === null ? null : forced;
}

/** Leaves out every forced piece that the contradiction doesn't depend on. */
function dropUnneeded(
  progress: Progress,
  start: Imagined,
  cell: number,
  all: Forced[],
): { forced: Forced[]; stuck: number } {
  /** The group left without room if only these pieces are followed, if they are forced. */
  function outcome(chain: Forced[]): number | null {
    let current = imagine(progress, start, cell);
    for (const { cell: next, group } of chain) {
      if (current.stuck !== null) break;
      if (!commonCells(current.ways.get(group)!).includes(next)) return null;
      current = imagine(progress, current, next);
    }
    return current.stuck;
  }

  let forced = all;
  for (let index = all.length - 1; index >= 0; index--) {
    const shorter = forced.filter((_, other) => other !== index);
    if (outcome(shorter) !== null) forced = shorter;
  }
  return { forced, stuck: outcome(forced)! };
}
