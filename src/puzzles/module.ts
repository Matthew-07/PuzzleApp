import type { ComponentType } from 'preact';
import type { AnyPuzzleLogic, LogicStep, Mistake, Rating } from './types';

/** What a board needs from the play screen. It draws the state and reports moves. */
export interface BoardProps<Puzzle, State, Move> {
  puzzle: Puzzle;
  state: State;
  /** An earlier state. If given, marks made since then are pointed out. */
  since?: State;
  /** What to point out as wrong, after the player asks. */
  mistakes: readonly Mistake[];
  /** Draw crosses that follow from the pieces placed. */
  autoCross: boolean;
  /** Ignore input, once the puzzle is solved. */
  locked: boolean;
  /** Whether touches use the puzzle's `tool` instead of making marks. */
  isToolOn?: boolean;
  onMove: (move: Move) => void;
  /** With the tool on: the move that removes what is selected, or null if nothing is. */
  onSelect?: (removal: Move | null) => void;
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

/** Another way to use the board, which the player can turn on and off. */
export interface BoardTool {
  /** The name of its button, and of the button that removes what is selected. */
  label: string;
  removeLabel: string;
  Icon: ComponentType;
  /** Shown while it is on. */
  hint: string;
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
  tool?: BoardTool;
  /** Arranges a logical solution for reading, ending with the puzzle solved. */
  createPages(puzzle: Puzzle, steps: readonly Step[]): Page[];
  StepView: ComponentType<StepViewProps<Puzzle, Page>>;
  /** The moves that set up the position before a page's step on an empty board. */
  movesBefore(page: Page): Move[];
}

/** For shared code, which passes these values around without looking inside. */
export type AnyPuzzleModule = PuzzleModule<any, any, any, any, any, any>;
