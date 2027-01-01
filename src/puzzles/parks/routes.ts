import { createRng } from '../random';
import { settle, startProgress, type Progress, type RuleSet } from './progress';
import { addUp, halfGap, maxGap, type Taken } from '../score';
import { countOpen, findOptions, isUseful, keyOf, kindOf, relieve, simpleCells } from './score';

/** A position, and what each player who is there did to reach it. */
interface Place {
  progress: Progress;
  routes: Taken[][];
}

/**
 * How difficult a puzzle is in points, as the average over routes that people could take.
 *
 * At every position the players split up over the steps they could take, with fewer for
 * the harder ones. Those who get to the same position in a different order go on together,
 * so an order that makes no difference takes no extra work.
 *
 * One route alone would make a poor score: changing how hard a step is by very little can
 * put it in a different place, and with that change what else there is to find meanwhile.
 */
export function scoreRoutes(puzzle: RuleSet, players = 32): number {
  const start = startProgress(puzzle);
  settle(start);
  const routes = Array.from({ length: players }, (): Taken[] => []);
  const places = new Map<string, Place>([[keyOf(start), { progress: start, routes }]]);
  let total = 0;
  while (places.size > 0) {
    // Every step closes cells, so nobody can still arrive where the most are open.
    const [key, place] = [...places].reduce((most, other) =>
      countOpen(other[1].progress) > countOpen(most[1].progress) ? other : most,
    );
    places.delete(key);
    const next = moveOn(key, place);
    if (next.size === 0) for (const route of place.routes) total += addUp(route).total;
    for (const [reached, { progress, routes }] of next) {
      const known = places.get(reached);
      if (known) known.routes.push(...routes);
      else places.set(reached, { progress, routes });
    }
  }
  return total / players;
}

/** Splits the players at a position over the steps they could take. */
function moveOn(key: string, { progress, routes }: Place): Map<string, Place> {
  const next = new Map<string, Place>();
  const options = findOptions(progress, maxGap);
  if (options.length === 0) return next;

  // Whichever step they take, what they had to find was the easiest one.
  const easiest = options.reduce((a, b) => (b.difficulty < a.difficulty ? b : a));
  const simple = simpleCells(progress);
  const others = options.filter((each) => each !== easiest && isUseful(progress, simple, each));
  const { relief, area } = relieve(progress, easiest.difficulty, others);
  const difficulty = easiest.difficulty - relief - area;

  // Neither the order nor the rounding depends on the difficulties or on chance. So small
  // changes to those move few players, and a puzzle always gets the same score.
  const inOrder = options
    .map((option) => ({ ...option, key: keyOf(option.after) }))
    .sort((a, b) => (a.key < b.key ? -1 : 1));
  const weights = inOrder.map((option) => 2 ** ((easiest.difficulty - option.difficulty) / halfGap));
  const perWeight = routes.length / weights.reduce((sum, weight) => sum + weight, 0);
  const rounding = createRng(key).int(1000) / 1000;
  let share = 0;
  let sent = 0;
  inOrder.forEach((option, index) => {
    share += weights[index]! * perWeight;
    const isLast = index === inOrder.length - 1;
    const upTo = isLast ? routes.length : Math.min(routes.length, Math.floor(share + rounding));
    if (upTo <= sent) return;
    const step = { kind: kindOf(option.step), difficulty };
    const taken = routes.slice(sent, upTo).map((route) => [...route, step]);
    next.set(option.key, { progress: option.after, routes: taken });
    sent = upTo;
  });
  return next;
}
