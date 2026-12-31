import type { PanelProps } from '../../module';
import { toBaseline } from '../../../board/geometry';
import type { IslandsMove, IslandsPuzzle, IslandsState } from '../types';

/** For choosing which sizes the island of the selected area can have. */
export function SizePanel({
  puzzle,
  state,
  selection: area,
  onMove,
}: PanelProps<IslandsPuzzle, IslandsState, IslandsMove>) {
  const chosen = state.sizes[area]!;
  const largest = puzzle.areas.filter((each) => each === area).length;
  const toggle = (size: number) =>
    chosen.includes(size)
      ? chosen.filter((each) => each !== size)
      : [...chosen, size].sort((a, b) => a - b);

  return (
    <div class="sizes" role="group" aria-label="Possible sizes of this island">
      {Array.from({ length: largest }, (_, index) => index + 1).map((size) => (
        <button
          key={size}
          class="size"
          aria-pressed={chosen.includes(size)}
          onClick={() => onMove({ area, sizes: toggle(size) })}
        >
          {size}
        </button>
      ))}
    </div>
  );
}

const textSize = 0.36;
const smallSize = 0.25;
const perRow = 3;
/** Two rows. More than that says little, so the rest is left out. */
const mostShown = 6;

interface Props {
  /** One that is given, or those the player wrote down. */
  sizes: readonly number[];
  /** An extra class to change how it looks. */
  look: string;
  /** Points out a single size. */
  isCircled?: boolean | undefined;
  x: number;
  y: number;
}

/** The size of an area's island in the corner of a cell, or several small ones. */
export function Sizes({ sizes, look, isCircled, x, y }: Props) {
  const isOne = sizes.length === 1;
  const size = isOne ? textSize : smallSize;
  const shown = sizes.length > mostShown ? [...sizes.slice(0, mostShown - 1), '…'] : sizes;
  const rows = [shown.slice(0, perRow), shown.slice(perRow)].filter(({ length }) => length > 0);
  return (
    <>
      {isCircled && (
        <rect
          class="size-circle"
          x={x + 0.04}
          y={y + 0.07}
          width={sizes[0]! > 9 ? 0.6 : 0.4}
          height="0.4"
          rx="0.2"
        />
      )}
      {rows.map((row, index) => (
        <text
          key={index}
          class={`area-number ${look}`}
          style={{ fontSize: `${size}px` }}
          x={x + 0.13}
          y={y + 0.09 + size * (0.5 + index + toBaseline)}
        >
          {row.join(' ')}
        </text>
      ))}
    </>
  );
}
