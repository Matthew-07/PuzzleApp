import { describe, expect, it } from 'vitest';
import { createBoard } from '../src/puzzles/parks/generate';
import { solveLogically } from '../src/puzzles/parks/logic';
import { techniques, type ParksStep } from '../src/puzzles/parks/types';
import { describeLink, describeStep } from '../src/puzzles/parks/ui/describe';
import { createRng } from '../src/puzzles/random';

describe('describeStep', () => {
  it('explains every technique in full', () => {
    const examples = new Map<string, string>();
    // Stops as soon as every technique has come up.
    for (let index = 0; index < 60 && examples.size < techniques.length; index++) {
      const rng = createRng(`describe/${index}`);
      const puzzle = createBoard({ size: 9, k: 2, maxGiveaways: 0 }, rng);
      for (const step of puzzle ? solveLogically(puzzle).steps : []) {
        const text = describeStep(step);
        expect(text).not.toMatch(/undefined|NaN|null|\s\s|^\s|\s$/);
        expect(text).toMatch(/^[A-Z].*\.$/);
        examples.set(step.technique, text);
      }
    }
    expect([...examples.keys()].sort()).toEqual([...techniques].sort());
  });

  it('reads naturally', () => {
    const empty = {
      effort: 1, reach: null, isWhole: false, usesRoom: false, evidence: [], counts: [], containment: null, squares: [], whatIf: null,
      placed: [], eliminated: [], within: [], groups: [],
    } satisfies Omit<ParksStep, 'technique'>;
    const region = (index: number) => ({ kind: 'region' as const, index });
    const columns = [0, 1].map((index) => ({ kind: 'column' as const, index }));

    const counting: ParksStep = {
      ...empty,
      technique: 'counting',
      counts: [{
        within: columns,
        total: 4,
        known: [
          { group: region(0), min: 2, max: 2 },
          { group: region(1), min: 1, max: 2 },
          { group: region(5), min: 1, max: 1 },
          { group: region(6), min: 0, max: 1 },
        ],
        concluded: [
          { group: region(1), min: 1, max: 1 },
          { group: region(6), min: 0, max: 0 },
        ],
      }],
    };
    expect(describeStep(counting)).toBe(
      'Columns 1 and 2 still need 4 trees. There, the brown region has exactly 2, ' +
        'the teal region has at least 1 and the pink region has exactly 1. ' +
        'So the teal region has exactly 1 and the green region has none.',
    );
  });

  it('explains a what-if one link at a time', () => {
    const group = { kind: 'region' as const, index: 4 };
    const link = { group, pieces: [0], ruledOut: [1], left: [10], needs: 1, next: 10 };
    expect(describeLink(link)).toBe(
      'Suppose tree 1 is there. ' +
        'Then the purple region has only one open cell left, so tree 2 would go there.',
    );
    const later = { ...link, pieces: [0, 10], next: null };
    expect(describeLink({ ...later, left: [] })).toBe(
      'Then the purple region has no open cell left. So tree 1 can’t be there.',
    );
    expect(describeLink({ ...later, needs: 2 })).toContain('has only one open cell left for 2 trees');
    expect(describeLink({ ...later, left: [3, 4], needs: 2 })).toContain('no longer fit');
    expect(describeLink({ ...link, left: [3, 4, 10], needs: 2 })).toContain('includes tree 2');
  });
});
