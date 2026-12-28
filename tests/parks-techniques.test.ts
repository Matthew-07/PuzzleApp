import { describe, expect, it } from 'vitest';
import { findCounting } from '../src/puzzles/parks/counting';
import { levels } from '../src/puzzles/parks/logic';
import {
  placePiece,
  ruleOut,
  startProgress,
  waysFor,
  type Progress,
  type RuleSet,
} from '../src/puzzles/parks/progress';
import type { Group, GroupKind } from '../src/puzzles/parks';
import { findSquares } from '../src/puzzles/parks/squares';

function board(k: number, rows: string[]): RuleSet {
  const regions = rows.flatMap((row) => [...row].map((letter) => letter.charCodeAt(0) - 97));
  return { size: rows.length, k, regions };
}
const groups = (kind: GroupKind, ...indices: number[]): Group[] =>
  indices.map((index) => ({ kind, index }));

const two = board(2, [
  'aaeeffgg',
  'aaeeffgg',
  'aaeeffgg',
  'dbdddddd',
  'bbbbhhhh',
  'bbbbhhhh',
  'cccchhhh',
  'cccchhhh',
]);
const at = (row: number, column: number) => row * 8 + column;
const [b, c, d, h] = [1, 2, 3, 7];

const allBut = (region: number, keep: number[]) =>
  two.regions.flatMap((id, cell) => (id === region && !keep.includes(cell) ? [cell] : []));

describe('counting', () => {
  it('finds that regions sharing two columns have exactly one piece each there', () => {
    // Region a is inside columns 0 and 1, so has two pieces there. The rest of b and of c
    // is a 2×2 square, so each has at least one there. That makes the four they need.
    const step = findCounting(startProgress(two), Infinity).find(
      ({ counts }) =>
        JSON.stringify(counts[0]!.within) === JSON.stringify(groups('column', 0, 1)) &&
        counts[0]!.known[0]!.group.kind === 'region',
    )!;
    expect(step.counts[0]!.total).toBe(4);
    expect(step.counts[0]!.known).toEqual([
      { group: { kind: 'region', index: 0 }, min: 2, max: 2 },
      { group: { kind: 'region', index: b }, min: 1, max: 2 },
      { group: { kind: 'region', index: c }, min: 1, max: 1 },
      { group: { kind: 'region', index: d }, min: 0, max: 1 },
    ]);
    expect(step.counts[0]!.concluded).toEqual([
      { group: { kind: 'region', index: b }, min: 1, max: 1 },
      { group: { kind: 'region', index: d }, min: 0, max: 0 },
    ]);
    expect(step.groups).toEqual(groups('region', 0, b, c));
    expect(step.eliminated).toEqual([at(3, 0)]);
  });

  it('works for rows inside columns', () => {
    const progress = startProgress(board(1, ['abbcc', 'dbbec', 'ddbee', 'dabee', 'aaace']));
    ruleOut(progress, [1, 2, 4, 6, 7, 9]); // Rows 0 and 1 are left with columns 0 and 3.
    const step = findCounting(progress, 2).find(
      (found) => JSON.stringify(found.groups) === JSON.stringify(groups('row', 0, 1)),
    )!;
    expect(step.counts[0]!.within).toEqual(groups('column', 0, 3));
    expect(step.eliminated.sort((x, y) => x - y)).toEqual([10, 13, 15, 18, 20, 23]);
  });
});

describe('room for the remaining pieces', () => {
  const square = [at(4, 4), at(4, 5), at(5, 4), at(5, 5)];

  it('places a piece when the other cells fit in a 2×2 square', () => {
    const progress = startProgress(two);
    ruleOut(progress, allBut(h, [...square, at(7, 7)]));
    const steps = levels.flatMap((find) => find(progress));
    expect(steps).toContainEqual(
      expect.objectContaining({
        technique: 'squeeze',
        groups: groups('region', h),
        placed: [at(7, 7)],
      }),
    );
  });

  it('respects how many pieces a row can still take', () => {
    const progress = startProgress(two);
    ruleOut(progress, allBut(h, [at(4, 4), at(4, 6), at(6, 5)]));
    // Groups are numbered rows, columns, then regions.
    expect(waysFor(progress, 16 + h)).toHaveLength(3);
    placePiece(progress, at(4, 0)); // Row 4 now has room for only one more.
    expect(waysFor(progress, 16 + h)).toEqual([
      [at(4, 4), at(6, 5)],
      [at(4, 6), at(6, 5)],
    ]);
  });
});

describe('blocking', () => {
  const blockingFor = (progress: Progress, group: number) =>
    levels
      .flatMap((find) => find(progress))
      .filter((step) => step.technique === 'blocking' && step.groups[0]!.index === group)
      .filter((step) => step.groups[0]!.kind === 'region')

  it('is simplest when it closes the group, and hardest when a row is partly filled', () => {
    const progress = startProgress(two);
    ruleOut(progress, allBut(h, [at(4, 4), at(4, 5), at(7, 6)]));
    // Region h needs row 7's cell and one of two in row 4. A piece above both of those
    // leaves only the cell in row 7.
    const simple = blockingFor(progress, h).find((step) => step.effort === 2)!;
    expect(simple.eliminated).toEqual([at(3, 4), at(3, 5)]);

    placePiece(progress, at(7, 0)); // Now another piece in row 7 would fill it.
    const harder = blockingFor(progress, h).filter((step) => step.effort === 3);
    expect(harder.flatMap((step) => step.eliminated)).toEqual(expect.arrayContaining([at(7, 2), at(7, 3)]));

    ruleOut(progress, [at(4, 4)]);
    placePiece(progress, at(7, 6)); // Now region h needs only the cell in row 4.
    const closing = blockingFor(progress, h).filter((step) => step.effort === 1);
    expect(closing.find((step) => step.reach === 'touching')!.eliminated).toEqual(expect.arrayContaining([at(3, 4), at(3, 5), at(3, 6)]));
  });
});

describe('squares', () => {
  const onlyInRows = (columns: number[]) => {
    const progress = startProgress(two);
    ruleOut(
      progress,
      [0, 1].flatMap((row) =>
        [0, 1, 2, 3, 4, 5, 6, 7].flatMap((x) => (columns.includes(x) ? [] : [at(row, x)])),
      ),
    );
    return findSquares(progress).find((step) => step.groups[0]!.index === 0)!;
  };

  it('has one piece in each when two rows only just fit', () => {
    const progress = startProgress(two);
    ruleOut(progress, [at(0, 0), at(0, 1)]);
    const step = findSquares(progress).find(({ groups: [first] }) => first!.index === 0)!;
    expect(step.squares).toHaveLength(4);
    expect(step.squares[0]).toEqual([at(1, 0), at(1, 1)]);
    // One of those two has a piece, and these touch both.
    expect(step.eliminated).toEqual([at(2, 0), at(2, 1)]);
  });

  it('leaves gaps between them when the open run is odd', () => {
    const step = onlyInRows([0, 1, 2, 4, 5, 6]);
    expect(step.squares.map((square) => square.map((cell) => cell % 8))).toEqual([
      [0, 0],
      [2, 2],
      [4, 4],
      [6, 6],
    ]);
    expect(step.eliminated).toEqual(expect.arrayContaining([1, 5].flatMap((x) => [at(0, x), at(1, x)])));
  });
});
