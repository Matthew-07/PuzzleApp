import { describe, expect, it } from 'vitest';
import {
  extendStroke,
  filling,
  markAfterTap,
  startStroke,
  type FillMark,
  type FillRules,
} from '../src/puzzles/filling';

/** From text, where # is filled, x is a cross and . is empty. */
const read = (text: string): FillMark[] =>
  [...text].map((each) => (each === '#' ? 'filled' : each === 'x' ? 'cross' : 'empty'));

/** Crosses out the empty cells after the first filled one, so that they depend on the marks. */
const afterFilled = (marks: readonly FillMark[]) => {
  const first = marks.indexOf('filled');
  return new Set(marks.flatMap((mark, cell) => (first >= 0 && cell > first && mark === 'empty' ? [cell] : [])));
};
const rules: FillRules = { ruledOut: () => new Set(), crossesFirst: false };
const crossing: FillRules = { ...rules, crossesFirst: true };
const automatic: FillRules = { ...rules, ruledOut: afterFilled };

describe('markAfterTap', () => {
  it('fills, crosses out and empties, or crosses out first', () => {
    const next = (text: string, by: FillRules) => markAfterTap(read(text), 0, by);
    expect([next('.', rules), next('#', rules), next('x', rules)]).toEqual(['filled', 'cross', 'empty']);
    expect([next('.', crossing), next('x', crossing), next('#', crossing)]).toEqual(['cross', 'filled', 'empty']);
  });

  it('never fills an automatic cross, also if one of the player hides it', () => {
    const both = { ...automatic, crossesFirst: true };
    expect(markAfterTap(read('#.'), 1, automatic)).toBeNull();
    expect(markAfterTap(read('#x'), 1, both)).toBe('empty');
    expect(markAfterTap(read('x#'), 0, both)).toBe('filled');
  });
});

describe('strokes', () => {
  const draw = (text: string, start: number, passed: number[], by: FillRules) => {
    const marks = read(text);
    return extendStroke(marks, startStroke(marks, start, by), start, passed, by);
  };

  it('changes the first cell like a tap, and spreads that', () => {
    expect(draw('....', 0, [1, 2], rules)).toEqual({ cells: [0, 1, 2], mark: 'filled' });
    expect(draw('#...', 0, [1, 2], rules)).toEqual({ cells: [0, 1, 2], mark: 'cross' });
    expect(draw('....', 0, [1, 2], crossing)).toEqual({ cells: [0, 1, 2], mark: 'cross' });
    expect(draw('x...', 0, [1, 2], crossing)).toEqual({ cells: [0, 1, 2], mark: 'filled' });
  });

  it('draws only on empty cells, and once on each', () => {
    expect(draw('.x#..', 0, [1, 2, 3, 0, 3], rules).cells).toEqual([0, 3]);
    expect(draw('#x#..', 0, [1, 2, 3], rules).cells).toEqual([0, 3]);
  });

  it('empties only the kind of mark it started on', () => {
    expect(draw('x#x.', 0, [1, 2, 3], rules)).toEqual({ cells: [0, 2], mark: 'empty' });
    expect(draw('#x#.', 0, [1, 2, 3], crossing)).toEqual({ cells: [0, 2], mark: 'empty' });
  });

  it('never draws on automatic crosses, also those that appear on the way', () => {
    expect(draw('....', 1, [2, 3, 0], automatic).cells).toEqual([1, 0]);
  });

  it('can start on an automatic cross to cross out others', () => {
    expect(draw('.#..', 3, [2, 1, 0], automatic)).toEqual({ cells: [0], mark: 'cross' });
  });

  it('fills only what it can reach, but crosses out anything', () => {
    const limited: FillRules = { ...rules, canReach: (_, cell) => cell !== 1 };
    expect(draw('...', 0, [1, 2], limited).cells).toEqual([0, 2]);
    expect(draw('...', 0, [1, 2], { ...limited, crossesFirst: true }).cells).toEqual([0, 1, 2]);
  });

  describe('where cells are filled one at a time', () => {
    const single: FillRules = { ...rules, fillsOne: true };

    it('crosses out instead of filling several', () => {
      expect(draw('....', 0, [1, 2], single)).toEqual({ cells: [0, 1, 2], mark: 'cross' });
      expect(draw('#...', 0, [1, 2], single)).toEqual({ cells: [0, 1, 2], mark: 'cross' });
      expect(draw('x.x.', 0, [1, 2], single)).toEqual({ cells: [0, 2], mark: 'empty' });
    });

    it('still fills the first cell if no other can be crossed out', () => {
      expect(draw('.#x.', 0, [1, 2], single)).toEqual({ cells: [0], mark: 'filled' });
      const blocked: FillRules = { ...single, ruledOut: () => new Set([1]) };
      expect(draw('...', 0, [1], blocked)).toEqual({ cells: [0], mark: 'filled' });
      expect(draw('...', 0, [1, 2], blocked)).toEqual({ cells: [0, 2], mark: 'cross' });
      expect(draw('...', 1, [2], blocked)).toEqual({ cells: [2], mark: 'cross' });
    });
  });
});

it('returns the same state when nothing changes', () => {
  const state = filling.initialState({ size: 2, solution: [] });
  expect(filling.applyMove({ size: 2, solution: [] }, state, { cells: [], mark: 'filled' })).toBe(state);
});
