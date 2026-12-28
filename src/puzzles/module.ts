import type { ComponentType } from 'preact';
import type { AnyPuzzleLogic, LogicStep } from './types';

/** What a board needs from the play screen. It draws the state and reports moves. */
export interface BoardProps<Puzzle, State, Move> {
  puzzle: Puzzle;
  state: State;
  /** Cells to point out as wrong, after the player asks. */
  mistakes: readonly number[];
  /** Draw crosses that follow from the pieces placed. */
  autoCross: boolean;
  /** Ignore input, once the puzzle is solved. */
  locked: boolean;
  onMove: (move: Move) => void;
}

/** One step of the solution, drawn on the position it applies to. */
export interface StepViewProps<Puzzle, Step> {
  puzzle: Puzzle;
  /** Every step up to and including the one to explain. */
  steps: readonly Step[];
}

/** Everything the shared screens need to know about a playable puzzle. */
export interface PuzzleModule<Puzzle, State, Move, Step extends LogicStep, V> {
  logic: AnyPuzzleLogic;
  /** Short, to tell apart variants of the same difficulty. */
  describeVariant(variant: V): string;
  /** The rule to keep on screen while playing. */
  describeRule(puzzle: Puzzle): string;
  /** The move that empties the board. */
  clearMove(puzzle: Puzzle): Move;
  Board: ComponentType<BoardProps<Puzzle, State, Move>>;
  /** Whether a step is worth showing by itself, not just routine tidying up. */
  isNotable(step: Step): boolean;
  nameTechnique(technique: string): string;
  StepView: ComponentType<StepViewProps<Puzzle, Step>>;
}

/** For shared code, which passes these values around without looking inside. */
export type AnyPuzzleModule = PuzzleModule<any, any, any, any, any>;
