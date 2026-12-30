import { describe, expect, it } from 'vitest';
import {
  extendStroke,
  filling,
  markAfterTap,
  markOfStroke,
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
    const empty = { cells: [], mark: markOfStroke(marks, start, by) };
    return extendStroke(marks, empty, start, [start, ...passed], by);
  };

  it('draws more of what it starts on', () => {
    expect(draw('....', 0, [1, 2], rules)).toEqual({ cells: [0, 1, 2], mark: 'filled' });
    expect(draw('....', 0, [1, 2], crossing)).toEqual({ cells: [0, 1, 2], mark: 'cross' });
    expect(draw('x...', 0, [1, 2], rules)).toEqual({ cells: [1, 2], mark: 'cross' });
    expect(draw('#...', 0, [1, 2], crossing)).toEqual({ cells: [1, 2], mark: 'filled' });
  });

  it('only changes empty cells, and each of them once', () => {
    expect(draw('.x#..', 0, [1, 2, 3, 0, 3], rules).cells).toEqual([0, 3]);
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
});

it('returns the same state when nothing changes', () => {
  const state = filling.initialState({ size: 2, solution: [] });
  expect(filling.applyMove({ size: 2, solution: [] }, state, { cells: [], mark: 'filled' })).toBe(state);
});
