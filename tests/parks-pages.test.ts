import { describe, expect, it } from 'vitest';
import { parks } from '../src/puzzles/parks';
import { describePlacements, describeRating, describeStep } from '../src/puzzles/parks/ui/describe';
import { createPages } from '../src/puzzles/parks/ui/pages';
import { describePage } from '../src/puzzles/parks/ui/step-view';

// That every mark is explained once is checked for all generated puzzles, in parks-variants.ts.

const pagesOf = (variantId: string, seed: string) => {
  const puzzle = parks.generate(variantId, seed);
  return createPages(puzzle, parks.solveLogically(puzzle).steps);
};

describe('explain', () => {
  it('leaves out steps that are not needed', () => {
    // Reported by the player: a confinement that ruled out one cell was never needed.
    const puzzle = parks.generate('easy-6-k1', 'o4i273sm1gvm');
    expect(parks.explain(puzzle).shortest.map((step) => describeStep(step))).toEqual([
      'Row 1 lies entirely in the teal region, so the rest of the teal region is empty.',
    ]);
  });
});

describe('a region in one line', () => {
  it('is explained as such, not as blocking', () => {
    // Reported by the player: these were shown as blocking, which took three steps.
    const puzzle = parks.generate('easy-6-k1', '41pnxn1s002dd');
    expect(parks.explain(puzzle).easiest.map((step) => describeStep(step))).toEqual([
      'The teal region lies entirely in column 1, so the rest of column 1 is empty.',
    ]);
  });
});

describe('counting regions', () => {
  // Reported by the player: easy to see, but it was rated as harder than other counting.
  const puzzle = parks.generate('hard-10-k1', 'j43-ccx');
  const step = parks.explain(puzzle).easiest.find(({ containment }) => containment)!;

  it('comes first if a few regions fill whole rows from the edge', () => {
    expect(describeStep(step)).toBe(
      'Rows 1, 2 and 3 contain only the teal, tan and mauve regions. Both still need 3 trees, ' +
        'so the rest of the teal, tan and mauve regions is empty.',
    );
    expect(step.rating.parts.map(({ reason }) => reason)).toEqual([
      'linesInRegions',
      'moreLines',
      'jagged',
      'diminishing',
    ]);
  });
});

describe('describeRating', () => {
  it('lists everything that counts', () => {
    const parts = [
      { reason: 'blocking', value: 1 },
      { reason: 'fromLine', value: 0.5 },
    ];
    expect(describeRating({ parts, options: 1, relief: 0.3, area: 0, total: 1.2 })).toBe(
      '1 blocking + 0.5 starts from a row or column − 0.3 other options',
    );
  });
});

describe('createPages', () => {
  it('shows placements with the deduction that allows them, and the ending on one page', () => {
    // The first puzzle played on a phone, whose steps used to stop early.
    const pages = pagesOf('easy-6-k1', 'uxpky815swtcf');
    expect(pages).toHaveLength(10);
    expect(pages.slice(0, 9).every((page) => page.step)).toBe(true);
    expect(describePage(pages[2]!)).toBe(
      'All the open cells of the teal region are in column 6, so the rest of column 6 is empty. ' +
        'This leaves the purple region with only one open cell, so its tree goes there.',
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
        for (let picture = 0; picture < page.pictures!; picture++) {
          expect(describePage(page, picture)).toMatch(/^[A-Z].*\.$/);
          expect(describePage(page, picture)).not.toMatch(/undefined|NaN|null|\s\s/);
        }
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
      'That leaves the teal and brown regions with only one open cell each, so their trees go there.',
    );
    expect(describePlacements([pair], 'this')).toBe(
      'This leaves row 5 with only 2 open cells for 2 trees, so its trees go there.',
    );
    expect(describePlacements([one], 'start')).toBe(
      'At the start, the teal region has only one open cell, so its tree goes there.',
    );
  });
});
