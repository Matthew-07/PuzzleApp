import { describeGroup } from './grid';
import { commonCells, makeStep, waysFor, type Progress, type Way } from './progress';
import type { ParksStep } from './types';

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
export function findWhatIf(progress: Progress, maxEffort: number): ParksStep[] {
  const start = startImagining(progress);
  if (!start) return [];
  return progress.open.flatMap((open, cell) => {
    const step = open ? tryCell(progress, start, cell) : null;
    return step && step.effort <= maxEffort ? [step] : [];
  });
}

/** Tries a piece in one cell. */
export function whatIf(progress: Progress, cell: number): ParksStep | null {
  const start = startImagining(progress);
  return start && progress.open[cell] ? tryCell(progress, start, cell) : null;
}

/** Nothing imagined yet. Null if the position is already impossible. */
function startImagining(progress: Progress): Imagined | null {
  const start: Imagined = { pieces: [], ways: new Map(), stuck: null };
  progress.needed.forEach((count, group) => {
    if (count > 0) start.ways.set(group, waysFor(progress, group));
  });
  return [...start.ways.values()].some((ways) => ways.length === 0) ? null : start;
}

function tryCell(progress: Progress, start: Imagined, cell: number): ParksStep | null {
  const first = imagine(progress, start, cell);
  const { forced: all, isStuck } = follow(progress, first);
  if (!isStuck) return null;
  const { forced, stuck } = dropUnneeded(progress, first, all);
  const options = naturalOptions(progress, start, cell, forced[0]);
  const { size } = progress.grid;
  const isPair = ({ group }: Forced) => start.ways.get(group)!.length <= 2;
  const length = forced.reduce((sum, piece) => sum + (isPair(piece) ? 0.5 : 1), 0);
  const payoff = {
    ifPiece: all.length,
    ifEmpty: follow(progress, without(start, cell)).forced.length,
  };
  return makeStep(progress, 'whatIf', {
    effort: length + unnaturalness(options, Math.min(payoff.ifPiece, payoff.ifEmpty)),
    groups: [stuck],
    evidence: [cell],
    whatIf: {
      cell,
      options,
      forced: forced.map((piece) => ({
        cell: piece.cell,
        group: describeGroup(size, piece.group),
        isPair: isPair(piece),
      })),
      payoff,
      contradiction: describeGroup(size, stuck),
    },
    eliminated: [cell],
  });
}

/**
 * From 0 for an obvious idea to 4. `progress` is how many pieces follow whichever way it
 * turns out. In a pair one follows anyway, so only more than that makes it tempting.
 * These are first guesses, to be tuned against how puzzles feel to play.
 */
function unnaturalness(options: number, progress: number): number {
  const obscurity = options <= 2 ? 1 : options <= 4 ? 2 : options <= 8 ? 3 : 4;
  const temptation = progress >= 4 ? 2 : progress >= 2 ? 1 : 0;
  return Math.max(0, obscurity - temptation);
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
  const { pieces } = before;
  const groups = grid.groupsOf[cell]!;
  const row = cell * grid.cellCount;
  const touchesPiece = pieces.some((piece) => grid.touching[row + piece] === 1);
  /** How many more pieces fit in the cell's row, column and region. */
  const room = groups.map(
    (group) =>
      needed[group]! - 1 - pieces.filter((piece) => grid.groupsOf[piece]!.includes(group)).length,
  );

  /** Whether a way that doesn't use the cell can still be followed. Runs very often. */
  function isLeft(way: Way): boolean {
    for (const other of way) if (grid.touching[row + other] === 1) return false;
    for (let kind = 0; kind < 3; kind++) {
      let left = room[kind]!;
      for (const other of way) {
        if (grid.groupsOf[other]![kind] === groups[kind] && !pieces.includes(other)) left--;
      }
      if (left < 0) return false;
    }
    return true;
  }

  const ways: Imagined['ways'] = new Map();
  let stuck: number | null = null;
  for (const [group, current] of before.ways) {
    const isUsable = !touchesPiece && !groups.includes(group);
    const left = current.filter((way) => way.includes(cell) || (isUsable && isLeft(way)));
    ways.set(group, left);
    if (left.length === 0) stuck ??= group;
  }
  return { pieces: [...pieces, cell], ways, stuck };
}

/** The position if this cell is ruled out. */
function without(before: Imagined, cell: number): Imagined {
  const ways: Imagined['ways'] = new Map();
  let stuck: number | null = null;
  for (const [group, current] of before.ways) {
    const left = current.some((way) => way.includes(cell))
      ? current.filter((way) => !way.includes(cell))
      : current;
    ways.set(group, left);
    if (left.length === 0) stuck ??= group;
  }
  return { ...before, ways, stuck };
}

function forcedPieces({ ways, pieces }: Imagined): Forced[] {
  return [...ways].flatMap(([group, left]) =>
    commonCells(left).flatMap((cell) => (pieces.includes(cell) ? [] : [{ cell, group }])),
  );
}

/** Places forced pieces until there are no more, a group is stuck, or it gets too long. */
function follow(progress: Progress, start: Imagined): { forced: Forced[]; isStuck: boolean } {
  let current = start;
  const forced: Forced[] = [];
  for (let round = 0; round < maxRounds && current.stuck === null; round++) {
    const next = forcedPieces(current);
    if (next.length === 0) break;
    for (const piece of next) {
      if (current.pieces.includes(piece.cell)) continue;
      current = imagine(progress, current, piece.cell);
      forced.push(piece);
      if (current.stuck !== null) break;
    }
  }
  return { forced, isStuck: current.stuck !== null };
}

/** Leaves out every forced piece that the contradiction doesn't depend on. */
function dropUnneeded(
  progress: Progress,
  first: Imagined,
  all: Forced[],
): { forced: Forced[]; stuck: number } {
  /** The group left without room if only these pieces are followed, if they are forced. */
  function outcome(chain: Forced[]): number | null {
    let current = first;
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
