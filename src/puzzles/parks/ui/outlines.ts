import { columnOf, rowOf } from './drawing';

type Point = readonly [x: number, y: number];

/** How far corners are rounded. */
const radius = 0.14;

/** A path around these cells, a bit inside their edges. Separate parts each get their own loop. */
export function outlinePath(cells: ReadonlySet<number>, size: number, inset: number): string {
  return findLoops(cells, size, inset).map(roundOff).join('');
}

function findLoops(cells: ReadonlySet<number>, size: number, inset: number): Point[][] {
  const has = (row: number, column: number) =>
    row >= 0 && column >= 0 && row < size && column < size && cells.has(row * size + column);
  const keyOfPoint = (point: Point) => point.map((value) => value.toFixed(3)).join();

  // Every open side of a cell, clockwise, found again by where it starts.
  const sides = new Map<string, Point>();
  for (const cell of cells) {
    const [row, column] = [rowOf(cell, size), columnOf(cell, size)];
    // The direction outwards, which turned a quarter to the left leads to where the side starts.
    for (const [down, right] of [[-1, 0], [0, 1], [1, 0], [0, -1]] as const) {
      if (has(row + down, column + right)) continue;
      const [backDown, backRight] = [-right, down];
      /** How far the side goes: less at an outer corner, more at an inner one. */
      const reach = (alongDown: number, alongRight: number) => {
        if (!has(row + alongDown, column + alongRight)) return 0.5 - inset;
        const turns = has(row + alongDown + down, column + alongRight + right);
        return turns ? 0.5 + inset : 0.5;
      };
      const [back, ahead] = [reach(backDown, backRight), reach(-backDown, -backRight)];
      const x = column + 0.5 + right * (0.5 - inset);
      const y = row + 0.5 + down * (0.5 - inset);
      sides.set(keyOfPoint([x + backRight * back, y + backDown * back]), [
        x - backRight * ahead,
        y - backDown * ahead,
      ]);
    }
  }

  const loops: Point[][] = [];
  for (let [start] = sides.keys(); start !== undefined; [start] = sides.keys()) {
    const loop: Point[] = [];
    for (let end = sides.get(start); end; end = sides.get(start)) {
      sides.delete(start);
      loop.push(end);
      start = keyOfPoint(end);
    }
    loops.push(loop);
  }
  return loops;
}

function roundOff(loop: Point[]): string {
  const around = (index: number) => [loop.at(index - 1)!, loop[(index + 1) % loop.length]!] as const;
  const corners = loop.filter(([x, y], index) => {
    const [before, after] = around(index);
    return Math.abs((x - before[0]) * (after[1] - y) - (y - before[1]) * (after[0] - x)) > 1e-6;
  });
  const towards = (from: Point, to: Point) => {
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const part = Math.min(radius, length / 2) / length;
    return `${from[0] + (to[0] - from[0]) * part} ${from[1] + (to[1] - from[1]) * part}`;
  };
  const path = corners.map((corner, index) => {
    const before = corners.at(index - 1)!;
    const after = corners[(index + 1) % corners.length]!;
    const start = `${index ? 'L' : 'M'}${towards(corner, before)}`;
    return `${start}Q${corner.join(' ')} ${towards(corner, after)}`;
  });
  return `${path.join('')}Z`;
}

/** Lines that join separate parts, always between the two closest. Empty if it's all one. */
export function connectionPath(cells: ReadonlySet<number>, size: number, inset: number): string {
  const [first = [], ...parts] = findParts(cells, size);
  const joined = [...first];
  let path = '';
  while (parts.length > 0) {
    const pairs = parts.flatMap((part, index) =>
      part.flatMap((to) =>
        joined.map((from) => {
          const right = columnOf(to, size) - columnOf(from, size);
          const down = rowOf(to, size) - rowOf(from, size);
          return { index, from, right, down, length: Math.hypot(right, down) };
        }),
      ),
    );
    const { index, from, right, down } = pairs.reduce((a, b) => (b.length < a.length ? b : a));
    // From one outline to the other, not from the middle of the cells.
    const margin = (0.5 - inset) / Math.max(Math.abs(right), Math.abs(down));
    const x = columnOf(from, size) + 0.5;
    const y = rowOf(from, size) + 0.5;
    path += `M${x + right * margin} ${y + down * margin}`;
    path += `L${x + right * (1 - margin)} ${y + down * (1 - margin)}`;
    joined.push(...parts.splice(index, 1)[0]!);
  }
  return path;
}

/** Cells that share a side are in the same part. */
function findParts(cells: ReadonlySet<number>, size: number): number[][] {
  const left = new Set(cells);
  const parts: number[][] = [];
  for (const start of cells) {
    if (!left.delete(start)) continue;
    const part = [start];
    for (const cell of part) {
      const column = columnOf(cell, size);
      const next = [cell - size, cell + size];
      if (column > 0) next.push(cell - 1);
      if (column < size - 1) next.push(cell + 1);
      part.push(...next.filter((each) => left.delete(each)));
    }
    parts.push(part);
  }
  return parts;
}

/** How far in to draw each outline, as 0, 1 and so on, so that those sharing cells differ. */
export function findLevels(outlines: readonly ReadonlySet<number>[]): number[] {
  const levels: number[] = [];
  outlines.forEach((cells, index) => {
    const taken = levels.filter((_, other) => [...outlines[other]!].some((cell) => cells.has(cell)));
    let level = 0;
    while (taken.includes(level)) level++;
    levels[index] = level;
  });
  return levels;
}
