import type { Rating } from '../../types';
import { kindOf, type Kind } from '../score';
import type { Bound, Containment, Count, Group, ParksStep } from '../types';

/** Names for `--region-0` onwards in tokens.css. */
const regionColours = [
  'brown', 'teal', 'pale blue', 'tan', 'purple', 'pink', 'green', 'yellow', 'mauve', 'blue', 'grey',
];

const names: Record<Kind, string> = {
  neighbours: 'Neighbours',
  complete: 'Complete',
  fill: 'Fill',
  confinement: 'Confinement',
  regionInLine: 'Region in a line',
  squeeze: 'Squeeze',
  blocking: 'Blocking',
  counting: 'Counting',
  linesInRegions: 'Counting regions',
  regionsInLines: 'Regions in lines',
  squares: 'Squares',
  linked: 'Linked counts',
  whatIf: 'What if',
};

export const nameStep = (step: ParksStep) => names[kindOf(step)];

const reasons: Record<string, string> = {
  sharedLine: 'some cells only share a row or column',
  sharedLines: 'some cells only share a row, others a column',
  pastCrosses: 'relies on crossed-out cells',
  sharedRegion: 'some cells only share a region',
  tooClose: 'the cells left are too close together',
  usesRoom: 'the piece leaves another group too little room',
  reducedCapacity: 'another group is partly filled',
  perPiece: 'counting single pieces of a group',
  reversed: 'counting what is possible at most',
  moreGroups: 'more groups',
  moreLines: 'more lines',
  changes: 'regions start or stop',
  jagged: 'jagged borders',
  returning: 'regions split up within a line',
  mixed: 'other regions next to them',
  scattered: 'the regions do not all touch',
  crossedOut: 'crossed-out regions in the way',
  apart: 'the lines are not next to each other',
  finishedLines: 'finished lines in between',
  diminishing: 'for checking these together',
  options: 'other options',
  area: 'smaller area to search',
  awayFromEdge: 'not at the edge of the board',
  linesOnly: 'rows against columns',
  moreSquares: 'more squares',
  moreCounts: 'more counts',
  imagined: 'pieces to imagine',
  unnatural: 'not an obvious idea',
  fromLine: 'starts from a row or column',
};

/** For example "1 blocking + 0.5 starts from a row or column − 0.3 other options". */
export function describeRating({ parts, relief, area }: Rating): string {
  const all = [
    ...parts,
    { reason: 'options', value: -relief },
    { reason: 'area', value: -area },
  ];
  return all
    .filter(({ value }) => Math.abs(value) >= 0.005)
    .map(({ reason, value }, index) => {
      const sign = value < 0 ? ' − ' : index > 0 ? ' + ' : '';
      const name = reasons[reason] ?? names[reason as Kind].toLowerCase();
      return `${sign}${round(Math.abs(value))} ${name}`;
    })
    .join('');
}

/** At most two decimals, and none that aren't needed. */
const round = (value: number) => String(Math.round(value * 100) / 100);

export function nameGroup({ kind, index }: Group): string {
  return kind === 'region' ? `the ${regionColours[index]} region` : `${kind} ${index + 1}`;
}

function list(items: string[], joiner = 'and'): string {
  if (items.length < 2) return items.join();
  return `${items.slice(0, -1).join(', ')} ${joiner} ${items.at(-1)}`;
}

/** For example "rows 1, 2 and 5" or "the teal and pink regions". */
function nameGroups(groups: Group[]): string {
  const [first] = groups;
  if (groups.length === 1) return nameGroup(first!);
  if (groups.some((group) => group.kind !== first!.kind)) return list(groups.map(nameGroup));
  return first!.kind === 'region'
    ? `the ${list(groups.map((group) => regionColours[group.index]!))} regions`
    : `${first!.kind}s ${list(groups.map((group) => String(group.index + 1)))}`;
}

const pieces = (count: number) => (count === 1 ? 'one piece' : `${count} pieces`);
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

function nameBound({ min, max }: Bound): string {
  if (min === max) return min === 0 ? 'none' : `exactly ${min}`;
  return min === 0 ? `at most ${max}` : `${min} to ${max}`;
}

function listBounds(bounds: Bound[], name: (bound: Bound) => string): string {
  return list(bounds.map((bound) => `${nameGroup(bound.group)} has ${name(bound)}`));
}

function describeCount({ within, total, known, concluded }: Count): string {
  // A group can only have fewer because of what others must have, and only needs more
  // because of what others can have. Mention just the side that matters.
  const minBefore = new Map(known.map((bound) => [nameGroup(bound.group), bound.min]));
  const needsMore = concluded.some(({ group, min }) => min > minBefore.get(nameGroup(group))!);
  const relevant = needsMore ? known : known.filter((bound) => bound.min > 0);
  const nameRelevant = (bound: Bound) => {
    if (bound.min === bound.max) return nameBound(bound);
    return needsMore ? `at most ${bound.max}` : `at least ${bound.min}`;
  };
  const verb = within.length === 1 ? 'needs' : 'need';
  return (
    `${capital(nameGroups(within))} still ${verb} ${pieces(total)}. ` +
    `There, ${listBounds(relevant, nameRelevant)}. So ${listBounds(concluded, nameBound)}.`
  );
}

function describeContainment({ inner, outer, isWhole }: Containment, total: number): string {
  const areLinesInRegions = inner[0]!.kind !== 'region' && outer[0]!.kind === 'region';
  const isOne = inner.length === 1;
  const [insides, outsides] = [nameGroups(inner), nameGroups(outer)];
  let start: string;
  if (areLinesInRegions) {
    const verb = isWhole
      ? `${isOne ? 'contains' : 'contain'} only`
      : `${isOne ? 'has' : 'have'} open cells only in`;
    start = `${capital(insides)} ${verb} ${outsides}`;
  } else {
    start = isWhole
      ? `${capital(insides)} ${isOne ? 'lies' : 'lie'} entirely in ${outsides}`
      : `All the open cells of ${insides} are in ${outsides}`;
  }
  return `${start}. Both still need ${pieces(total)}, so the rest of ${outsides} is empty.`;
}

/**
 * Explains why some pieces can be placed. `when` says what made them possible: the
 * deduction on the same page, the page before, or nothing at all.
 */
export function describePlacements(
  placements: { group: Group; cells: number[] }[],
  when: 'this' | 'before' | 'start',
): string {
  const single = placements.filter(({ cells }) => cells.length === 1).map(({ group }) => group);
  const several = placements.filter(({ cells }) => cells.length > 1);
  const verb = (count: number) => (when !== 'start' ? 'with' : count === 1 ? 'has' : 'have');
  const reasons = several.map(
    ({ group, cells: { length } }) =>
      `${nameGroup(group)} ${verb(1)} only ${length} open cells for ${length} pieces`,
  );
  if (single.length > 0) {
    const each = single.length > 1 ? ' each' : '';
    reasons.unshift(`${nameGroups(single)} ${verb(single.length)} only one open cell${each}`);
  }
  const lead = { this: 'This leaves', before: 'That leaves', start: 'At the start,' }[when];
  const cells = new Set(placements.flatMap((placement) => placement.cells));
  const owner = placements.length === 1 ? 'its' : 'their';
  return `${lead} ${list(reasons)}, so ${owner} ${cells.size === 1 ? 'piece goes' : 'pieces go'} there.`;
}

/** Explains a step in plain words, to read beside a board that shows its cells. */
export function describeStep(step: ParksStep, size: number): string {
  const group = step.groups[0] ? nameGroup(step.groups[0]) : '';
  const place = (cell: number) => `row ${Math.floor(cell / size) + 1}, column ${(cell % size) + 1}`;

  switch (step.technique) {
    case 'neighbours':
      return 'Cells touching a piece are empty.';
    case 'complete':
      return `${capital(group)} has all its pieces, so the rest of it is empty.`;
    case 'fill':
      return step.placed.length === 1
        ? `${capital(group)} has only one open cell left, so it has a piece.`
        : `${capital(group)} needs ${step.placed.length} pieces and has only that many open cells left.`;
    case 'confinement': {
      const within = nameGroup(step.within[0]!);
      if (step.isWhole) {
        return `${capital(group)} lies entirely in ${within}, so the rest of ${within} is empty.`;
      }
      return `All the open cells of ${group} are in ${within}, so the rest of ${within} is empty.`;
    }
    case 'squeeze':
      return (
        `Without the marked piece, ${group} would have no room for the pieces it needs` +
        (step.effort > 1 ? ', given how full other rows, columns and regions are.' : '.')
      );
    case 'blocking':
      if (step.effort === 1) {
        return `A piece in a crossed cell would rule out every open cell of ${group}.`;
      }
      if (step.usesRoom) {
        return (
          `A piece in a crossed cell would leave too little room for ${group}, ` +
          'because it also takes a place in a row, column or region that they share.'
        );
      }
      return step.effort === 2
        ? `A piece in a crossed cell would leave ${group} with cells too close together for the pieces it needs.`
        : `A piece in a crossed cell would leave ${group} without room, given how full other rows, columns and regions are.`;
    case 'counting':
      return step.containment
        ? describeContainment(step.containment, step.counts[0]!.total)
        : describeCount(step.counts[0]!);
    case 'squares':
      return (
        `${capital(nameGroups(step.groups))} need ${pieces(step.squares.length)} and their open ` +
        `cells fit in ${step.squares.length} squares of 2×2, so each square has exactly one.`
      );
    case 'linked':
      return (
        `${step.counts.map(describeCount).join(' ')} ` +
        `That leaves ${group} few enough choices to settle the marked cells.`
      );
    case 'whatIf': {
      const { forced, contradiction } = step.whatIf!;
      const chain = forced.map(
        ({ cell, group: needs }) => `${nameGroup(needs)} would need ${place(cell)}`,
      );
      return (
        `Suppose the crossed cell had a piece. Then ${chain.join(', then ')}. ` +
        `That leaves ${nameGroup(contradiction)} without room.`
      );
    }
  }
}
