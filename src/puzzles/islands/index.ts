import { filling } from '../filling';
import type { ExplainedLogic, Variant } from '../types';
import { explain, score } from './explain';
import { generatePuzzle } from './generate';
import { applyMove, findMistakes, initialState, isNote } from './play';
import type { IslandsStep } from './steps';
import type { IslandsMove, IslandsPuzzle, IslandsState } from './types';

export type * from './types';

/** Increase whenever the same seed would give a different puzzle, for the boards it is about. */
const generatorVersion = 1;
const hardVersion = 2;

const sizes = [8, 10, 12];

const variants: readonly Variant[] = [
  ...sizes.map((size): Variant => ({ id: `${size}x${size}`, difficulty: 'medium', size })),
  ...sizes.map((size): Variant => ({ id: `hard-${size}x${size}`, difficulty: 'hard', size })),
];
const versionOf = ({ difficulty }: Variant) => (difficulty === 'hard' ? hardVersion : generatorVersion);
/** No longer offered, but their seeds still work. */
const retired: readonly Variant[] = [{ id: '6x6', size: 6 }];

export const islands: ExplainedLogic<IslandsPuzzle, IslandsState, IslandsMove, IslandsStep> = {
  id: 'islands',
  generatorVersion,
  variantVersions: Object.fromEntries(variants.map((each) => [each.id, versionOf(each)])),
  variants,
  replaced: { '6x6': '8x8' },

  generate(variantId, seed) {
    const variant = [...variants, ...retired].find(({ id }) => id === variantId);
    if (!variant) throw new Error(`Unknown Islands variant: ${variantId}`);
    const { size, difficulty } = variant;
    return generatePuzzle({ size, isHard: difficulty === 'hard' }, seed, versionOf(variant));
  },
  explain,
  score,
  initialState,
  applyMove,
  isComplete: filling.isComplete,
  findMistakes,
  isNote,
};
