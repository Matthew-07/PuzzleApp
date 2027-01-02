/**
 * Types shared by every puzzle's logic. Nothing here or in a puzzle's logic may
 * touch the DOM: it all runs in a Web Worker. Puzzles, states and steps are plain
 * data, so they can be posted between threads and stored in IndexedDB.
 */

/** From easy to hard. */
export const difficulties = ['easy', 'medium', 'hard', 'expert', 'extreme'] as const;

export type Difficulty = (typeof difficulties)[number];

/** One choice on the new game screen. Puzzles extend this with their own options. */
export interface Variant {
  id: string;
  /** A version of the rules, if the puzzle has several. Each has its own difficulties. */
  mode?: string;
  /** Missing if nothing is known about how hard its puzzles are. */
  difficulty?: Difficulty;
  size: number;
}

/** One deduction made by a logical solver. Puzzles add the evidence behind it. */
export interface LogicStep<Technique extends string = string> {
  technique: Technique;
}

export interface LogicResult<Step extends LogicStep> {
  /** False if the techniques ran out before the puzzle was finished. */
  solved: boolean;
  steps: Step[];
  /** The most difficult technique used, or null if there were no steps. */
  hardest: Step['technique'] | null;
}

/** How hard one step is to find, with everything that adds to it. */
export interface Rating {
  parts: { reason: string; value: number }[];
  /** How many other useful steps were about as easy to find. */
  options: number;
  /** What the other options take off. */
  relief: number;
  /** What having less of the puzzle left to search takes off. */
  area: number;
  total: number;
}

export type Rated<Step> = Step & { rating: Rating };

/** The difficulty of one route in points, and how its steps add up to it. */
export interface Score {
  total: number;
  /** From the easiest step to the hardest: its place in the route, and the score after it. */
  build: { step: number; after: number }[];
}

export interface Explanation<Step> {
  /** Concise, without being much harder than necessary, if the puzzle has such a route. */
  shortest?: Step[];
  /** Never needs a harder step than necessary. */
  easiest: Step[];
  /**
   * Of the easiest route only, in points. See `score` for the puzzle's own difficulty. Missing if
   * its steps have no points yet.
   */
  score?: Score;
}

/** The mark in a cell, a note, what links two places, the edge of a cell or a clue, by its number. */
export type Mistake =
  | { cell: number }
  | { note: number }
  | { link: number }
  | { edge: number }
  | { clue: number };

export interface PuzzleLogic<Puzzle, State, Move, PuzzleVariant extends Variant = Variant> {
  id: string;
  /** Increase whenever the same seed would give a different puzzle. */
  generatorVersion: number;
  /** For variants whose puzzles changed at another time than the rest. See `versionOf` in `game.ts`. */
  variantVersions?: Readonly<Record<string, number>>;
  /** What can be chosen. */
  variants: readonly PuzzleVariant[];
  /** Variants that were offered before, and which one is closest now. */
  replaced: Readonly<Record<string, string>>;

  /** The same variant, seed and generator version always give the same puzzle. */
  generate(variantId: string, seed: string): Puzzle;

  initialState(puzzle: Puzzle): State;
  /** Returns a new state, or the same object if the move changes nothing. */
  applyMove(puzzle: Puzzle, state: State, move: Move): State;
  isComplete(puzzle: Puzzle, state: State): boolean;
  /** What the player did that contradicts the solution. */
  findMistakes(puzzle: Puzzle, state: State): Mistake[];
  /**
   * Everything involved where the player's marks break a rule in plain sight, such as two equal
   * digits in a row. This is shown at once, so it must follow from applying one rule once, and
   * never depend on the solution. What only turns out wrong after several steps is left out.
   */
  findConflicts?(puzzle: Puzzle, state: State): Mistake[];
  /** Whether a move only writes something down, without getting closer to the solution. */
  isNote(move: Move): boolean;
}

/** For puzzles that can also show how to solve them. */
export interface ExplainedLogic<
  Puzzle,
  State,
  Move,
  Step extends LogicStep = LogicStep,
  PuzzleVariant extends Variant = Variant,
> extends PuzzleLogic<Puzzle, State, Move, PuzzleVariant> {
  /** Routes to the solution worth showing to a person. */
  explain(puzzle: Puzzle): Explanation<Step>;
  /**
   * The easiest step from the player's position that helps to solve it, or null if there is none.
   * It trusts the player's marks, so look for mistakes first.
   */
  findHint(puzzle: Puzzle, state: State): Step | null;
  /**
   * How difficult the puzzle is. From 0, with most puzzles below 5 and the hardest around 10.
   * Can take seconds. Missing if nobody knows yet.
   */
  score?(puzzle: Puzzle): number;
}

/** For puzzles whose steps have points, so that they also have a difficulty. */
export interface RatedLogic<
  Puzzle,
  State,
  Move,
  Step extends LogicStep = LogicStep,
  PuzzleVariant extends Variant = Variant,
> extends ExplainedLogic<Puzzle, State, Move, Step, PuzzleVariant> {
  explain(puzzle: Puzzle): Required<Explanation<Rated<Step>>>;
  score(puzzle: Puzzle): number;
}

/**
 * For code shared by all puzzles, which passes puzzles, states and moves around without
 * looking inside. Each puzzle's own code uses its exact types.
 */
export type AnyPuzzleLogic = PuzzleLogic<any, any, any, any>;
export type AnyExplainedLogic = ExplainedLogic<any, any, any, any, any>;
