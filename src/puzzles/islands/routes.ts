import { createRng } from '../random';
import { begin, chanceOfWait, findFrom, mergeOptions, reliefAmong, round, type Found } from './rate';
import { advance, countSizes, describeArea, isSolved, type Progress } from './steps';
import type { IslandsPuzzle } from './types';

/** A position, and how many players are there. */
interface Place {
  progress: Progress;
  players: number;
  /** What is known about each area, and the steps that start from it. */
  areas: string[];
  found: Found[][];
}

/**
 * How many long waits to expect in a puzzle, as the average over routes that people could take.
 * See `chanceOfWait` for each of them.
 *
 * At every position the players split up over the steps they could take, as often as each would
 * be seen first. Those who get to the same position in a different order go on together, so an
 * order that makes no difference takes no extra work. With more players it takes longer, and
 * hardly says anything else.
 */
export function expectWaits(puzzle: IslandsPuzzle, players = 16): number {
  const start = begin(puzzle);
  const findAgain = createFinder(start);
  /** Positions by how much is left to find. */
  const places: Map<string, Place>[] = [];
  let total = 0;

  function arrive(progress: Progress, players: number, from?: Place): void {
    const areas = progress.layout.cellsOf.map((_, area) => describeArea(progress, area));
    const others = (places[countLeft(progress)] ??= new Map<string, Place>());
    const key = areas.join();
    const known = others.get(key);
    if (known) known.players += players;
    else others.set(key, { progress, players, areas, found: findAgain(progress, areas, from) });
  }

  function moveOn(key: string, { progress, players, areas, found }: Place): void {
    if (isSolved(progress)) return;
    const options = mergeOptions(found);
    const easiest = options[0];
    if (!easiest) return;
    const points = easiest.difficulty - reliefAmong(easiest.difficulty, options);
    total += players * chanceOfWait(points);

    // Neither the order nor the rounding depends on the points. So small changes to those move
    // few players, and a puzzle always gets the same score.
    const inOrder = options.toSorted((a, b) => (a.key < b.key ? -1 : 1));
    const weights = inOrder.map(({ difficulty }) => round(2 ** (easiest.difficulty - difficulty)));
    const perWeight = players / weights.reduce((sum, weight) => sum + weight, 0);
    const rounding = createRng(key).int(1000) / 1000;
    let share = 0;
    let sent = 0;
    inOrder.forEach(({ step }, index) => {
      share += weights[index]! * perWeight;
      const isLast = index === inOrder.length - 1;
      const upTo = isLast ? players : Math.min(players, Math.floor(share + rounding));
      if (upTo <= sent) return;
      arrive(advance(progress, step), upTo - sent, { progress, players, areas, found });
      sent = upTo;
    });
  }

  arrive(start, players);
  // Every step leaves less to find, so nobody can still arrive where the most is left.
  for (let left = places.length - 1; left >= 0; left--) {
    for (const [key, place] of places[left] ?? []) moveOn(key, place);
    delete places[left];
  }
  return round(total / players);
}

/**
 * Finds the steps that start from each area. They depend on nothing more than two borders away,
 * and the same surroundings come back on most routes, so nearly all are known already.
 */
export function createFinder({ layout: { besides } }: Progress) {
  const around = besides.map((next, area) => {
    const near = [area, ...next];
    const further = new Set(near.flatMap((each) => besides[each]!));
    return { near, far: [...further].filter((each) => !near.includes(each)) };
  });
  const remembered = besides.map(() => new Map<string, Found[]>());

  return (progress: Progress, areas: readonly string[], from?: Pick<Place, 'areas' | 'found'>): Found[][] =>
    around.map(({ near, far }, area) => {
      const isSame = (each: number) => areas[each] === from?.areas[each];
      if (near.every(isSame) && far.every(isSame)) return from!.found[area]!;
      // Of those further away, only the sizes matter.
      const key = `${near.map((each) => areas[each])} ${far.map((each) => progress.sizes[each])}`;
      const known = remembered[area]!.get(key);
      if (known) return known;
      const found = findFrom(progress, area);
      remembered[area]!.set(key, found);
      return found;
    });
}

const countLeft = ({ known, sizes }: Progress) =>
  known.reduce((count, each) => count + (each === null ? 1 : 0), 0) +
  sizes.reduce((count, each) => count + countSizes(each), 0);
