import { cellsOfEdge, edgesOfCell, type EdgeMove } from '../edges';
import { paint, type FillMark } from '../filling';
import type { Mistake } from '../types';
import { cellsAtDot, findOpenEdges, oppositeCell, oppositeEdge } from './dots';
import type { Dot, GalaxiesPuzzle, GalaxiesState } from './types';

type Marks = readonly FillMark[];

/** Some cells in one piece, and the dots that are on them. */
export interface Group {
  cells: number[];
  dots: number[];
}

export type Board = Pick<GalaxiesPuzzle, 'size' | 'dots'>;

/** Puts cells together where the edge between them lets them. */
function groupCells({ size, dots }: Board, joins: (edge: number) => boolean): Group[] {
  const centres = dots.map((dot) => cellsAtDot(size, dot)[0]!);
  const seen = new Set<number>();
  const groups: Group[] = [];
  for (let start = 0; start < size * size; start++) {
    if (seen.has(start)) continue;
    const cells = new Set([start]);
    for (const cell of cells) {
      for (const edge of edgesOfCell(size, cell).filter(joins)) {
        for (const next of cellsOfEdge(size, edge)) if (next !== null) cells.add(next);
      }
    }
    for (const cell of cells) seen.add(cell);
    const own = [...dots.keys()].filter((dot) => cells.has(centres[dot]!));
    groups.push({ cells: [...cells].sort((a, b) => a - b), dots: own });
  }
  return groups;
}

/** The parts of the board that the borders separate. */
export const findRegions = (board: Board, marks: Marks): Group[] =>
  groupCells(board, (edge) => marks[edge] !== 'filled');

/** The cells that crosses join, and those that are on the same dot. */
export function findJoined(board: Board, marks: Marks): Group[] {
  const atDots = new Map(
    board.dots.flatMap((dot, index) => cellsAtDot(board.size, dot).map((cell) => [cell, index])),
  );
  const isInDot = (edge: number) => {
    const [a, b] = cellsOfEdge(board.size, edge).map((cell) => atDots.get(cell ?? -1));
    return a !== undefined && a === b;
  };
  return groupCells(board, (edge) => marks[edge] === 'cross' || isInDot(edge));
}

/** The cells whose opposite isn't in the same region. */
function findUneven(size: number, dot: Dot, cells: readonly number[]): number[] {
  const all = new Set<number | null>(cells);
  return cells.filter((cell) => !all.has(oppositeCell(size, dot, cell)));
}

/** Whether a region has a single dot and looks the same upside down around it. */
export const isGalaxy = ({ size, dots }: Board, { cells, dots: own }: Group): boolean =>
  own.length === 1 && findUneven(size, dots[own[0]!]!, cells).length === 0;

/**
 * Cells that are cut off from every dot, or from the cell opposite them around the only dot they
 * have. More borders can't put that right. A region with several dots just isn't finished.
 */
export function findConflicts(puzzle: GalaxiesPuzzle, { marks }: GalaxiesState): Mistake[] {
  const cells = findRegions(puzzle, marks).flatMap(({ cells, dots: own }) => {
    if (own.length === 0) return cells;
    return own.length === 1 ? findUneven(puzzle.size, puzzle.dots[own[0]!]!, cells) : [];
  });
  return cells.sort((a, b) => a - b).map((cell) => ({ cell }));
}

/** Whether every galaxy is there, and only borders inside them are too many. */
export function hasLooseBorders(puzzle: GalaxiesPuzzle, { marks }: GalaxiesState): boolean {
  const lines = marks.filter((mark) => mark === 'filled').length;
  return (
    lines > puzzle.solution.length &&
    findRegions(puzzle, marks).every((region) => isGalaxy(puzzle, region))
  );
}

/** For each cell, the dot it is known to belong to: it is on it, or crosses join them. */
function findOwners(board: Board, marks: Marks): (number | null)[] {
  const owners = new Array<number | null>(board.size ** 2).fill(null);
  for (const { cells, dots } of findJoined(board, marks)) {
    if (dots.length === 1) for (const cell of cells) owners[cell] = dots[0]!;
  }
  return owners;
}

/**
 * Adds the opposite edges to a move, where a cell beside an edge is known to belong to a dot. Both
 * halves of a galaxy are alike, so these always have the same mark. Only those that had the same
 * one before are changed, so that nothing else the player drew is lost.
 */
export function addOpposites(puzzle: GalaxiesPuzzle, marks: Marks, move: EdgeMove): EdgeMove {
  const { size, dots } = puzzle;
  const openEdges = findOpenEdges(size, dots);
  // A cross can be what joins a cell to its dot, whether it comes or goes.
  const before = findOwners(puzzle, marks);
  const after = findOwners(puzzle, paint(marks, move.edges, move.mark));
  const edges = new Set(move.edges);
  for (const edge of edges) {
    for (const cell of cellsOfEdge(size, edge)) {
      const owner = cell === null ? null : (before[cell] ?? after[cell]!);
      const opposite = owner === null ? null : oppositeEdge(size, dots[owner]!, edge);
      if (opposite === null || !openEdges.has(opposite)) continue;
      if (marks[opposite] === marks[edge]) edges.add(opposite);
    }
  }
  return { ...move, edges: [...edges] };
}

/**
 * For each cell, the dot it must belong to as far as the marks show, without trying shapes. On top
 * of those that crosses join, these are cells that borders and the cells of other dots cut off
 * from every dot but one, and the cells opposite them.
 */
export function findCertain(board: Board, marks: Marks): (number | null)[] {
  const { size, dots } = board;
  const owners = findOwners(board, marks);
  // A part that is already wrong is pointed out, and says nothing about its cells.
  const wrong = new Set(
    findRegions(board, marks)
      .filter((region) => region.dots.length < 2 && !isGalaxy(board, region))
      .flatMap(({ cells }) => cells),
  );
  const isOpen = (edge: number) =>
    marks[edge] !== 'filled' && cellsOfEdge(size, edge).every((cell) => cell !== null);
  for (let isNew = true; isNew; ) {
    isNew = false;
    const isUnknown = (edge: number) =>
      isOpen(edge) && cellsOfEdge(size, edge).every((cell) => owners[cell!] === null);
    for (const { cells, dots: own } of groupCells(board, isUnknown)) {
      if (owners[cells[0]!] !== null || wrong.has(cells[0]!)) continue;
      const beside = cells
        .flatMap((cell) => edgesOfCell(size, cell).filter(isOpen))
        .flatMap((edge) => cellsOfEdge(size, edge).map((cell) => owners[cell!]!));
      const [dot, ...others] = new Set([...own, ...beside.filter((owner) => owner !== null)]);
      if (dot === undefined || others.length > 0) continue;
      for (const cell of cells) {
        owners[cell] = dot;
        const opposite = oppositeCell(size, dots[dot]!, cell);
        if (opposite !== null) owners[opposite] ??= dot;
      }
      isNew = true;
    }
  }
  return owners;
}

/**
 * The marks that empty edges must have, because the opposite edge of the same galaxy has one or is
 * on the outside of the board. This also finds those that follow from others here.
 */
export function findImplied(board: Board, marks: Marks): Map<number, FillMark> {
  const { size, dots } = board;
  const openEdges = findOpenEdges(size, dots);
  const implied = new Map<number, FillMark>();
  const all = marks.map((mark, edge) =>
    cellsOfEdge(size, edge).includes(null) ? 'filled' : mark,
  );
  for (let isNew = true; isNew; ) {
    isNew = false;
    const owners = findCertain(board, all);
    for (const [edge, mark] of all.entries()) {
      if (mark === 'empty') continue;
      for (const cell of cellsOfEdge(size, edge)) {
        const owner = cell === null ? null : owners[cell]!;
        if (owner === null) continue;
        const dot = dots[owner]!;
        const opposite = oppositeEdge(size, dot, edge);
        if (opposite === null || !openEdges.has(opposite) || all[opposite] !== 'empty') continue;
        // Otherwise something is wrong already.
        if (owners[oppositeCell(size, dot, cell!) ?? -1] !== owner) continue;
        implied.set(opposite, mark);
        all[opposite] = mark;
        isNew = true;
      }
    }
  }
  return implied;
}

/**
 * One of six colours for each galaxy, so that neighbours differ. In any set of galaxies one has at
 * most five neighbours, as on every map. So if those with the fewest neighbours among the rest are
 * put aside one by one, and coloured in reverse order, there is always a colour left.
 */
export function pickColours(puzzle: GalaxiesPuzzle): number[] {
  const { size, dots, solution } = puzzle;
  const borders = new Set(solution);
  const owners: number[] = [];
  for (const { cells, dots: own } of groupCells(puzzle, (edge) => !borders.has(edge))) {
    for (const cell of cells) owners[cell] = own[0]!;
  }
  const beside = dots.map(() => new Set<number>());
  for (const edge of solution) {
    const [a, b] = cellsOfEdge(size, edge).map((cell) => owners[cell!]!);
    beside[a!]!.add(b!);
    beside[b!]!.add(a!);
  }

  const rest = new Set(dots.keys());
  const order: number[] = [];
  const countRest = (dot: number) => [...beside[dot]!].filter((other) => rest.has(other)).length;
  while (rest.size > 0) {
    const next = [...rest].reduce((a, b) => (countRest(b) < countRest(a) ? b : a));
    rest.delete(next);
    order.unshift(next);
  }
  const colours: number[] = [];
  const used = [0, 0, 0, 0, 0, 0];
  for (const dot of order) {
    const taken = new Set([...beside[dot]!].map((other) => colours[other]));
    const free = [...used.keys()].filter((colour) => !taken.has(colour));
    // All of them equally often.
    const colour = free.reduce((a, b) => (used[b]! < used[a]! ? b : a));
    colours[dot] = colour;
    used[colour]!++;
  }
  return colours;
}
