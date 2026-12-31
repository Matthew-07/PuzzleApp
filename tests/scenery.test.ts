import { describe, expect, it } from 'vitest';
import { edgeNeighbours } from '../src/puzzles/cells';
import { islands } from '../src/puzzles/islands';
import { createScene, type Item } from '../src/puzzles/islands/ui/scenery/arrange';
import { farInland, kinds } from '../src/puzzles/islands/ui/scenery/kinds';
import { meadowPaths } from '../src/puzzles/islands/ui/scenery/meadows';

const boards = Array.from({ length: 12 }, (_, index) => islands.generate('10x10', `scenery-${index}`));

/** The edges and middle of what a thing covers on the ground. */
const footOf = ({ kind, x, y }: Item) => {
  const { box, depth } = kinds[kind];
  return [box.left, 0, box.right].flatMap((dx) =>
    [box.bottom, box.bottom - depth].map((dy) => ({ x: x + dx, y: y + dy })),
  );
};
const groupOf = ({ kind }: Item) => kinds[kind].group;

/** Every area of the boards, with the island that belongs there. */
const places = boards.flatMap(({ size, areas, solution }) => {
  const scene = createScene(size, areas);
  return [...new Set(areas)].map((area) => ({
    size,
    areas,
    scene,
    island: solution.filter((cell) => areas[cell] === area),
  }));
});

describe('createScene', () => {
  it('keeps everything on the island it belongs to, and clear of the number', () => {
    for (const { size, areas, scene, island } of places) {
      const label = areas.indexOf(areas[island[0]!]!);
      for (const item of scene((cell) => island.includes(cell))) {
        for (const { x, y } of footOf(item)) {
          expect(island).toContain(Math.floor(y) * size + Math.floor(x));
          const [right, down] = [x - (label % size), y - Math.floor(label / size)];
          expect(right >= 0 && right < 0.44 && down >= 0 && down < 0.5).toBe(false);
        }
      }
    }
  });

  it('leaves no island empty, not even while it is a single cell', () => {
    for (const { scene, island } of places) {
      expect(scene((cell) => island.includes(cell))).not.toEqual([]);
      for (const only of island) expect(scene((cell) => cell === only)).not.toEqual([]);
    }
  });

  it('has sights from 4 cells on, and large ones only where an island is wide', () => {
    for (const { size, scene, island } of places) {
      const sights = scene((cell) => island.includes(cell)).filter((item) => groupOf(item) === 'sight');
      if (island.length < 4) expect(sights).toEqual([]);
      const isWide = island.some((cell) =>
        [1, size, size + 1].every((offset) => island.includes(cell + offset)),
      );
      if (!isWide) expect(sights.some(({ kind }) => kinds[kind].inland === farInland)).toBe(false);
    }
  });

  it('always shows the same on the same island, however it came about', () => {
    for (const { size, areas, solution } of boards.slice(0, 3)) {
      const isLand = (cell: number) => solution.includes(cell);
      const scene = createScene(size, areas);
      const shown = scene(isLand);
      for (const last of solution) scene((cell) => isLand(cell) && cell !== last);
      expect(scene(isLand)).toEqual(shown);
      expect(createScene(size, areas)(isLand)).toEqual(shown);
    }
  });

  it('leaves the other islands alone when one changes', () => {
    for (const { size, areas, solution } of boards.slice(0, 3)) {
      const scene = createScene(size, areas);
      const last = solution.at(-1)!;
      const elsewhere = (items: readonly Item[]) =>
        items.filter(({ x, y }) => areas[Math.floor(y) * size + Math.floor(x)] !== areas[last]);
      const without = scene((cell) => solution.includes(cell) && cell !== last);
      expect(elsewhere(scene((cell) => solution.includes(cell)))).toEqual(elsewhere(without));
    }
  });

  it('hardly takes homes and sights away while an island grows', () => {
    let added = 0;
    let lost = 0;
    for (const { size, scene, island } of places) {
      const grown = [island[0]!];
      let before = scene((cell) => grown.includes(cell));
      while (grown.length < island.length) {
        const isNext = (cell: number) =>
          !grown.includes(cell) && edgeNeighbours(size, cell).some((other) => grown.includes(other));
        grown.push(island.find(isNext)!);
        const after = scene((cell) => grown.includes(cell));
        lost += before.filter(
          (item) => ['home', 'sight'].includes(groupOf(item)) && !after.includes(item),
        ).length;
        added++;
        before = after;
      }
    }
    expect(lost / added).toBeLessThan(0.3);
  });
});

describe('meadowPaths', () => {
  it('gives closed outlines within the board, the same each time', () => {
    const { light, dark } = meadowPaths(8, 'a');
    expect(meadowPaths(8, 'a')).toEqual({ light, dark });
    expect(meadowPaths(8, 'b').light).not.toBe(light);
    for (const path of [light, dark]) {
      expect(path).toMatch(/^(M[\d. ]+(Q[\d. ]+)+z)+$/);
      for (const number of path.match(/[\d.]+/g)!) expect(Number(number)).toBeLessThanOrEqual(8);
    }
  });
});
