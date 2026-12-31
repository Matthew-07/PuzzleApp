import type { JSX } from 'preact';
import { useMemo } from 'preact/hooks';
import { createRng } from '../../../random';
import { createScene, type Item } from './arrange';
import { drawings } from './drawings';

interface Props {
  size: number;
  areas: readonly number[];
  isLand: (cell: number) => boolean;
}

/** Villages, ponds and trees on the islands. Only for the look. */
export function Scenery({ size, areas, isLand }: Props) {
  const scene = useMemo(() => createScene(size, areas), [size, areas]);
  const land = areas.map((_, cell) => (isLand(cell) ? 1 : 0)).join('');
  /** Every drawing that was made, because the same things show up again and again. */
  const drawn = useMemo(() => new Map<Item, JSX.Element>(), [scene]);

  function draw(item: Item): JSX.Element {
    const { kind, x, y, seed } = item;
    const drawing = drawn.get(item) ?? (
      <g key={`${kind}-${seed}`} class="scenery" transform={`translate(${x} ${y})`}>
        {drawings[kind](createRng(`${seed}`))}
      </g>
    );
    drawn.set(item, drawing);
    return drawing;
  }

  // What is further down stands in front.
  const items = useMemo(() => scene(isLand).sort((a, b) => a.y - b.y), [scene, land]);
  return <>{items.map(draw)}</>;
}
