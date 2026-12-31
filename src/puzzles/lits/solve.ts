import { clash, type Places } from './pieces';

/** Cells that don't belong to any area yet. Nothing can be filled there. */
export const noArea = -1;

/** A piece is compared with those of another area only if that has at most this many left. */
const mostToCompare = 6;

/** True for a filled cell, false for an empty one, and null if it isn't known. */
export type Known = boolean | null;

interface Options {
  /** Whether to use the rule that all filled cells are connected. */
  connects?: boolean;
  /** Stop as soon as this cell is known to be empty. */
  until?: number;
  /** What `placesWithin` gives for the areas, if that is known already. */
  within?: readonly (readonly number[])[];
}

/** For each area, the places where a piece lies in it completely. */
export function placesWithin({ cells, through }: Places, areas: readonly number[]): number[][] {
  const within: number[][] = Array.from({ length: Math.max(...areas) + 1 }, () => []);
  areas.forEach((area, first) => {
    if (area === noArea) return;
    for (const place of through[first]!) {
      const piece = cells[place]!;
      if (piece[0] === first && isWithin(areas, piece, area)) within[area]!.push(place);
    }
  });
  return within;
}

export const isWithin = (areas: readonly number[], piece: readonly number[], area: number) =>
  areas[piece[0]!] === area &&
  areas[piece[1]!] === area &&
  areas[piece[2]!] === area &&
  areas[piece[3]!] === area;

/**
 * Solves as much as possible by keeping a list of the places where the piece of each area can
 * still lie. Whatever this finds holds in every solution, so if no cell is left open there is
 * only one, and it takes no guessing. The steps are:
 *
 * - **One area:** its piece covers all of its filled cells and none of its empty ones, and
 *   doesn't complete a 2×2 square. A cell that is part of every piece left is filled, and one
 *   that is part of none is empty.
 * - **Two areas:** a piece can't lie where every piece left in an area beside it clashes with
 *   it, because it would touch an equal one or complete a square with it.
 * - **Connecting:** a cell is filled if the others can't be connected without it. A part of the
 *   board that is cut off is empty if some area has no room for its piece there.
 * - **Cutting off:** a piece can't lie where the rest of its area, which is empty then, would
 *   cut it off from the others.
 *
 * Returns null if the areas have no solution.
 */
export function solve(
  places: Places,
  areas: readonly number[],
  { connects = true, until, within = placesWithin(places, areas) }: Options = {},
): Known[] | null {
  const { beside, cells: cellsAt, squaresWith } = places;
  const cellCount = areas.length;
  const areaCount = Math.max(...areas) + 1;
  const known: Known[] = areas.map((area) => (area === noArea ? false : null));
  const all = Array.from({ length: areaCount }, (_, area) => area);
  const cellsOf: number[][] = all.map(() => []);
  /** The areas that share a border with each area. */
  const around: number[][] = all.map(() => []);
  areas.forEach((area, cell) => {
    if (area === noArea) return;
    cellsOf[area]!.push(cell);
    for (const next of beside[cell]!) {
      const other = areas[next]!;
      if (other !== area && other !== noArea && !around[area]!.includes(other)) around[area]!.push(other);
    }
  });
  /** The places left for the piece of each area. */
  const left: (readonly number[])[] = [...within];
  /**
   * The cells of each place as bits, where the first cell of its area is the lowest. So an area
   * can have up to 32 cells.
   */
  const bitsOf = new Int32Array(cellsAt.length);
  const orderOf = new Uint8Array(cellCount);
  for (const cells of cellsOf) cells.forEach((cell, order) => (orderOf[cell] = order));
  for (const each of within) {
    for (const place of each) {
      const piece = cellsAt[place]!;
      bitsOf[place] =
        (1 << orderOf[piece[0]!]!) |
        (1 << orderOf[piece[1]!]!) |
        (1 << orderOf[piece[2]!]!) |
        (1 << orderOf[piece[3]!]!);
    }
  }
  /** What is known to be filled and to be empty in each area, as such bits. */
  const inside = new Int32Array(areaCount);
  const outside = new Int32Array(areaCount);
  /** Areas to look at again on their own, and to compare again with those around them. */
  const toLookAt = new Uint8Array(areaCount).fill(1);
  const toCompare = new Uint8Array(areaCount).fill(1);
  /** Cells that a piece can't cover together, as they would complete a 2×2 square. */
  const banned: number[][] = all.map(() => []);
  let hasSolution = left.every((each) => each.length > 0);
  let isConnectingDone = false;

  function settle(cell: number, isFilled: boolean): void {
    const area = areas[cell]!;
    const bit = 1 << orderOf[cell]!;
    known[cell] = isFilled;
    isConnectingDone = false;
    toLookAt[area] = 1;
    if (!isFilled) {
      outside[area]! |= bit;
      return;
    }
    inside[area]! |= bit;
    for (const square of squaresWith[cell]!) {
      const rest = square.filter((each) => !known[each]);
      if (rest.length === 0) {
        hasSolution = false;
        return;
      }
      const other = areas[rest[0]!]!;
      if (other === noArea || !rest.every((each) => areas[each] === other)) continue;
      banned[other]!.push(rest.reduce((bits, each) => bits | (1 << orderOf[each]!), 0));
      toLookAt[other] = 1;
    }
  }

  /** Keeps only the places in an area that pass a test. Returns whether any didn't. */
  function keep(area: number, test: (place: number) => boolean): boolean {
    const kept = left[area]!.filter(test);
    if (kept.length === left[area]!.length) return false;
    left[area] = kept;
    toLookAt[area] = 1;
    toCompare[area] = 1;
    isConnectingDone = false;
    hasSolution &&= kept.length > 0;
    return true;
  }

  function lookAtAreas(): boolean {
    let isChanged = false;
    for (let area = 0; area < areaCount && hasSolution; area++) {
      if (!toLookAt[area]) continue;
      const [filled, empty, squareRests] = [inside[area]!, outside[area]!, banned[area]!];
      const fits = (place: number) => {
        const bits = bitsOf[place]!;
        if ((bits & filled) !== filled || bits & empty) return false;
        for (const rest of squareRests) if ((bits & rest) === rest) return false;
        return true;
      };
      if (keep(area, fits)) isChanged = true;
      toLookAt[area] = 0;
      banned[area] = [];
      let always = -1;
      let ever = 0;
      for (const place of left[area]!) {
        always &= bitsOf[place]!;
        ever |= bitsOf[place]!;
      }
      const cells = cellsOf[area]!;
      for (let order = 0; order < cells.length; order++) {
        if (known[cells[order]!] !== null) continue;
        const isFilled = ((always >> order) & 1) === 1;
        if (!isFilled && (ever >> order) & 1) continue;
        settle(cells[order]!, isFilled);
        isChanged = true;
      }
    }
    return isChanged;
  }

  function compareAreas(): boolean {
    for (let area = 0; area < areaCount; area++) {
      if (!toCompare[area]) continue;
      toCompare[area] = 0;
      const others = left[area]!;
      if (others.length > mostToCompare) continue;
      let isChanged = false;
      for (const next of around[area]!) {
        const canGoWithSome = (place: number) => others.some((other) => !clash(places, place, other));
        if (keep(next, canGoWithSome)) isChanged = true;
      }
      if (isChanged) return true;
    }
    return false;
  }

  /** Whether cells have been reached, as the number of the search that did it last. */
  const reachedBy = new Uint32Array(cellCount);
  let search = 0;
  const waiting: number[] = [];

  /** Goes everywhere from a cell, except to empty cells and those that are closed. */
  function reachFrom(start: number, isClosed: (cell: number) => boolean): void {
    search++;
    reachedBy[start] = search;
    waiting.push(start);
    while (waiting.length > 0) {
      for (const next of beside[waiting.pop()!]!) {
        if (reachedBy[next] === search || known[next] === false || isClosed(next)) continue;
        reachedBy[next] = search;
        waiting.push(next);
      }
    }
  }
  const isReached = (cell: number) => reachedBy[cell] === search;

  /** Whether everything filled has been reached, and room for each piece, leaving out one area. */
  function hasReachedAll(except = noArea): boolean {
    for (let cell = 0; cell < cellCount; cell++) {
      if (known[cell] && !isReached(cell) && areas[cell] !== except) return false;
    }
    return left.every((each, area) => area === except || each.some((place) => cellsAt[place]!.every(isReached)));
  }

  function connect(): boolean {
    if (isConnectingDone) return false;
    isConnectingDone = true;
    const seen = new Set<number>();
    let isChanged = false;
    for (let start = 0; start < cellCount; start++) {
      if (known[start] === false || seen.has(start)) continue;
      reachFrom(start, () => false);
      const isRightPart = hasReachedAll();
      for (let cell = 0; cell < cellCount; cell++) {
        if (!isReached(cell)) continue;
        seen.add(cell);
        if (isRightPart) continue;
        if (known[cell]) hasSolution = false;
        else settle(cell, false);
        isChanged = true;
      }
    }
    if (isChanged) return true;
    const filled = known.indexOf(true);
    for (const cell of findCrossings(beside, known)) {
      if (known[cell] !== null) continue;
      // Everything has to be connected to what is filled already, or else to some other cell.
      const starts = filled < 0 ? beside[cell]!.filter((next) => known[next] !== false) : [filled];
      const isNeeded = starts.every((start) => {
        reachFrom(start, (next) => next === cell);
        return !hasReachedAll();
      });
      if (!isNeeded) continue;
      settle(cell, true);
      return true;
    }
    return false;
  }

  function avoidCuttingOff(): boolean {
    for (let area = 0; area < areaCount; area++) {
      if (left[area]!.length === 1) continue;
      // Usually the others are connected without this area, and any piece beside them will do.
      const start = known.findIndex((each, cell) => each !== false && areas[cell] !== area);
      reachFrom(start, (cell) => areas[cell] === area);
      const isJoining = (place: number) => cellsAt[place]!.some((cell) => beside[cell]!.some(isReached));
      if (hasReachedAll(area) && left[area]!.every(isJoining)) continue;

      const isLinked = (place: number) => {
        const piece = cellsAt[place]!;
        reachFrom(piece[0]!, (cell) => areas[cell] === area && !piece.includes(cell));
        return hasReachedAll(area);
      };
      if (keep(area, isLinked)) return true;
    }
    return false;
  }

  while (hasSolution && (until === undefined || known[until] !== false)) {
    if (lookAtAreas() || compareAreas()) continue;
    if (!connects || !known.includes(null) || !(connect() || avoidCuttingOff())) break;
  }
  return hasSolution ? known : null;
}

/** Cells that aren't empty, and without which the others around them may not be connected. */
function findCrossings(beside: readonly number[][], known: readonly Known[]): number[] {
  /** When each cell was visited, from 1. */
  const order = new Uint16Array(known.length);
  /** The earliest cell that can be reached from what comes after each one. */
  const earliest = new Uint16Array(known.length);
  const crossings: number[] = [];
  let count = 0;
  function visit(cell: number, from: number): void {
    order[cell] = earliest[cell] = ++count;
    let branches = 0;
    let isCrossing = false;
    for (const next of beside[cell]!) {
      if (known[next] === false || next === from) continue;
      if (order[next]) {
        earliest[cell] = Math.min(earliest[cell]!, order[next]!);
        continue;
      }
      branches++;
      visit(next, cell);
      earliest[cell] = Math.min(earliest[cell]!, earliest[next]!);
      if (earliest[next]! >= order[cell]!) isCrossing = true;
    }
    if (from === noCell ? branches > 1 : isCrossing) crossings.push(cell);
  }
  known.forEach((each, cell) => {
    if (each !== false && !order[cell]) visit(cell, noCell);
  });
  return crossings;
}

const noCell = -1;
