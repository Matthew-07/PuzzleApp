/**
 * A recording of one puzzle being played, for finding out how difficult things really are.
 *
 * It keeps what happened, not what it might mean: which steps were taken, what was a slip
 * and which pauses to leave out is worked out later, and can be worked out again as the
 * solver improves. So never leave something out here because it looks unimportant.
 */
export interface Solve {
  format: 1;
  id: string;
  /** Random, and the same for everything recorded on one device. Not linked to a person. */
  player: string;
  puzzleId: string;
  variantId: string;
  seed: string;
  generatorVersion: number;
  /** In full, as a later generator may make another one from the same seed. */
  puzzle: unknown;
  /** Moves made for the player before the start. */
  setup: unknown[];
  start: SolveStart;
  /** Real time in milliseconds since 1970. Event times count from here. */
  startedAt: number;
  /** Minutes to add to UTC for the player's own time, for effects such as the time of day. */
  utcOffset: number;
  events: SolveEvent[];
}

export interface SolveStart {
  /**
   * Chosen as a new game, as a test puzzle or by its seed, or the same puzzle again, also from
   * a step.
   */
  source: 'new' | 'test' | 'seed' | 'again' | 'step';
  /** Whether the player had seen the score, which could affect how hard it feels. */
  scoreShown: boolean;
}

/**
 * `at` is real time in milliseconds since the start, and goes on while the player is away.
 * The events around that tell how long it was.
 */
export type SolveEvent = { at: number } & SolveAction;

export type SolveAction =
  /** The board appeared, also after closing the app. Each launch of it is one `session`. */
  | { type: 'open'; session: string; build: string; screen: [width: number, height: number] }
  /** The board went away, to another screen of the app. */
  | { type: 'leave' }
  /** The app went to the background, or came back. */
  | { type: 'hidden' | 'visible' }
  /** The player used the pause button. */
  | { type: 'pause' | 'resume' }
  | { type: 'settings'; autoCross: boolean }
  /** A finger or mouse button, at a place from 0 to 1 across and down the board. */
  | { type: 'down' | 'up'; x: number; y: number }
  /**
   * If it `joinsLast`, undo takes the move before it back as well. One that a hint filled in can be
   * a list of moves, which undo takes back together.
   */
  | { type: 'move'; move: unknown; joinsLast?: true; isHint?: true }
  /** The player asked where to look, or for the whole step. */
  | { type: 'hint'; shown: 'place' | 'step'; technique: string }
  | { type: 'undo' | 'redo' }
  /** The player turned the puzzle's extra tool on or off, such as outlining for Parks. */
  | { type: 'tool'; on: boolean }
  | { type: 'check'; mistakes: number }
  /** The player went to see the solving steps, and with them the score. */
  | { type: 'steps' }
  | { type: 'solved' }
  /** The last answer to a question counts. */
  | { type: 'answer'; question: 'felt'; answer: number }
  | { type: 'answer'; question: 'distracted'; answer: 'no' | 'some' | 'much' }
  | { type: 'answer'; question: 'note'; answer: string }
  /** What the player spotted after a long pause that ended with event number `event`. */
  | { type: 'answer'; question: 'spotted'; answer: string; event: number };

/** What is saved to a file or sent. */
export interface SolveExport {
  format: 1;
  exportedAt: number;
  solves: Solve[];
}
