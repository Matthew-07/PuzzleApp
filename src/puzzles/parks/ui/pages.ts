import type { StepPage } from '../../module';
import { describeGroup } from '../grid';
import { applyStep } from '../logic';
import { openCells, placePiece, ruleOut, startProgress, type Progress } from '../progress';
import type { Group, ParksPuzzle, ParksStep } from '../types';
import { nameTechnique } from './describe';

/** A group whose open cells are exactly as many as the pieces it needs. */
export interface Placement {
  group: Group;
  cells: number[];
}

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
}

const tidying = new Set(['neighbours', 'complete']);

/**
 * Arranges the solver's steps into pages. The solver places one piece at a time, but a
 * reader can take in every piece that a deduction makes possible along with it, and once
 * only placements are left, all of those together.
 */
export function createPages(puzzle: ParksPuzzle, steps: readonly ParksStep[]): ParksPage[] {
  const progress = startProgress(puzzle);
  const pages: ParksPage[] = [];

  /** Applies the changes and adds a page that shows them. */
  function addPage(title: string, step: ParksStep | null, maxRounds: number): void {
    const pieces = [...progress.pieces];
    const wasOpen = [...progress.open];
    if (step) {
      applyStep(progress, step);
      tidyUp(progress);
    }
    const rounds: Placement[][] = [];
    while (rounds.length < maxRounds) {
      const round = findPlacements(progress);
      if (round.length === 0) break;
      // With several pieces per group, two groups can need the same cell.
      for (const cell of new Set(round.flatMap(({ cells }) => cells))) placePiece(progress, cell);
      tidyUp(progress);
      rounds.push(round);
    }
    const shown = new Set([...progress.pieces, ...(step?.eliminated ?? [])]);
    pages.push({
      title,
      step,
      pieces,
      crosses: wasOpen.flatMap((open, cell) => (open || pieces.includes(cell) ? [] : [cell])),
      rounds,
      consequences: wasOpen.flatMap((open, cell) =>
        open && !progress.open[cell] && !shown.has(cell) ? [cell] : [],
      ),
    });
  }

  const deductions = steps.filter(({ technique }) => technique !== 'fill' && !tidying.has(technique));
  const addPlacements = () => {
    while (findPlacements(progress).length > 0) addPage('Placing pieces', null, 1);
  };
  if (deductions.length > 0) addPlacements();
  deductions.forEach((step, index) => {
    addPage(nameTechnique(step.technique), step, 1);
    if (index < deductions.length - 1) addPlacements();
  });
  if (findPlacements(progress).length > 0) addPage('Finishing', null, Infinity);
  return pages;
}

function tidyUp(progress: Progress): void {
  for (const piece of progress.pieces) ruleOut(progress, progress.grid.neighbours[piece]!);
  progress.needed.forEach((count, group) => {
    if (count === 0) ruleOut(progress, openCells(progress, group));
  });
}

/** Every piece that can be placed right now. Each cell is listed under one group only. */
function findPlacements(progress: Progress): Placement[] {
  const { grid, needed } = progress;
  const placements: Placement[] = [];
  const covered = new Set<number>();
  // Regions come last in the numbering but are the easiest to see.
  for (let group = needed.length - 1; group >= 0; group--) {
    const cells = openCells(progress, group);
    if (needed[group]! <= 0 || cells.length !== needed[group]) continue;
    if (cells.every((cell) => covered.has(cell))) continue;
    placements.push({ group: describeGroup(grid.size, group), cells });
    for (const cell of cells) covered.add(cell);
  }
  return placements;
}
