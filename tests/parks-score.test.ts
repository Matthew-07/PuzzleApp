import { describe, expect, it } from 'vitest';
import { parks } from '../src/puzzles/parks';
import { findCounting } from '../src/puzzles/parks/counting';
import { findSimple, kindOf, rateRoute, rateStep, scoreRoute, sum } from '../src/puzzles/parks/score';
import { placePiece, ruleOut, startProgress, tidyUp } from '../src/puzzles/parks/progress';
import type { ParksStep, Technique } from '../src/puzzles/parks/types';
import type { Rated } from '../src/puzzles/types';

const step = (technique: Technique, total: number) =>
  ({ technique, groups: [{ kind: 'row', index: 0 }], rating: { parts: [], options: 0, relief: 0, total } }) as unknown as Rated<ParksStep>;
const score = (...steps: Rated<ParksStep>[]) => scoreRoute(steps).total;
const repeat = (times: number, technique: Technique, total: number) =>
  Array.from({ length: times }, () => step(technique, total));

describe('scoreRoute', () => {
  it('never lets repetition outrank a step that is a point harder', () => {
    expect(score(...repeat(3, 'blocking', 2))).toBeGreaterThan(score(step('blocking', 2)));
    expect(score(...repeat(100, 'blocking', 2))).toBeLessThan(score(step('counting', 3)));
    const varied = (['blocking', 'confinement', 'squeeze', 'counting', 'squares'] as const).flatMap(
      (technique) => repeat(20, technique, 2),
    );
    expect(score(...varied)).toBeLessThan(score(step('counting', 3)));
  });

  it('adds more for different techniques than for the same one again', () => {
    expect(score(step('blocking', 2), step('counting', 2))).toBeGreaterThan(
      score(...repeat(2, 'blocking', 2)),
    );
  });

  it('does not depend on the order, and has no jumps', () => {
    const steps = [step('blocking', 1), step('counting', 2.5), step('confinement', 1.7)];
    expect(score(...steps)).toBe(score(...steps.toReversed()));
    const nearly = [step('blocking', 1), step('counting', 2.5), step('confinement', 2.499)];
    const barely = [step('blocking', 1), step('counting', 2.5), step('confinement', 2.501)];
    expect(Math.abs(score(...nearly) - score(...barely))).toBeLessThan(0.01);
  });

  it('is zero without any steps', () => {
    expect(scoreRoute([])).toEqual({ total: 0, build: [] });
  });
});

describe('rateStep', () => {
  // A 6×6 board with an L-shaped region in the corner; the rest only fills up the board.
  const regions = Array.from({ length: 36 }, (_, cell) => Math.floor(cell / 6));
  for (const cell of [6, 12]) regions[cell] = 0;
  for (const cell of [2, 3, 4, 5]) regions[cell] = 1;
  const progress = startProgress({ size: 6, k: 1, regions });

  it('counts blocking as harder if cells are only ruled out by a shared line', () => {
    const steps = findSimple(progress).filter(
      ({ technique, groups }) =>
        technique === 'blocking' && groups[0]!.kind === 'region' && groups[0]!.index === 0,
    );
    const rate = (cell: number) =>
      sum(rateStep(progress, steps.find(({ eliminated }) => eliminated.includes(cell))!));
    // Open cells are 0, 1, 6 and 12. Cell 7 touches all of them.
    expect(rate(7)).toBe(1);
    // Cell 18 touches 12, but only shares a column with 0 and 6. It doesn't reach 1.
    expect(steps.some(({ eliminated }) => eliminated.includes(18))).toBe(false);
  });

  it('counts a region in one line as easily as simple blocking, unless it takes crosses', () => {
    const find = (from: typeof progress, index: number) =>
      findSimple(from).find(
        (each) => kindOf(each) === 'regionInLine' && each.groups[0]!.index === index,
      )!;
    // Region 2 is row 3 without its first cell.
    expect(sum(rateStep(progress, find(progress, 2)))).toBe(1);
    // Region 0 only fits in column 1 once cell 1 is crossed out.
    const crossed = startProgress({ size: 6, k: 1, regions });
    ruleOut(crossed, [1]);
    const step = find(crossed, 0);
    expect(step.isWhole).toBe(false);
    expect(sum(rateStep(crossed, step))).toBe(1.25);
  });
});

describe('counting regions', () => {
  // The first two rows contain only regions 0 and 1. The others are here to be moved around.
  const [first, second, ...rest] = ['000111', '000111', '022413', '222443', '552443', '555433'];

  /** The difficulty of counting regions 0 and 1 in the rows that contain nothing else. */
  function rate(rows: string[], crossed: number[] = []) {
    const progress = startProgress({ size: 6, k: 1, regions: [...rows.join('')].map(Number) });
    ruleOut(progress, crossed);
    const ratings = findCounting(progress, 2)
      .filter((step) => kindOf(step) === 'linesInRegions')
      .filter(({ containment }) => containment!.outer.every(({ index }) => index < 2))
      .filter(({ containment }) => containment!.outer.length === 2)
      .map((step) => sum(rateStep(progress, step)));
    expect(ratings.length).toBeGreaterThan(0);
    return Math.min(...ratings);
  }

  const atEdge = rate([first!, second!, ...rest]);

  it('is easiest in neighbouring lines from an edge, and hardest in separate ones', () => {
    const inMiddle = rate([rest[0]!, first!, second!, ...rest.slice(1)]);
    const apart = rate([first!, rest[0]!, second!, ...rest.slice(1)]);
    expect(atEdge).toBe(1.25);
    expect(rate([...rest, first!, second!])).toBe(atEdge);
    expect(inMiddle).toBeGreaterThan(atEdge);
    expect(apart).toBeGreaterThan(inMiddle);
  });

  it('hardly minds finished lines in between', () => {
    // Row 2 has a region of its own in one cell, whose piece finishes the row.
    const rows = ['000111', '222226', '000111', '022413', '222443', '555433'];
    const progress = startProgress({
      size: 6,
      k: 1,
      regions: [...rows.join('')].map((region) => Math.min(5, Number(region))),
    });
    const rateBoth = (from: typeof progress) =>
      Math.min(
        ...findCounting(from, 3)
          .filter(({ containment }) => containment?.outer[0]!.kind === 'region')
          .filter(({ containment }) => containment!.inner.map(({ index }) => index).join() === '0,2')
          .map((step) => sum(rateStep(from, step))),
      );
    const open = rateBoth(progress);
    placePiece(progress, 11);
    tidyUp(progress);
    const finished = rateBoth(progress);
    expect(finished).toBeGreaterThan(atEdge);
    expect(finished).toBeLessThan(open - 0.5);
  });

  it('gets harder with jagged borders, and with regions that come back', () => {
    const shifted = rate([first!, '001111', ...rest]);
    const moreShifted = rate([first!, '011111', ...rest]);
    const returning = rate([first!, '010111', ...rest]);
    expect(shifted).toBeGreaterThan(atEdge);
    expect(moreShifted).toBeGreaterThan(shifted);
    expect(returning).toBeGreaterThan(shifted);
  });

  it('gets harder with every other region that is only crossed out', () => {
    const one = rate(['200111', second!, ...rest], [0]);
    const two = rate(['200114', second!, ...rest], [0, 5]);
    expect(one).toBeGreaterThan(atEdge);
    expect(two).toBeGreaterThan(one);
    // Crosses that aren't in the way change nothing.
    expect(rate([first!, second!, ...rest], [1, 7])).toBe(atEdge);
  });
});

describe('rateRoute', () => {
  it('takes less off for a step the fewer others there are', () => {
    const puzzle = parks.generate('medium-8-k1', 'relief');
    for (const { rating } of rateRoute(puzzle, parks.explain(puzzle).easiest)) {
      expect(rating.total).toBeCloseTo(sum(rating.parts) - rating.relief);
      // An option about as easy takes off at least a quarter of the most, and two more.
      if (rating.options >= 1) expect(rating.relief).toBeGreaterThan(0.17);
      if (rating.options >= 2) expect(rating.relief).toBeGreaterThan(0.29);
    }
  });
});
