import { describe, expect, it } from 'vitest';
import { createBoard } from '../src/puzzles/parks/generate';
import { solveLogically } from '../src/puzzles/parks/logic';
import { techniques, type ParksStep } from '../src/puzzles/parks/types';
import { describeStep } from '../src/puzzles/parks/ui/describe';
import { createRng } from '../src/puzzles/random';

describe('describeStep', () => {
  it('explains every technique in full', () => {
    const examples = new Map<string, string>();
    // Stops as soon as every technique has come up.
    for (let index = 0; index < 60 && examples.size < techniques.length; index++) {
      const rng = createRng(`describe/${index}`);
      const puzzle = createBoard({ id: '', difficulty: 'hard', size: 9, k: 2 }, rng);
      for (const step of puzzle ? solveLogically(puzzle).steps : []) {
        const text = describeStep(step, 9);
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
    expect(describeStep(counting, 8)).toBe(
      'Columns 1 and 2 still need 4 pieces. There, the brown region has exactly 2, ' +
        'the teal region has at least 1 and the pink region has exactly 1. ' +
        'So the teal region has exactly 1 and the green region has none.',
    );

    const whatIf: ParksStep = {
      ...empty,
      technique: 'whatIf',
      whatIf: {
        cell: 0,
        options: 2,
        forced: [{ cell: 10, group: columns[1]!, isPair: true }],
        payoff: { ifPiece: 1, ifEmpty: 1 },
        contradiction: region(4),
      },
    };
    expect(describeStep(whatIf, 8)).toBe(
      'Suppose the crossed cell had a piece. Then column 2 would need row 2, column 3. ' +
        'That leaves the purple region without room.',
    );
  });
});
