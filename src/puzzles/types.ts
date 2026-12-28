/**
 * Types shared by every puzzle's logic. Nothing here or in a puzzle's logic may
 * touch the DOM: it all runs in a Web Worker. Puzzles, states and steps are plain
 * data, so they can be posted between threads and stored in IndexedDB.
 */

export type Difficulty = 'easy' | 'medium' | 'hard' | 'expert';

/** One choice on the new game screen. Puzzles extend this with their own options. */
export interface Variant {
  id: string;
  difficulty: Difficulty;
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

export interface PuzzleLogic<
  Puzzle,
  State,
  Move,
  Step extends LogicStep = LogicStep,
  PuzzleVariant extends Variant = Variant,
> {
  id: string;
  /** Increase whenever the same seed would give a different puzzle. */
  generatorVersion: number;
  variants: readonly PuzzleVariant[];

  /** The same variant, seed and generator version always give the same puzzle. */
  generate(variantId: string, seed: string): Puzzle;
  /** Counts solutions exhaustively, stopping at `limit`. */
  countSolutions(puzzle: Puzzle, limit: number): number;
  /** Solves using only human techniques, easiest first. */
  solveLogically(puzzle: Puzzle): LogicResult<Step>;
  /** The steps worth showing to a person, without any that turn out not to matter. */
  explain(puzzle: Puzzle): Step[];

  initialState(puzzle: Puzzle): State;
  /** Returns a new state, or the same object if the move changes nothing. */
  applyMove(puzzle: Puzzle, state: State, move: Move): State;
  isComplete(puzzle: Puzzle, state: State): boolean;
  /** Cells where the player's marks contradict the solution. */
  findMistakes(puzzle: Puzzle, state: State): number[];
}

/**
 * For code shared by all puzzles, which passes puzzles, states and moves around without
 * looking inside. Each puzzle's own code uses its exact types.
 */
export type AnyPuzzleLogic = PuzzleLogic<any, any, any, any, any>;
