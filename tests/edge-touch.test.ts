import { describe, expect, it } from 'vitest';
import { edgesOnTrail, findEdge, followTrail, type Trail } from '../src/board/edge-touch';
import { edgesOfCell } from '../src/puzzles/edges';

const size = 5;
const point = (x: number, y: number) => y * (size + 1) + x;
/** The edge to the right of a grid point, and the one down from it. */
const right = (x: number, y: number) => y * size + x;
const down = (x: number, y: number) => size * (size + 1) + point(x, y);

const anywhere = () => true;
const nowhere = () => false;
type Place = readonly [x: number, y: number];

/** The edges that a touch is about after it moved through some places. */
function drag(places: readonly Place[], isLine: (edge: number) => boolean = nowhere): number[] {
  const [start, ...others] = places.map(([x, y]) => ({ x, y }));
  const edge = findEdge(size, start!, anywhere);
  const touch: Trail = { start: start!, last: start!, edge, points: [] };
  return edgesOnTrail(
    size,
    others.reduce((trail, to) => followTrail(size, trail, to, isLine), touch),
  );
}

describe('findEdge', () => {
  it('takes a touch to the nearest edge, also from outside the board', () => {
    const cell = 2 * size + 2;
    const [above, after, below, before] = edgesOfCell(size, cell);
    const touch = (x: number, y: number) => findEdge(size, { x: 2 + x, y: 2 + y }, anywhere);
    expect([touch(0.5, 0.2), touch(0.8, 0.5), touch(0.5, 0.7), touch(0.1, 0.4)]).toEqual([
      above, after, below, before,
    ]);
    expect(findEdge(size, { x: 1.5, y: -0.3 }, anywhere)).toBe(right(1, 0));
    expect(findEdge(size, { x: 5.3, y: 4.4 }, anywhere)).toBe(down(5, 4));
    expect(findEdge(size, { x: -1, y: 2.5 }, anywhere)).toBeNull();
    expect(touch(0.5, 0.5)).toBeNull();
  });

  it('gives the room of edges that never change to the others', () => {
    const place = { x: 2.5, y: 2.1 };
    expect(findEdge(size, place, anywhere)).toBe(right(2, 2));
    expect(findEdge(size, { x: 2.4, y: 2.1 }, (edge) => edge !== right(2, 2))).toBe(down(2, 2));
    // Nothing is close enough.
    expect(findEdge(size, place, (edge) => edge === right(2, 3))).toBeNull();
  });

  it('stays with the edge of a quick second tap that lands a bit off', () => {
    const place = { x: 2.2, y: 2.3 };
    expect(findEdge(size, place, anywhere)).toBe(down(2, 2));
    expect(findEdge(size, place, anywhere, right(2, 2))).toBe(right(2, 2));
    expect(findEdge(size, { x: 2.1, y: 2.5 }, anywhere, right(2, 2))).toBe(down(2, 2));
  });
});

describe('dragging', () => {
  it('stays with the first edge until the finger has clearly moved', () => {
    expect(drag([[1.5, 2.1]])).toEqual([right(1, 2)]);
    expect(drag([[1.5, 2.1], [1.7, 2.3]])).toEqual([right(1, 2)]);
  });

  it('follows the grid from point to point, although the finger strays', () => {
    const wanted = [right(1, 2), right(2, 2), right(3, 2)];
    expect(drag([[1.1, 2], [2, 2.3], [3, 1.6], [4, 2.2]])).toEqual(wanted);
    // One jump, as in a fast swipe.
    expect(drag([[1.1, 2], [3.9, 2.1]])).toEqual(wanted);
  });

  it('starts at a grid point when it is near one, whichever edge is nearest', () => {
    expect(drag([[1.9, 2], [3, 2]])).toEqual([right(2, 2)]);
    expect(drag([[1.9, 2], [2, 3]])).toEqual([down(2, 2)]);
  });

  it('starts with the touched edge when it goes along it, and beside it when it leaves', () => {
    expect(drag([[1.6, 2], [3, 2]])).toEqual([right(1, 2), right(2, 2)]);
    expect(drag([[1.4, 2], [0, 2]])).toEqual([right(1, 2), right(0, 2)]);
    expect(drag([[1.6, 2], [1.7, 3]])).toEqual([down(2, 2)]);
  });

  it('turns corners, also when they are cut', () => {
    const wanted = [right(1, 1), right(2, 1), down(3, 1), down(3, 2)];
    expect(drag([[1, 1], [3, 1], [3, 3]])).toEqual(wanted);
    expect(drag([[1, 1], [2.6, 1.1], [2.9, 1.5], [3, 3]])).toEqual(wanted);
  });

  it('takes edges off again on the way back', () => {
    expect(drag([[1, 1], [4, 1], [2, 1]])).toEqual([right(1, 1)]);
    expect(drag([[1, 1], [2, 1], [2, 2], [2, 1], [3, 1]])).toEqual([right(1, 1), right(2, 1)]);
    expect(drag([[1, 1], [3, 1], [1, 1]])).toEqual([]);
  });

  it('can start in the middle of a cell, where a tap does nothing', () => {
    expect(drag([[1.45, 1.45]])).toEqual([]);
    expect(drag([[1.45, 1.45], [1.5, 1.6]])).toEqual([]);
    expect(drag([[1.45, 1.45], [2, 1.2]])).toEqual([right(1, 1)]);
  });

  it('draws along the outside when the finger is beside the board', () => {
    expect(drag([[3, 0], [6, -0.4], [6, 2]])).toEqual([
      right(3, 0), right(4, 0), down(5, 0), down(5, 1),
    ]);
  });

  it('goes on from the end of a line, instead of changing its last edge', () => {
    const line = new Set([right(0, 2), right(1, 2)]);
    const isLine = (edge: number) => line.has(edge);
    const onwards: Place[] = [[1.6, 2], [3, 2]];
    expect(drag(onwards, isLine)).toEqual([right(2, 2)]);
    // Not in the middle of a line, nor back along it.
    line.add(down(2, 2));
    expect(drag(onwards, isLine)).toEqual([right(1, 2), right(2, 2)]);
    expect(drag([[1.4, 2], [0, 2]], isLine)).toEqual([right(1, 2), right(0, 2)]);
  });
});
