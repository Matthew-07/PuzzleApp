import type { Difficulty, LogicResult, LogicStep, Variant } from '../types';

export interface ParksPuzzle {
  size: number;
  /** Pieces in every row, column and region. */
  k: number;
  /** Region id (0 to size - 1) of each cell, row by row. */
  regions: number[];
  /** The cells holding a piece, in ascending order. */
  solution: number[];
}

export interface ParksVariant extends Variant {
  mode: string;
  difficulty: Difficulty;
  k: number;
}

export type Mark = 'empty' | 'cross' | 'piece';

/** A note by the player that exactly one of these cells has a piece. */
export interface Outline {
  id: number;
  /** All that were outlined, including those crossed out since. They don't have to touch. */
  cells: number[];
  /** From 0 to `outlineColours` - 1. */
  colour: number;
}

export interface ParksState {
  marks: Mark[];
  outlines: Outline[];
}

/** Gives every listed cell the same mark, so one drag is one move. */
export interface MarkMove {
  cells: number[];
  mark: Mark;
}

/** Draws the outline with this id around these cells instead, or removes it if there are none. */
export interface OutlineMove {
  cells: number[];
  outline: number;
}

/** Empties the board. */
export interface ClearMove {
  clear: true;
}

export type ParksMove = MarkMove | OutlineMove | ClearMove;

export type GroupKind = 'row' | 'column' | 'region';

export interface Group {
  kind: GroupKind;
  index: number;
}

/** What each step can be based on. `logic.ts` decides the order they are tried in. */
export const techniques = [
  /** Cells touching a piece are empty. */
  'neighbours',
  /** A group with all its pieces has no more. */
  'complete',
  /** A group has only as many open cells as it needs. */
  'fill',
  /** One group's open cells all lie inside another, so the rest of that other is empty. */
  'confinement',
  /** Without this cell a group has no room, such as when its others fit in a 2×2 square. */
  'squeeze',
  /** A piece here would leave some group without room for its pieces. */
  'blocking',
  /** Counting the pieces that groups must, or can, have inside a set of other groups. */
  'counting',
  /**
   * The open cells of two neighbouring lines split into as many 2×2 squares as the lines
   * need pieces, so each square has exactly one.
   */
  'squares',
  /** Several counts together, or a count followed by blocking. */
  'linked',
  /** Trying a piece and following what it forces until some group has no room. */
  'whatIf',
] as const;

export type Technique = (typeof techniques)[number];

/** How many of a group's remaining pieces lie inside some set of other groups. */
export interface Bound {
  group: Group;
  min: number;
  max: number;
}

/**
 * One use of the counting rule. The groups in `within` still need `total` pieces between
 * them, all of the same kind, so what some groups must put there limits the others.
 */
export interface Count {
  within: Group[];
  total: number;
  /** What was known about each group that can have pieces there. */
  known: Bound[];
  /** The bounds that the total makes tighter. */
  concluded: Bound[];
}

/**
 * The plain form of most counts: all open cells of the `inner` groups are in the `outer`
 * ones, and both need equally many pieces, so the rest of the outer groups is empty.
 */
export interface Containment {
  inner: Group[];
  outer: Group[];
  /** Whether all cells of the inner groups are, so that crosses don't come into it. */
  isWhole: boolean;
}

/** An idea tried out and shown to be wrong. */
export interface WhatIf {
  /** Where a piece is imagined. */
  cell: number;
  /**
   * How natural the idea is to try: the fewest ways left for any group the cell is in, or
   * for the first group it forces. Two means it is a choice between this and one other.
   */
  options: number;
  /**
   * The pieces this would force, in order, and the group that needs each of them.
   * `isPair` means that the group already had only two ways left, so the player may well
   * have noticed that one settles the other.
   */
  forced: { cell: number; group: Group; isPair: boolean }[];
  /**
   * How many pieces follow at once if the cell has a piece, and if it is empty. When both
   * are large, trying it is bound to lead somewhere, which makes it natural to try.
   */
  payoff: { ifPiece: number; ifEmpty: number };
  /** The group left without room. */
  contradiction: Group;
}

/** From easy to hard to see. */
export const reaches = ['touching', 'line', 'lines', 'region'] as const;

export type Reach = (typeof reaches)[number];

export interface ParksStep extends LogicStep<Technique> {
  /**
   * How much there is to take in, for comparing steps of the same technique only.
   * - Blocking: 1 if it rules out every open cell of the group, 2 if some stay open but
   *   are too close together, 3 if it relies on another group being partly filled.
   * - Squeeze: 2 if it relies on another group being partly filled, else 1.
   * - Counting: groups involved, on whichever side has more. Linked: total of its counts.
   * - Squares: how many there are.
   * - What if: pieces forced, with pairs counting half, plus up to 4 for an idea that
   *   isn't natural to try.
   * - Others: 1.
   */
  effort: number;
  /**
   * For blocking: what rules out the group's cells, besides touching them. Sharing a row
   * or column is harder to see than touching, needing a row for some cells and a column for
   * others is harder than that, and sharing a region harder still.
   */
  reach: Reach | null;
  /**
   * For blocking: whether it only works because the imagined piece takes up room in another
   * group. The cells left would do if closeness was all that mattered.
   */
  usesRoom: boolean;
  /** The groups the reasoning starts from. For linked steps, the group it ends with. */
  groups: Group[];
  /** For confinement: the group that `groups` lie inside. */
  within: Group[];
  /**
   * Whether it holds for all cells of the group, so that crosses don't come into it. For
   * confinement, whether they all lie inside; for blocking, whether they are all ruled out.
   */
  isWhole: boolean;
  /** The pieces behind `neighbours` and `complete`; otherwise the open cells of `groups`. */
  evidence: number[];
  /** For counting and linked steps, in the order to work them out. */
  counts: Count[];
  /** For counting, if that is all there is to it. */
  containment: Containment | null;
  /** For squares: the open cells of each. */
  squares: number[][];
  whatIf: WhatIf | null;
  placed: number[];
  eliminated: number[];
}

export type ParksLogicResult = LogicResult<ParksStep>;
