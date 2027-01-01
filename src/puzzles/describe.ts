import type { AnyPuzzleModule } from './module';
import type { Difficulty, Rating, Variant } from './types';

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

/**
 * For example "1 blocking + 0.5 starts from a row or column − 0.3 other options". Each puzzle has
 * its own names for what makes a step difficult.
 */
export function describeParts(
  { parts, relief, area }: Rating,
  nameReason: (reason: string) => string,
): string {
  const all = [
    ...parts.map(({ reason, value }) => ({ name: nameReason(reason), value })),
    { name: 'other options', value: -relief },
    { name: 'smaller area to search', value: -area },
  ];
  return all
    .filter(({ value }) => Math.abs(value) >= 0.005)
    .map(({ name, value }, index) => {
      const sign = value < 0 ? ' − ' : index > 0 ? ' + ' : '';
      return `${sign}${round(Math.abs(value))} ${name}`;
    })
    .join('');
}

/** At most two decimals, and none that aren't needed. */
const round = (value: number) => String(Math.round(value * 100) / 100);
