import type { AnyPuzzleModule } from './module';
import type { Difficulty, Variant } from './types';

export const difficultyNames: Record<Difficulty, string> = {
  easy: 'Easy',
  medium: 'Medium',
  hard: 'Hard',
  expert: 'Expert',
  extreme: 'Extreme',
};

/** For example "Hard 9×9, two per row". Variants that are no longer offered only have an ID. */
export function nameVariant({ logic, modes, describeVariant }: AnyPuzzleModule, id: string): string {
  const variants: readonly Variant[] = logic.variants;
  const variant = variants.find((each) => each.id === id);
  if (!variant) return id;
  const { difficulty, mode } = variant;
  const board = [difficulty && difficultyNames[difficulty], describeVariant(variant)];
  const modeName = modes?.options.find(({ value }) => value === mode)?.description;
  return [board.filter(Boolean).join(' '), modeName].filter(Boolean).join(', ');
}
