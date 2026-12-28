import { describe, expect, it } from 'vitest';
import { countSolutions } from '../src/puzzles/parks/exhaustive';
import { createBoard } from '../src/puzzles/parks/generate';
import { applyStep, levels, solveLogically } from '../src/puzzles/parks/logic';
import {
  commonCells,
  openCells,
  placePiece,
  ruleOut,
  startProgress,
  waysFor,
  type Progress,
} from '../src/puzzles/parks/progress';
import type { Group, ParksVariant } from '../src/puzzles/parks';
import { createRng } from '../src/puzzles/random';
import { regionSize } from './parks-variants';

/** Places a piece and clears up after it, as a player would. */
function placeAndTidy(progress: Progress, cell: number): void {
  placePiece(progress, cell);
  ruleOut(progress, progress.grid.neighbours[cell]!);
  for (const group of progress.grid.groupsOf[cell]!) {
    if (progress.needed[group] === 0) ruleOut(progress, openCells(progress, group));
  }
}

const numberOf = (size: number, { kind, index }: Group) =>
  ['row', 'column', 'region'].indexOf(kind) * size + index;

function boards(size: number, k: number, count: number) {
  const variant: ParksVariant = { id: '', difficulty: 'hard', size, k };
  const found = [];
  for (let index = 0; found.length < count; index++) {
    const puzzle = createBoard(variant, createRng(`boards/${size}/${k}/${index}`));
    if (puzzle) found.push(puzzle);
  }
  return found;
}

/** Checks boards of one size. Each size has its own file so that they run in parallel. */
export function testBoards(size: number, k: number, count: number): void {
  describe(`generated ${size}×${size} boards with ${k} per group`, () => {
    const puzzles = boards(size, k, count);

    it('have connected regions, k pieces in each, and one solution', () => {
      for (const puzzle of puzzles) {
        const perRegion = new Array(size).fill(0);
        for (const cell of puzzle.solution) perRegion[puzzle.regions[cell]!]++;
        expect(perRegion).toEqual(new Array(size).fill(k));
        for (let id = 0; id < size; id++) expect(regionSize(puzzle, id)).toBeGreaterThanOrEqual(k);
        expect(countSolutions(puzzle, 2)).toBe(1);
      }
    });

    it('end in the same position whichever steps are taken', { timeout: 60_000 }, () => {
      const rng = createRng('routes');
      for (const puzzle of puzzles) {
        const usual = startProgress(puzzle);
        for (const step of solveLogically(puzzle).steps) applyStep(usual, step);

        const wandering = startProgress(puzzle);
        for (;;) {
          // Any step from any level, not only the easiest.
          const steps = rng
            .shuffle([...levels])
            .map((find) => find(wandering))
            .find((found) => found.length > 0);
          if (!steps) break;
          applyStep(wandering, rng.pick(steps));
        }
        expect(wandering.open).toEqual(usual.open);
        expect([...wandering.pieces].sort()).toEqual([...usual.pieces].sort());
      }
    });

    it('records what-ifs that really end in a contradiction', () => {
      let found = 0;
      for (const puzzle of puzzles) {
        const progress = startProgress(puzzle);
        for (const step of solveLogically(puzzle).steps) {
          if (step.whatIf) {
            found++;
            const { cell, forced, contradiction } = step.whatIf;
            const imagined = {
              ...progress,
              open: [...progress.open],
              pieces: [...progress.pieces],
              needed: [...progress.needed],
              ways: new Map(),
            };
            placeAndTidy(imagined, cell);
            for (const piece of forced) {
              const ways = waysFor(imagined, numberOf(size, piece.group));
              expect(commonCells(ways)).toContain(piece.cell);
              placeAndTidy(imagined, piece.cell);
            }
            const stuck = numberOf(size, contradiction);
            expect(imagined.needed[stuck]).toBeGreaterThan(0);
            expect(waysFor(imagined, stuck)).toEqual([]);
          }
          applyStep(progress, step);
        }
      }
      expect(found).toBeGreaterThan(0);
    });
  });
}
