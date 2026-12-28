import { describe, expect, it } from 'vitest';
import { parks } from '../src/puzzles/parks';
import { describePlacements, describeStep } from '../src/puzzles/parks/ui/describe';
import { createPages } from '../src/puzzles/parks/ui/pages';
import { describePage } from '../src/puzzles/parks/ui/step-view';

// That every mark is explained once is checked for all generated puzzles, in parks-variants.ts.

const pagesOf = (variantId: string, seed: string) => {
  const puzzle = parks.generate(variantId, seed);
  return createPages(puzzle, parks.solveLogically(puzzle).steps);
};

describe('explain', () => {
  it('prefers the step that leads furthest, and leaves out those that are not needed', () => {
    // Reported by the player: a confinement that ruled out one cell was never needed.
    const puzzle = parks.generate('easy-6-k1', 'o4i273sm1gvm');
    expect(parks.explain(puzzle).map((step) => describeStep(step, 6))).toEqual([
      'All the open cells of row 1 are in the teal region, so the rest of the teal region is empty.',
    ]);
  });
});

describe('createPages', () => {
  it('shows placements with the deduction that allows them, and the ending on one page', () => {
    // The first puzzle played on a phone, whose steps used to stop early.
    const pages = pagesOf('easy-6-k1', 'uxpky815swtcf');
    expect(pages).toHaveLength(10);
    expect(pages.slice(0, 9).every((page) => page.step)).toBe(true);
    expect(describePage(pages[2]!, 6)).toBe(
      'All the open cells of the teal region are in column 6, so the rest of column 6 is empty. ' +
        'This leaves the purple region with only one open cell, so its piece goes there.',
    );
    const finish = pages[9]!;
    expect(finish).toMatchObject({ title: 'Finishing', step: null });
    expect(finish.rounds.map((round) => round.flatMap(({ cells }) => cells).sort())).toEqual([
      [7],
      [17, 20],
      [24],
    ]);
  });

  it('describes every page of harder puzzles in full', () => {
    for (const variant of ['easy-7-k1', 'hard-9-k1', 'hard-9-k2', 'medium-9-k2']) {
      for (const page of pagesOf(variant, 'pages')) {
        expect(describePage(page, 9)).toMatch(/^[A-Z].*\.$/);
        expect(describePage(page, 9)).not.toMatch(/undefined|NaN|null|\s\s/);
      }
    }
  });
});

describe('describePlacements', () => {
  const region = (index: number) => ({ kind: 'region' as const, index });

  it('joins groups that can be finished at the same time', () => {
    const one = { group: region(1), cells: [3] };
    const other = { group: region(0), cells: [20] };
    const pair = { group: { kind: 'row' as const, index: 4 }, cells: [30, 33] };
    expect(describePlacements([one, other], 'before')).toBe(
      'That leaves the teal and brown regions with only one open cell each, so their pieces go there.',
    );
    expect(describePlacements([pair], 'this')).toBe(
      'This leaves row 5 with only 2 open cells for 2 pieces, so its pieces go there.',
    );
    expect(describePlacements([one], 'start')).toBe(
      'At the start, the teal region has only one open cell, so its piece goes there.',
    );
  });
});
