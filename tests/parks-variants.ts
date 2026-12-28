import { afterAll, describe, expect, it } from 'vitest';
import { nextStep, parks, type ParksPuzzle } from '../src/puzzles/parks';
import { gradePuzzle } from '../src/puzzles/parks/grade';
import { edgeNeighbours } from '../src/puzzles/parks/grid';

const requested = Number(process.env.PUZZLES_PER_VARIANT) || 0;
const perVariant = requested || 10;

export function regionSize({ size, regions }: ParksPuzzle, region: number): number {
  const cells = regions.flatMap((id, cell) => (id === region ? [cell] : []));
  const reached = new Set([cells[0]!]);
  for (const cell of reached) {
    for (const next of edgeNeighbours(size, cell)) if (regions[next] === region) reached.add(next);
  }
  expect(reached.size, 'the region is connected').toBe(cells.length);
  return cells.length;
}

/**
 * Tests every `parts`-th variant, starting from `part`. Vitest runs test files in
 * parallel, so a few small files finish sooner than one, and no variant is missed.
 */
export function testVariants(part: number, parts: number): void {
  const variants = parks.variants.filter((_, index) => index % parts === part);
  const timings: string[] = [];

  afterAll(() => {
    if (requested) console.log(['Generation time on this computer', ...timings].join('\n'));
  });

  describe.each(variants)('$id', (variant) => {
    it(`makes ${perVariant} valid puzzles`, { timeout: 120_000 }, () => {
      const times: number[] = [];
      for (let index = 0; index < perVariant; index++) {
        const start = performance.now();
        const puzzle = parks.generate(variant.id, `test-${index}`);
        times.push(performance.now() - start);

        expect(puzzle).toMatchObject({ size: variant.size, k: variant.k });
        expect(puzzle.regions).toHaveLength(variant.size ** 2);
        expect(parks.countSolutions(puzzle, 2)).toBe(1);

        const sizes = Array.from({ length: variant.size }, (_, id) => regionSize(puzzle, id));
        const giveaways = sizes.filter((size) => size === variant.k).length;
        expect(giveaways).toBeLessThanOrEqual(variant.difficulty === 'easy' ? 1 : 0);

        const result = parks.solveLogically(puzzle);
        expect(result.solved).toBe(true);
        expect(gradePuzzle(result)).toBe(variant.difficulty);

        const placed = result.steps.flatMap((step) => step.placed);
        const eliminated = result.steps.flatMap((step) => step.eliminated);
        expect(placed.sort((a, b) => a - b)).toEqual(puzzle.solution);
        expect(eliminated.some((cell) => puzzle.solution.includes(cell))).toBe(false);
        for (const step of result.steps) {
          expect(step.choices).toBeGreaterThan(0);
          expect(step.placed.length + step.eliminated.length).toBeGreaterThan(0);
        }

        // Everything has to survive postMessage and IndexedDB.
        expect(JSON.parse(JSON.stringify({ puzzle, result }))).toEqual({ puzzle, result });
      }
      times.sort((a, b) => a - b);
      const at = (part: number) => times[Math.floor((times.length - 1) * part)]!.toFixed(1);
      timings.push(`  ${variant.id}: median ${at(0.5)}, 95% ${at(0.95)}, worst ${at(1)} ms`);
    });

    it('repeats a puzzle from its seed', () => {
      const puzzle = parks.generate(variant.id, 'same');
      expect(parks.generate(variant.id, 'same')).toEqual(puzzle);
      expect(parks.generate(variant.id, 'other')).not.toEqual(puzzle);
    });

    // If this fails, seeds no longer give the puzzles they used to. When that is
    // intended, increase generatorVersion and update the snapshots with `vitest -u`.
    it(`still gives the version ${parks.generatorVersion} puzzle`, () => {
      const { size, regions, solution } = parks.generate(variant.id, 'pinned');
      const rows = Array.from({ length: size }, (_, row) =>
        regions
          .slice(row * size, (row + 1) * size)
          .map((id, column) => {
            const letter = String.fromCharCode(97 + id);
            return solution.includes(row * size + column) ? letter.toUpperCase() : letter;
          })
          .join(''),
      );
      expect(rows).toMatchSnapshot();
    });

    it('can be finished by following one hint at a time', () => {
      const puzzle = parks.generate(variant.id, 'hints');
      let state = parks.initialState(puzzle);
      for (let step = nextStep(puzzle, state); step; step = nextStep(puzzle, state)) {
        state = parks.applyMove(puzzle, state, { cells: step.placed, mark: 'piece' });
        state = parks.applyMove(puzzle, state, { cells: step.eliminated, mark: 'cross' });
      }
      expect(parks.isComplete(puzzle, state)).toBe(true);
      expect(parks.findMistakes(puzzle, state)).toEqual([]);
    });
  });
}
