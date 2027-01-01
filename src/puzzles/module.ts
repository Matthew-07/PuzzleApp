import type { ComponentType } from 'preact';
import type { Entry } from './numbers';
import type { AnyExplainedLogic, AnyPuzzleLogic, LogicStep, Mistake, Rating } from './types';

/** What a board needs from the play screen. It draws the state and reports moves. */
export interface BoardProps<Puzzle, State, Move> {
  puzzle: Puzzle;
  state: State;
  /** An earlier state. If given, marks made since then are pointed out. */
  since?: State;
  /** What to point out as wrong, after the player asks. */
  mistakes: readonly Mistake[];
  /** Where the marks break a rule in plain sight, from the logic's `findConflicts`. */
  conflicts?: readonly Mistake[];
  /** Draw crosses that follow from the player's marks. */
  autoCross: boolean;
  /** Ignore input, once the puzzle is solved. */
  locked: boolean;
  /** Whether touches use the puzzle's `tool` instead of making marks. */
  isToolOn?: boolean;
  /** `joinsLast` makes the move part of the one before it, so that undo takes both back. */
  onMove: (move: Move, joinsLast?: boolean) => void;
  /** With the tool on: the move that removes what is selected, or null if nothing is. */
  onRemovable?: (removal: Move | null) => void;
  /** What the puzzle's `Panel` is open for, by a number of its own, or null if it is closed. */
  selection?: number | null;
  onSelect?: (selection: number | null) => void;
  /** For puzzles with a `Pad`: the cell or digit that the next touch is about. */
  entry?: Entry | null;
  onEntry?: (entry: Entry | null) => void;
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

/** Choices about something selected on the board, shown below it. */
export interface PanelProps<Puzzle, State, Move> {
  puzzle: Puzzle;
  state: State;
  selection: number;
  onMove: (move: Move) => void;
}

/** Number keys below the board, which are always there while playing. */
export interface PadProps<Puzzle, State, Move> {
  puzzle: Puzzle;
  state: State;
  autoCross: boolean;
  entry: Entry | null;
  onEntry: (entry: Entry | null) => void;
  onMove: (move: Move) => void;
}

/** Another way to use the board, which the player can turn on and off. */
export interface BoardTool {
  /** The name of its button. */
  label: string;
  /** If things can be selected with it: the name of the button that removes them. */
  removeLabel?: string;
  Icon: ComponentType;
  /** Shown while it is on. */
  hint: string;
}

/** For showing how to solve a puzzle. */
export interface StepsModule<Puzzle, Move, Step extends LogicStep, Page extends StepPage> {
  logic: AnyExplainedLogic;
  /** Arranges a logical solution for reading, ending with the puzzle solved. */
  createPages(puzzle: Puzzle, steps: readonly Step[]): Page[];
  StepView: ComponentType<StepViewProps<Puzzle, Page>>;
  /** How the steps of the easiest route add up, and how the puzzle's difficulty follows. */
  difficultyText: string;
  /** The moves that set up the position before a page's step on an empty board. */
  movesBefore(page: Page): Move[];
}

/** Everything the shared screens need to know about a playable puzzle. */
export interface PuzzleModule<
  Puzzle,
  State,
  Move,
  V,
  Step extends LogicStep = LogicStep,
  Page extends StepPage = StepPage,
> {
  logic: AnyPuzzleLogic;
  /** For choosing between the modes of the variants, if they have any. */
  modes?: {
    legend: string;
    /** The description stands on its own, after the name of the board. */
    options: { value: string; label: string; description: string }[];
  };
  /** Short, to tell apart variants of the same mode and difficulty. */
  describeVariant(variant: V): string;
  /** The rule to keep on screen while playing. */
  describeRule(puzzle: Puzzle): string;
  /** Anything about the position that the player should be told without asking. */
  describeState?(puzzle: Puzzle, state: State): string | null;
  /** The move that empties the board. */
  clearMove(puzzle: Puzzle): Move;
  Board: ComponentType<BoardProps<Puzzle, State, Move>>;
  tool?: BoardTool;
  /** Open while the board has a `selection`. */
  Panel?: ComponentType<PanelProps<Puzzle, State, Move>>;
  Pad?: ComponentType<PadProps<Puzzle, State, Move>>;
  /** With a `Pad`: the move that erases what is selected, or null to offer to clear the board. */
  findEraseMove?(puzzle: Puzzle, state: State, entry: Entry | null): Move | null;
  /** Something a player could have spotted, as an example of an answer. */
  spottedExample: string;
  /** Missing if the app can't explain how to solve it yet. */
  steps?: StepsModule<Puzzle, Move, Step, Page>;
  /** Whether there are test puzzles, see `src/samples/`. */
  hasSamples?: boolean;
}

/** For shared code, which passes these values around without looking inside. */
export type AnyPuzzleModule = PuzzleModule<any, any, any, any, any, any>;
export type AnyStepsModule = StepsModule<any, any, any, any>;
