import { describe, expect, it } from 'vitest';
import { parks } from '../src/puzzles/parks';
import { findCounting } from '../src/puzzles/parks/counting';
import { sum, toDifficulty } from '../src/puzzles/score';
import {
  findOptions,
  findSimple,
  kindOf,
  rateRoute,
  rateStep,
  scoreRoute,
} from '../src/puzzles/parks/score';
import { scoreRoutes } from '../src/puzzles/parks/routes';
import { placePiece, ruleOut, startProgress, tidyUp } from '../src/puzzles/parks/progress';
import { findWhatIf } from '../src/puzzles/parks/what-if';
import type { ParksStep, Technique } from '../src/puzzles/parks/types';
import type { Rated } from '../src/puzzles/types';

const step = (technique: Technique, total: number) =>
  ({ technique, groups: [{ kind: 'row', index: 0 }], rating: { parts: [], options: 0, relief: 0, area: 0, total } }) as unknown as Rated<ParksStep>;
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

  it('counts blocking a region as harder if it relies on crosses, or on a row and a column', () => {
    // Region 0 is made larger: cells 0, 1, 2, 6 and 12.
    const larger = regions.with(2, 0);
    /** Why blocking region 0 from this cell is hard, once these cells are crossed out. */
    const block = (cell: number, crossed: number[]) => {
      const from = startProgress({ size: 6, k: 1, regions: larger });
      ruleOut(from, crossed);
      const step = findSimple(from).find(
        ({ technique, groups, eliminated }) =>
          technique === 'blocking' &&
          groups[0]!.kind === 'region' &&
          groups[0]!.index === 0 &&
          eliminated.includes(cell),
      )!;
      return rateStep(from, step).map(({ reason }) => reason);
    };
    // Cell 7 touches the whole region, so it doesn't matter that some of it is crossed out.
    expect(block(7, [1])).toEqual(['blocking']);
    // Cell 13 touches 6 and 12, but not 0.
    expect(block(13, [0, 1, 2])).toEqual(['blocking', 'pastCrosses']);
    // Cell 18 touches 12, and shares a column with 6.
    expect(block(18, [0, 1, 2])).toEqual(['blocking', 'sharedLine', 'pastCrosses']);
    // Cell 14 shares a column with 2 and a row with 12.
    expect(block(14, [0, 1, 6])).toEqual(['blocking', 'sharedLines', 'pastCrosses']);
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

describe('blocking with two pieces per group', () => {
  // A piece in row 7, column 7 leaves row 7 room for only one more. Region 2 has just one open
  // cell outside that row, which touches the others.
  const progress = startProgress(parks.generate('hard-9-k2', 'fcp-dkf'));
  ruleOut(progress, [67]);
  const steps = findSimple(progress).filter(
    ({ technique, groups }) => technique === 'blocking' && groups[0]!.kind === 'region',
  );
  const reasons = (each: ParksStep) => rateStep(progress, each).map(({ reason }) => reason);

  it('is harder if the imagined piece takes up room that is needed', () => {
    const found = steps.find(({ groups, eliminated }) => groups[0]!.index === 1 && eliminated.includes(60))!;
    expect(reasons(found)).toContain('usesRoom');
    expect(reasons(found)).not.toContain('tooClose');
  });

  it('is easier if closeness is enough', () => {
    const close = steps.filter((each) => reasons(each).includes('tooClose'));
    expect(close.length).toBeGreaterThan(0);
    for (const each of close) expect(each.usesRoom).toBe(false);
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

describe('regions in lines', () => {
  /** The difficulty of seeing that regions 0 and 1 fill the first two rows. */
  function rate(first: string, second: string): number {
    const rows = [first, second, '222433', '224433', '554433', '555443'];
    const progress = startProgress({ size: 6, k: 1, regions: [...rows.join('')].map(Number) });
    const step = findCounting(progress, 2).find(
      (each) =>
        kindOf(each) === 'regionsInLines' &&
        each.containment!.inner.map(({ index }) => index).join() === '0,1' &&
        each.containment!.outer.every(({ kind, index }) => kind === 'row' && index < 2),
    )!;
    return sum(rateStep(progress, step));
  }

  it('is easier the better the regions stand out as one block', () => {
    // Only the last column belongs to another region.
    const clean = rate('000112', '000112');
    expect(clean).toBe(1.75);
    const oneMixed = rate('000112', '002112');
    const twoMixed = rate('000122', '002112');
    expect(oneMixed).toBeGreaterThan(clean);
    expect(twoMixed).toBeGreaterThan(oneMixed);
    // The other region now lies between them.
    expect(rate('000211', '000211')).toBeGreaterThan(twoMixed);
  });
});

describe('what-ifs', () => {
  const start = startProgress(parks.generate('hard-9-k1', 'ideas'));
  tidyUp(start);
  const ideas = findWhatIf(start, Infinity);
  const reasons = (idea: ParksStep) => rateStep(start, idea).map(({ reason }) => reason);

  it('only count as unnatural if there are more than two options', () => {
    const natural = ideas.filter(({ whatIf }) => whatIf!.options <= 2);
    const others = ideas.filter(({ whatIf }) => whatIf!.options > 2);
    expect(natural.length).toBeGreaterThan(0);
    expect(others.some((idea) => reasons(idea).includes('unnatural'))).toBe(true);
    for (const idea of natural) expect(reasons(idea)).not.toContain('unnatural');
  });

  it('are left to blocking if they force nothing', () => {
    expect(ideas.some(({ whatIf }) => whatIf!.forced.length === 0)).toBe(true);
    for (const { step } of findOptions(start, Infinity)) {
      expect(step.whatIf?.forced).not.toEqual([]);
    }
  });
});

describe('rateRoute', () => {
  it('takes less off for a step the fewer others there are', () => {
    const puzzle = parks.generate('medium-8-k1', 'relief');
    for (const { rating } of rateRoute(puzzle, parks.explain(puzzle).easiest)) {
      expect(rating.total).toBeCloseTo(sum(rating.parts) - rating.relief - rating.area);
      // An option about as easy takes off at least a quarter of the most, and two more.
      if (rating.options >= 1) expect(rating.relief).toBeGreaterThan(0.17);
      if (rating.options >= 2) expect(rating.relief).toBeGreaterThan(0.29);
    }
  });

  it('takes more off the fewer open cells there are, whatever the size of the board', () => {
    // Without the effect of other options, which take up part of what can come off.
    const rate = (id: string, seed: string) => {
      const puzzle = parks.generate(id, seed);
      return rateRoute(puzzle, parks.explain(puzzle).easiest).map(
        ({ rating: { area, relief } }) => area / (0.6 - relief),
      );
    };
    const large = rate('hard-10-k1', 'area');
    expect(large.length).toBeGreaterThan(2);
    expect(large).toEqual(large.toSorted((a, b) => a - b));
    expect(rate('easy-6-k1', 'area')[0]).toBeGreaterThan(large[0]!);
  });
});

describe('scoreRoutes', () => {
  const puzzle = parks.generate('medium-8-k1', 'routes');

  it('always gives a puzzle the same score', () => {
    expect(scoreRoutes(puzzle)).toBe(scoreRoutes(puzzle));
  });

  it('follows enough players', () => {
    for (const seed of ['routes', 'relief', 'area']) {
      const each = parks.generate('medium-8-k1', seed);
      expect(Math.abs(scoreRoutes(each) - scoreRoutes(each, 256))).toBeLessThan(0.08);
    }
  });

  it('is at least about as difficult as the hardest step nobody can avoid', () => {
    // Whatever route a player takes, it includes a step this hard, less what can come off.
    const { easiest } = parks.explain(puzzle);
    const hardest = Math.max(...easiest.map(({ rating }) => sum(rating.parts)));
    expect(scoreRoutes(puzzle)).toBeGreaterThan(hardest - 0.6);
  });

  it('is zero if there are no steps to take', () => {
    // Every region is a row, so no step says anything.
    const regions = Array.from({ length: 36 }, (_, cell) => Math.floor(cell / 6));
    expect(scoreRoutes({ size: 6, k: 1, regions })).toBe(0);
  });
});

describe('toDifficulty', () => {
  it('starts at 0 and keeps the order, up to about 10 for the hardest', () => {
    const points = [0, 1, 1.4, 2, 3.2, 5.5, 9.3];
    const difficulties = points.map(toDifficulty);
    expect(difficulties.slice(0, 2)).toEqual([0, 0]);
    expect(difficulties).toEqual(difficulties.toSorted((a, b) => a - b));
    expect(toDifficulty(3.2)).toBeCloseTo(5.2, 1);
    expect(toDifficulty(9.3)).toBeCloseTo(10, 1);
  });
});
