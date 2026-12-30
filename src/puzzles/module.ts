import type { ComponentType } from 'preact';
import type { AnyPuzzleLogic, LogicStep, Rating } from './types';

/** What a board needs from the play screen. It draws the state and reports moves. */
export interface BoardProps<Puzzle, State, Move> {
  puzzle: Puzzle;
  state: State;
  /** An earlier state. If given, marks made since then are pointed out. */
  since?: State;
  /** Cells to point out as wrong, after the player asks. */
  mistakes: readonly number[];
  /** Draw crosses that follow from the pieces placed. */
  autoCross: boolean;
  /** Ignore input, once the puzzle is solved. */
  locked: boolean;
  onMove: (move: Move) => void;
}

/**
 * One picture of the solution. Puzzles add what they need to draw it, and can combine
 * several steps of the solver into one.
 */
export interface StepPage {
  title: string;
  /** How hard the page's step is, if it has one. Every step of a route has its own page. */
  rating: Rating | null;
  /** What the rating is made up of. */
  ratingText: string;
}

export interface StepViewProps<Puzzle, Page> {
  puzzle: Puzzle;
  page: Page;
}

/** Everything the shared screens need to know about a playable puzzle. */
export interface PuzzleModule<Puzzle, State, Move, Step extends LogicStep, V, Page extends StepPage> {
  logic: AnyPuzzleLogic;
  /** For choosing between the modes of the variants. */
  modes: { legend: string; options: { value: string; label: string }[] };
  /** Short, to tell apart variants of the same mode and difficulty. */
  describeVariant(variant: V): string;
  /** The rule to keep on screen while playing. */
  describeRule(puzzle: Puzzle): string;
  /** The move that empties the board. */
  clearMove(puzzle: Puzzle): Move;
  Board: ComponentType<BoardProps<Puzzle, State, Move>>;
  /** Arranges a logical solution for reading, ending with the puzzle solved. */
  createPages(puzzle: Puzzle, steps: readonly Step[]): Page[];
  StepView: ComponentType<StepViewProps<Puzzle, Page>>;
  /** The moves that set up the position before a page's step on an empty board. */
  movesBefore(page: Page): Move[];
}

/** For shared code, which passes these values around without looking inside. */
export type AnyPuzzleModule = PuzzleModule<any, any, any, any, any, any>;
