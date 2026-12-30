import { findLinkTowards, isHorizontal, type Direction } from '../links';
import { findInTheWay } from '../play';
import type { BridgesPuzzle, BridgesState } from '../types';

/** The size of the drawn islands, in cells. */
export const islandRadius = 0.41;

/** How far from an island a drag can start, and how far from a gap a tap can be. */
const islandReach = 0.7;
const gapReach = 0.65;
/** Anything shorter is a tap. */
const shortestDrag = 0.4;

/** A place on the board, in cells from the top left corner. */
export interface Point {
  x: number;
  y: number;
}

/** The island that a touch starts from, or null if none is close enough. */
export function findIsland({ size, islands }: BridgesPuzzle, point: Point): number | null {
  const nearest = islands
    .map(({ cell }) => ({ cell, distance: distanceToCell(size, cell, point) }))
    .reduce((a, b) => (b.distance < a.distance ? b : a));
  return nearest.distance <= islandReach ? nearest.cell : null;
}

/**
 * The link that a touch is about. A drag from an island goes to the next one in that
 * direction, however far it gets. Anything else is about the gap that it started in.
 */
export function findTouched(
  puzzle: BridgesPuzzle,
  state: BridgesState,
  start: Point,
  end: Point,
): number | null {
  const [right, down] = [end.x - start.x, end.y - start.y];
  const isDrag = Math.max(Math.abs(right), Math.abs(down)) >= shortestDrag;
  if (!isDrag) return findGap(puzzle, state, start);

  const isAcross = Math.abs(right) > Math.abs(down);
  const across: Direction = right > 0 ? 'right' : 'left';
  const along: Direction = down > 0 ? 'down' : 'up';
  const island = findIsland(puzzle, start);
  if (island !== null) return findLinkTowards(puzzle, island, isAcross ? across : along);
  const gap = findGap(puzzle, state, start);
  const isAlong = gap !== null && isHorizontal(puzzle.size, puzzle.links[gap]!) === isAcross;
  return isAlong ? gap : null;
}

/** The link that a tap is about: the nearest one, or null if it is on an island or too far off. */
export function findGap(puzzle: BridgesPuzzle, state: BridgesState, point: Point): number | null {
  const { size, islands, links } = puzzle;
  if (islands.some(({ cell }) => distanceToCell(size, cell, point) < islandRadius)) return null;
  const near = links.flatMap((_, link) => {
    const distance = distanceToGap(puzzle, link, point);
    if (distance > gapReach) return [];
    // Where two cross, the one with bridges comes first, and one that they block last.
    const bias = state.bridges[link]! > 0 ? -0.25 : findInTheWay(puzzle, state, link).length;
    return [{ link, distance: distance + bias }];
  });
  near.sort((a, b) => a.distance - b.distance);
  return near[0]?.link ?? null;
}

/** The gap that the keyboard changes from this cell. */
export function findGapAt(puzzle: BridgesPuzzle, state: BridgesState, cell: number): number | null {
  return findGap(puzzle, state, middleOf(puzzle.size, cell));
}

export const middleOf = (size: number, cell: number): Point => ({
  x: (cell % size) + 0.5,
  y: Math.floor(cell / size) + 0.5,
});

function distanceToCell(size: number, cell: number, { x, y }: Point): number {
  const middle = middleOf(size, cell);
  return Math.hypot(x - middle.x, y - middle.y);
}

/** To the nearest part of the line between the islands that isn't under one of them. */
function distanceToGap({ size, links }: BridgesPuzzle, link: number, { x, y }: Point): number {
  const from = middleOf(size, links[link]!.from);
  const to = middleOf(size, links[link]!.to);
  const beyond = (value: number, low: number, high: number) =>
    Math.max(low - value, 0, value - high);
  return isHorizontal(size, links[link]!)
    ? Math.hypot(beyond(x, from.x + islandRadius, to.x - islandRadius), y - from.y)
    : Math.hypot(x - from.x, beyond(y, from.y + islandRadius, to.y - islandRadius));
}
