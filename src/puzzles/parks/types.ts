import type { LogicResult, LogicStep, Variant } from '../types';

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
  k: number;
}

export type Mark = 'empty' | 'cross' | 'piece';

export interface ParksState {
  marks: Mark[];
}

/** Gives every listed cell the same mark, so one drag is one move. */
export interface ParksMove {
  cells: number[];
  mark: Mark;
}

export type GroupKind = 'row' | 'column' | 'region';

export interface Group {
  kind: GroupKind;
  index: number;
}

/** Easiest first. The solver always uses the easiest technique that gets anywhere. */
export const techniques = [
  /** Cells touching a piece are empty. */
  'neighbours',
  /** A group with all its pieces has no more. */
  'complete',
  /** A group has only as many cells left as it needs. */
  'fill',
  /** One group's cells all lie inside another, so the rest of that other is empty. */
  'confinement',
  /** A piece here would leave some group without room for its pieces. */
  'blocking',
  /** Several groups lie inside equally many others, so the rest of those is empty. */
  'sets',
] as const;

export type Technique = (typeof techniques)[number];

export interface ParksStep extends LogicStep<Technique> {
  /** The groups the reasoning starts from. */
  groups: Group[];
  /** For confinement and sets: the groups that `groups` lie inside. */
  within: Group[];
  /** The piece behind a `neighbours` step; otherwise the open cells of `groups`. */
  evidence: number[];
  placed: number[];
  eliminated: number[];
}

export type ParksLogicResult = LogicResult<ParksStep>;
