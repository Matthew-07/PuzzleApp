import { describeParts } from '../../describe';
import type { Rating } from '../../types';
import type { IslandsStep, Technique } from '../steps';
import type { IslandsPuzzle } from '../types';
import type { IslandsPage } from './pages';

const names: Record<Technique, string> = {
  fit: 'One area',
  differ: 'Different sizes',
  twins: 'Two pairs',
  block: 'Blocking',
  room: 'Leaving room',
  pair: 'Shared sizes',
};

export const nameStep = ({ technique }: IslandsStep) => names[technique];

const reasons: Record<string, string> = {
  cells: 'open cells',
  settled: 'settled cells',
  neighbours: 'areas around it',
  moreSizes: 'more than one size needed',
  hiddenSizes: 'a size that isn’t on the board',
  finished: 'finished neighbour',
  otherArea: 'open cells in the other area',
  started: 'island begun',
  fillsAll: 'fills all that is left',
};

export const describeRating = (rating: Rating) =>
  describeParts(rating, (reason) => reasons[reason] ?? names[reason as Technique].toLowerCase());

function list(items: readonly (string | number)[], joiner: 'and' | 'or'): string {
  if (items.length < 2) return items.join();
  return `${items.slice(0, -1).join(', ')} ${joiner} ${items.at(-1)}`;
}

/** What every island that is still possible has in common, for after "every island that fits". */
function describeFinds({ filled, crossed, sizes }: IslandsStep, areas = 1): string {
  const finds: string[] = [];
  const cells = (count: number) => (count > 1 ? 'cells' : 'cell');
  if (filled.length > 0) finds.push(`covers the marked ${cells(filled.length)}`);
  if (crossed.length > 0) finds.push(`leaves out the crossed ${cells(crossed.length)}`);
  if (sizes.length > 0 && areas === 1) finds.push(`has ${countCells(sizes[0]!.sizes)}`);
  return list(finds, 'and');
}

const countCells = (sizes: readonly number[]) =>
  `${list(sizes, 'or')} ${sizes.length === 1 && sizes[0] === 1 ? 'cell' : 'cells'}`;

/** Explains a page in plain words, to read beside a board that shows its areas and cells. */
export function describeStep(page: IslandsPage): string {
  const { following } = page;
  const count = following.flatMap(({ filled }) => filled).length;
  const where = following.length > 1 ? 'each of the areas' : 'the area';
  const which = count > 1 ? 'the ringed cells' : 'the ringed cell';
  const then = count > 0 ? ` After that, only one island is left in ${where} with ${which}.` : '';
  return describeReason(page) + then;
}

function describeReason({ step, sizes }: IslandsPage): string {
  const { technique, areas, besides } = step;
  const known = (area: number) => (sizes[area]!.length === 1 ? sizes[area]![0]! : null);
  const size = known(areas[0]!);

  switch (technique) {
    case 'fit': {
      if (areas.length > 1) {
        return (
          'Each of these areas can be looked at by itself. ' +
          `Every island that fits there ${describeFinds(step, areas.length)}.`
        );
      }
      const which = size === null ? 'Whatever its size, every island' : `Every island of ${size}`;
      return `${which} that fits in the shaded area ${describeFinds(step)}.`;
    }
    case 'differ': {
      const taken = besides.map((area) => known(area)!).sort((a, b) => a - b);
      const neighbours =
        taken.length > 1
          ? 'Neighbours of the shaded area have'
          : 'A neighbour of the shaded area has';
      return (
        `${neighbours} ${list(taken, 'and')}, so its island can’t. ` +
        `Every other one that fits ${describeFinds(step)}.`
      );
    }
    case 'twins':
      return (
        'Both areas have only two open cells, and touch at one of them. Their islands differ in ' +
        'size, so one has both of its cells. That leaves the other only the cell at its far end. ' +
        'Whichever it is, both far ends are filled.'
      );
    case 'block': {
      const what = size === null ? 'an island' : `its island of ${size}`;
      const which = step.crossed.length > 1 ? 'a crossed cell' : 'the crossed cell';
      const because =
        besides.length > 0 ? ', as it also has to differ in size from its neighbours' : '';
      return `Filling ${which} would leave the shaded area no room for ${what}${because}.`;
    }
    case 'room': {
      const what = size === null ? 'an island' : `its island of ${size}`;
      const different = besides.length > 0 ? ', and both have to differ in size' : '';
      return (
        `The striped area has to leave the shaded one room for ${what}${different}. ` +
        `Every island that does ${describeFinds(step)}.`
      );
    }
    case 'pair': {
      const left = step.sizes[0]!.sizes;
      return (
        'Both shaded areas can only have the same two sizes. They differ, so between them they ' +
        `take both. That leaves the striped area ${countCells(left)}.`
      );
    }
  }
}

/** What to ask yourself to find the step, without giving it away. */
export function askAbout({ areas }: IslandsPuzzle, { step, sizes }: IslandsPage) {
  const size = sizes[step.areas[0]!]!;
  const questions: Record<Technique, string> = {
    fit:
      size.length === 1
        ? `What do all islands of ${size[0]!} that fit here have in common?`
        : 'What do all islands that fit here have in common?',
    differ: 'Which sizes do its neighbours leave for this area?',
    twins: 'These islands can’t be the same size. What does that say about both far ends?',
    block: 'Which cells next to this area would leave it no room?',
    room: 'How can one of these areas leave the other enough room?',
    pair: 'Which sizes do these two areas take between them?',
  };
  const cells = areas.flatMap((area, cell) => (step.areas.includes(area) ? [cell] : []));
  return { question: questions[step.technique], cells };
}
