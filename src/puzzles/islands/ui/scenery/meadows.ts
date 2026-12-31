import { createRng } from '../../../random';

/** How far apart the points are that the outlines go through, in cells. */
const step = 0.2;
/** How far apart hills and hollows are, in cells. */
const spread = 1.15;

/**
 * Patches of different grass across the whole board, like the lines of equal height on a map.
 * They don't depend on the islands, which only show the part that is on them.
 */
export function meadowPaths(size: number, seed: string): { light: string; dark: string } {
  const rng = createRng(`meadows/${seed}`);
  const large = createHeights(size, spread, () => rng.int(1000) / 1000);
  const small = createHeights(size, spread / 2.3, () => rng.int(1000) / 1000);
  const height = (x: number, y: number) => 0.72 * large(x, y) + 0.28 * small(x, y);
  return {
    light: outline(size, (x, y) => height(x, y) - 0.6),
    dark: outline(size, (x, y) => 0.4 - height(x, y)),
  };
}

/** Smooth heights from 0 to 1, going through random ones at regular points. */
function createHeights(size: number, distance: number, random: () => number) {
  const count = Math.ceil(size / distance) + 2;
  const points = Array.from({ length: count * count }, random);
  const ease = (part: number) => part * part * (3 - 2 * part);
  return (x: number, y: number): number => {
    const [column, row] = [Math.floor(x / distance), Math.floor(y / distance)];
    const [right, down] = [ease(x / distance - column), ease(y / distance - row)];
    const at = (r: number, c: number) => points[(row + r) * count + column + c]!;
    const top = at(0, 0) * (1 - right) + at(0, 1) * right;
    const bottom = at(1, 0) * (1 - right) + at(1, 1) * right;
    return top * (1 - down) + bottom * down;
  };
}

/** Rounded outlines around everywhere that `height` is above zero. */
function outline(size: number, height: (x: number, y: number) => number): string {
  const count = Math.round(size / step);
  // The outermost points are always outside, so that every outline is closed.
  const heights = Array.from({ length: (count + 1) ** 2 }, (_, index) => {
    const [column, row] = [index % (count + 1), Math.floor(index / (count + 1))];
    const isEdge = column === 0 || row === 0 || column === count || row === count;
    return isEdge ? -0.1 : height(column * step, row * step);
  });

  /** From where an outline enters a square to where it leaves it, by the sides of squares. */
  const links = new Map<string, string>();
  const points = new Map<string, { x: number; y: number }>();
  for (let row = 0; row < count; row++) {
    for (let column = 0; column < count; column++) {
      const corners = [
        { x: column, y: row },
        { x: column + 1, y: row },
        { x: column + 1, y: row + 1 },
        { x: column, y: row + 1 },
      ].map(({ x, y }) => ({ x, y, height: heights[y * (count + 1) + x]! }));
      // Goes around the square, and notes where that leads out of the patch or back in.
      const crossings = corners.flatMap((from, index) => {
        const to = corners[(index + 1) % 4]!;
        if (from.height > 0 === to.height > 0) return [];
        const id = `${from.x + to.x},${from.y + to.y}`;
        const part = from.height / (from.height - to.height);
        points.set(id, {
          x: (from.x + (to.x - from.x) * part) * step,
          y: (from.y + (to.y - from.y) * part) * step,
        });
        return [{ id, leaves: from.height > 0 }];
      });
      crossings.forEach(({ id, leaves }, index) => {
        if (leaves) links.set(id, crossings[(index + 1) % crossings.length]!.id);
      });
    }
  }

  const middle = (a: string, b: string) => {
    const [from, to] = [points.get(a)!, points.get(b)!];
    return `${((from.x + to.x) / 2).toFixed(2)} ${((from.y + to.y) / 2).toFixed(2)}`;
  };
  let path = '';
  while (links.size > 0) {
    const loop = [links.keys().next().value!];
    for (const id of loop) {
      const next = links.get(id);
      links.delete(id);
      if (next !== undefined && next !== loop[0]) loop.push(next);
    }
    path += `M${middle(loop.at(-1)!, loop[0]!)}`;
    loop.forEach((id, index) => {
      const { x, y } = points.get(id)!;
      path += `Q${x.toFixed(2)} ${y.toFixed(2)} ${middle(id, loop[(index + 1) % loop.length]!)}`;
    });
    path += 'z';
  }
  return path;
}
