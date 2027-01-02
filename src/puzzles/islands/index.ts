import { filling } from '../filling';
import type { Difficulty, ExplainedLogic, Variant } from '../types';
import { explain, score } from './explain';
import { generatePuzzle } from './generate';
import { findHint } from './hint';
import { applyMove, findMistakes, initialState, isNote } from './play';
import type { IslandsStep } from './steps';
import type { IslandsMove, IslandsPuzzle, IslandsState } from './types';

export type * from './types';

/** Increase whenever the same seed would give a different puzzle. */
const generatorVersion = 4;

interface Level {
  difficulty: Difficulty;
  /** Before the size in the ID. */
  prefix: string;
  /** Whether it may take looking at two areas together. */
  isHard: boolean;
  /**
   * How many long waits to expect, see `expectWaits`. The same for every size, so that a level
   * means the same. Each is twice as much at most, with room between them.
   */
  scores: readonly [lowest: number, highest: number];
}

const levels: readonly Level[] = [
  { difficulty: 'medium', prefix: '', isHard: false, scores: [0.19, 0.4] },
  { difficulty: 'hard', prefix: 'hard-', isHard: true, scores: [0.6, 1.1] },
  { difficulty: 'expert', prefix: 'expert-', isHard: true, scores: [1.5, 2.8] },
];
const sizes = [8, 10, 12];

const variants: readonly Variant[] = levels.flatMap(({ difficulty, prefix }) =>
  sizes.map((size): Variant => ({ id: `${prefix}${size}x${size}`, difficulty, size })),
);
/** No longer offered, but its seeds still work. */
const retired = { id: '6x6', size: 6, version: 1 };

export const islands: ExplainedLogic<IslandsPuzzle, IslandsState, IslandsMove, IslandsStep> = {
  id: 'islands',
  generatorVersion,
  variantVersions: { [retired.id]: retired.version },
  variants,
  replaced: { '6x6': '8x8' },

  generate(variantId, seed) {
    if (variantId === retired.id) {
      const { size, version } = retired;
      return generatePuzzle({ size, isHard: false }, `islands/${version}/${size}/${seed}`);
    }
    const variant = variants.find(({ id }) => id === variantId);
    const level = levels.find(({ difficulty }) => difficulty === variant?.difficulty);
    if (!variant || !level) throw new Error(`Unknown Islands variant: ${variantId}`);
    return generatePuzzle(
      { size: variant.size, isHard: level.isHard, scores: level.scores },
      `islands/${generatorVersion}/${variantId}/${seed}`,
    );
  },
  explain,
  findHint,
  score,
  initialState,
  applyMove,
  isComplete: filling.isComplete,
  findMistakes,
  isNote,
};
