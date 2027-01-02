import type { StepPage } from '../../module';
import { readBoard } from '../hint';
import { applyStep } from '../logic';
import { findPlacements, placeRound, startProgress, tidyUp, type Placement, type Progress } from '../progress';
import { isDeduction } from '../prune';
import type { Rating } from '../../types';
import { explainWhatIf, type Link } from '../what-if';
import type { ParksMove, ParksPuzzle, ParksState, ParksStep } from '../types';
import { describeRating, nameStep } from './describe';

/** One picture of the solution: a deduction, some placements, or both. */
export interface ParksPage extends StepPage {
  step: ParksStep | null;
  /** The marks already on the board. */
  pieces: number[];
  crosses: number[];
  /**
   * Pieces that can be placed as a result. Each round only becomes possible after the one
   * before, and only the last page has more than one.
   */
  rounds: Placement[][];
  /** Cells ruled out by the new pieces: those touching them, and the rest of full groups. */
  consequences: number[];
  /** For a what-if: its reasoning. Each link has a picture, before the one of the result. */
  links: Link[];
}

/**
 * Arranges the solver's steps into pages. The solver places one piece at a time, but a
 * reader can take in every piece that a deduction makes possible along with it, and once
 * only placements are left, all of those together.
 */
export function createPages(
  puzzle: ParksPuzzle,
  steps: readonly (ParksStep & { rating?: Rating })[],
): ParksPage[] {
  const progress = startProgress(puzzle);
  const pages: ParksPage[] = [];

  const addPage = (title: string, step: (ParksStep & { rating?: Rating }) | null, maxRounds: number) =>
    pages.push(turnPage(progress, title, step, maxRounds));

  const deductions = steps.filter(isDeduction);
  const addPlacements = () => {
    while (findPlacements(progress).length > 0) addPage('Placing trees', null, 1);
  };
  if (deductions.length > 0) addPlacements();
  deductions.forEach((step, index) => {
    addPage(nameStep(step), step, 1);
    if (index < deductions.length - 1) addPlacements();
  });
  if (findPlacements(progress).length > 0) addPage('Finishing', null, Infinity);
  return pages;
}

/** Applies the changes and returns a page that shows them. */
function turnPage(
  progress: Progress,
  title: string,
  step: (ParksStep & { rating?: Rating }) | null,
  maxRounds: number,
): ParksPage {
  const pieces = [...progress.pieces];
  const wasOpen = [...progress.open];
  const links = step?.whatIf ? explainWhatIf(progress, step.whatIf) : [];
  if (step) {
    applyStep(progress, step);
    tidyUp(progress);
  }
  const rounds: Placement[][] = [];
  while (rounds.length < maxRounds) {
    const round = findPlacements(progress);
    if (round.length === 0) break;
    placeRound(progress, round);
    rounds.push(round);
  }
  const shown = new Set([...progress.pieces, ...(step?.eliminated ?? [])]);
  return {
    title,
    // The result only needs one of its own if something follows from it.
    pictures: links.length + (links.length === 0 || rounds.length > 0 ? 1 : 0),
    links,
    rating: step?.rating ?? null,
    ratingText: step?.rating ? describeRating(step.rating) : '',
    step,
    pieces,
    crosses: wasOpen.flatMap((open, cell) => (open || pieces.includes(cell) ? [] : [cell])),
    rounds,
    consequences: wasOpen.flatMap((open, cell) =>
      open && !progress.open[cell] && !shown.has(cell) ? [cell] : [],
    ),
  };
}

/** A step from what the player has on the board. */
export const createHintPage = (
  puzzle: ParksPuzzle,
  state: ParksState,
  step: ParksStep,
): ParksPage =>
  turnPage(readBoard(puzzle, state), isDeduction(step) ? nameStep(step) : 'Placing trees', step, 0);

export const movesFor = ({ step }: ParksPage): ParksMove[] => [
  { cells: step?.placed ?? [], mark: 'piece' },
  { cells: step?.eliminated ?? [], mark: 'cross' },
];
