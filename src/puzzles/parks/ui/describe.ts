import { capital, describeParts, list } from '../../describe';
import type { Rating } from '../../types';
import { kindOf, type Kind } from '../score';
import type { Bound, Containment, Count, Group, ParksStep } from '../types';
import type { Link } from '../what-if';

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
  usesRoom: 'the tree leaves another group too little room',
  reducedCapacity: 'another group is partly filled',
  perPiece: 'counting single trees of a group',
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
  awayFromEdge: 'not at the edge of the board',
  linesOnly: 'rows against columns',
  moreSquares: 'more squares',
  moreCounts: 'more counts',
  imagined: 'trees to imagine',
  unnatural: 'not an obvious idea',
  fromLine: 'starts from a row or column',
};

export const describeRating = (rating: Rating) =>
  describeParts(rating, (reason) => reasons[reason] ?? names[reason as Kind].toLowerCase());

export function nameGroup({ kind, index }: Group): string {
  return kind === 'region' ? `the ${regionColours[index]} region` : `${kind} ${index + 1}`;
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

const pieces = (count: number) => (count === 1 ? 'one tree' : `${count} trees`);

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
      `${nameGroup(group)} ${verb(1)} only ${length} open cells for ${length} trees`,
  );
  if (single.length > 0) {
    const each = single.length > 1 ? ' each' : '';
    reasons.unshift(`${nameGroups(single)} ${verb(single.length)} only one open cell${each}`);
  }
  const lead = { this: 'This leaves', before: 'That leaves', start: 'At the start,' }[when];
  const cells = new Set(placements.flatMap((placement) => placement.cells));
  const owner = placements.length === 1 ? 'its' : 'their';
  return `${lead} ${list(reasons)}, so ${owner} ${cells.size === 1 ? 'tree goes' : 'trees go'} there.`;
}

/** Explains a step in plain words, to read beside a board that shows its cells. */
export function describeStep(step: ParksStep): string {
  const group = step.groups[0] ? nameGroup(step.groups[0]) : '';
  const trees = step.placed.length === 1 ? 'tree' : 'trees';

  switch (step.technique) {
    case 'neighbours':
      return 'Cells touching a tree are empty.';
    case 'complete':
      return `${capital(group)} has all its trees, so the rest of it is empty.`;
    case 'fill':
      return step.placed.length === 1
        ? `${capital(group)} has only one open cell left, so it has a tree.`
        : `${capital(group)} needs ${step.placed.length} trees and has only that many open cells left.`;
    case 'confinement': {
      const within = nameGroup(step.within[0]!);
      if (step.isWhole) {
        return `${capital(group)} lies entirely in ${within}, so the rest of ${within} is empty.`;
      }
      return `All the open cells of ${group} are in ${within}, so the rest of ${within} is empty.`;
    }
    case 'squeeze':
      return (
        `Without the marked tree, ${group} would have no room for the trees it needs` +
        (step.effort > 1 ? ', given how full other rows, columns and regions are.' : '.')
      );
    case 'blocking':
      if (step.effort === 1) {
        return `A tree in a crossed cell would rule out every open cell of ${group}.`;
      }
      if (step.usesRoom) {
        return (
          `A tree in a crossed cell would leave too little room for ${group}, ` +
          'because it also takes a place in a row, column or region that they share.'
        );
      }
      return step.effort === 2
        ? `A tree in a crossed cell would leave ${group} with cells too close together for the trees it needs.`
        : `A tree in a crossed cell would leave ${group} without room, given how full other rows, columns and regions are.`;
    case 'counting':
      return (
        (step.containment
          ? describeContainment(step.containment, step.counts[0]!.total)
          : describeCount(step.counts[0]!)) +
        (step.placed.length > 0 ? ` Every way that is left has the marked ${trees}.` : '')
      );
    case 'squares':
      return (
        `${capital(nameGroups(step.groups))} need ${pieces(step.squares.length)} and their open ` +
        `cells fit in ${step.squares.length} squares of 2×2, so each square has exactly one.` +
        (step.placed.length > 0 ? ` Where only one cell of a square is open, that is its tree.` : '')
      );
    case 'linked':
      return (
        `${step.counts.map(describeCount).join(' ')} ` +
        `That leaves ${group} few enough choices to settle the marked cells.`
      );
    case 'whatIf':
      return 'The crossed cell can’t have a tree.';
  }
}

/** Explains one link of a what-if, beside a board that shows its group and the imagined trees, numbered. */
export function describeLink({ group, pieces: imagined, left, needs, next }: Link): string {
  const name = nameGroup(group);
  const trees = pieces(needs);
  const start = imagined.length === 1 ? 'Suppose tree 1 is there. ' : '';
  const following = `tree ${imagined.length + 1}`;
  const open = left.length === 1 ? 'only one open cell' : `only ${left.length} open cells`;
  if (next !== null) {
    if (left.length > needs) {
      return `${start}Then every way to fit ${trees} in ${name} includes ${following}.`;
    }
    const count = needs === 1 ? '' : ` for ${trees}`;
    return `${start}Then ${name} has ${open} left${count}, so ${following} would go there.`;
  }
  const room =
    left.length === 0
      ? `${name} has no open cell left`
      : left.length < needs
        ? `${name} has ${open} left for ${trees}`
        : `${trees} no longer fit in the open cells of ${name}`;
  return `${start}Then ${room}. So tree 1 can’t be there.`;
}

/** What to ask yourself to find a step, without giving it away. */
export function askAbout(step: ParksStep): string {
  const groups = nameGroups(step.groups);
  const need = (which: Group[]) => `${which.length === 1 ? 'does' : 'do'} ${nameGroups(which)} need`;
  switch (step.technique) {
    case 'confinement':
      return `What else do the open cells of ${groups} have in common?`;
    case 'squeeze':
      return `How can the trees of ${groups} be placed?`;
    case 'blocking':
      return `Where would a tree leave no room for ${groups}?`;
    case 'counting':
      return step.containment
        ? `How many trees ${need(step.containment.inner)}, and where can they go?`
        : `How many trees ${need(step.counts[0]!.within)}, and who can have them?`;
    case 'squares':
      return `Can the open cells of ${groups} be split into squares of 2×2?`;
    case 'linked':
      return `How many trees ${need(step.counts[0]!.within)}, and what does that leave for ${groups}?`;
    case 'whatIf':
      return 'What would follow if this cell had a tree?';
    default:
      return `How many open cells are left in ${groups}?`;
  }
}
