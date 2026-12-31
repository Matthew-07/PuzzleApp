/** Which edges of cells a touch is about. Everything is measured in cells. */
import { countEdges, edgeBetween, edgesAtPoint, placeOfEdge, pointsOfEdge } from '../puzzles/edges';
import type { Point } from './locate';

/**
 * How far from an edge a tap can be. In the middle of a cell every edge is 0.5 away, so there it
 * isn't clear which one is meant.
 */
const reach = 0.42;
/** How much closer another edge can be to a second tap before it is no longer about the first. */
const stickiness = 0.2;
/** Anything shorter is a tap. */
const shortestDrag = 0.35;
/** A drag that starts this close to a grid point starts there, and not on the nearest edge. */
const nearPoint = 0.3;
/** The same for the end of a line, so that it is easy to go on from there. */
const nearLooseEnd = 0.45;
/** How far a finger is from a grid point when the line goes on to the next one. */
const nextPoint = 0.55;
/** Pointer events can be far apart during a fast swipe, so places in between are added. */
const stride = 0.2;

/** A touch from where it started, and the way along the grid that it has taken. */
export interface Trail {
  start: Point;
  last: Point;
  /** The edge it started on, if any. That is all it is about until it becomes a drag. */
  edge: number | null;
  /** The grid points it has passed, once it is a drag. */
  points: number[];
}

/**
 * The nearest edge that can be marked, or null if none is close enough. A quick second tap stays
 * with the edge of the first, unless it is clearly meant for another.
 */
export function findEdge(
  size: number,
  point: Point,
  canMark: (edge: number) => boolean,
  lastTapped: number | null = null,
): number | null {
  let nearest: number | null = null;
  let distance = reach;
  for (let edge = 0; edge < countEdges(size); edge++) {
    if (!canMark(edge)) continue;
    const away = distanceTo(size, edge, point) - (edge === lastTapped ? stickiness : 0);
    if (away < distance) [nearest, distance] = [edge, away];
  }
  return nearest;
}

function distanceTo(size: number, edge: number, point: Point): number {
  const { x, y, isAcross } = placeOfEdge(size, edge);
  const [along, aside] = isAcross ? [point.x - x, point.y - y] : [point.y - y, point.x - x];
  return Math.hypot(Math.max(-along, 0, along - 1), aside);
}

/** The edges that a touch is about, in order. */
export function edgesOnTrail(size: number, { edge, points }: Trail): number[] {
  if (points.length === 0) return edge === null ? [] : [edge];
  return points.slice(1).map((point, index) => edgeBetween(size, points[index]!, point));
}

/**
 * Follows a touch to where it is now. It goes from grid point to grid point, so a finger can stray
 * about half a cell to either side of a line. Going back the same way takes edges off again.
 * `isLine` tells which edges have a line that this could go on from.
 */
export function followTrail(
  size: number,
  trail: Trail,
  to: Point,
  isLine: (edge: number) => boolean,
): Trail {
  const { start, last, edge } = trail;
  const points = [...trail.points];
  const strides = Math.ceil(Math.hypot(to.x - last.x, to.y - last.y) / stride);
  for (let step = 1; step <= strides; step++) {
    const finger = {
      x: last.x + ((to.x - last.x) * step) / strides,
      y: last.y + ((to.y - last.y) * step) / strides,
    };
    if (points.length === 0) points.push(...startOf(size, start, edge, finger, isLine));
    if (points.length > 0) extend(size, points, finger);
  }
  return { start, last: to, edge, points };
}

/** The first grid points of a drag, or none while it could still be a tap. */
function startOf(
  size: number,
  start: Point,
  edge: number | null,
  finger: Point,
  isLine: (edge: number) => boolean,
): number[] {
  const [right, down] = [finger.x - start.x, finger.y - start.y];
  if (Math.max(Math.abs(right), Math.abs(down)) < shortestDrag) return [];
  const isAcross = Math.abs(right) > Math.abs(down);
  const isForwards = isAcross ? right > 0 : down > 0;

  const [x, y] = [nearestLine(size, start.x), nearestLine(size, start.y)];
  const point = y * (size + 1) + x;
  const away = Math.hypot(start.x - x, start.y - y);
  if (edge === null || away < nearPoint) return [point];

  const [first, second] = pointsOfEdge(size, edge);
  if (placeOfEdge(size, edge).isAcross !== isAcross) return [point];
  // On a line, near its end, and moving away from it: that goes on from the end.
  const ahead = isForwards ? second : first;
  const isLooseEnd = edgesAtPoint(size, point).filter(isLine).length === 1;
  const goesOn = isLine(edge) && point === ahead && isLooseEnd;
  if (goesOn && away < nearLooseEnd) return [point];
  return isForwards ? [first, second] : [second, first];
}

const nearestLine = (size: number, value: number): number =>
  Math.max(0, Math.min(size, Math.round(value)));

/** Adds grid points until the finger is near the last one, or takes them off if it went back. */
function extend(size: number, points: number[], finger: Point): void {
  // Beside the board it still draws along its outside.
  const x = Math.max(0, Math.min(size, finger.x));
  const y = Math.max(0, Math.min(size, finger.y));
  for (;;) {
    const point = points.at(-1)!;
    const right = x - (point % (size + 1));
    const down = y - Math.floor(point / (size + 1));
    if (Math.max(Math.abs(right), Math.abs(down)) < nextPoint) return;
    const next =
      Math.abs(right) >= Math.abs(down)
        ? point + Math.sign(right)
        : point + Math.sign(down) * (size + 1);
    if (next === points.at(-2)) points.pop();
    else points.push(next);
  }
}
