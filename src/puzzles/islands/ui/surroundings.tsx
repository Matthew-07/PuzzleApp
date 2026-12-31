import { innerEdgePath } from '../../../board/lines';

/** The border is as wide as `.board-borders` in the styles. */
const edge = { width: 0.15, border: 0.085 };

interface Props {
  size: number;
  areas: readonly number[];
  /** The area whose sizes are open. */
  area: number;
  neighbours: ReadonlySet<number>;
}

/**
 * Deeper water in an area and those around it, with an edge towards the rest of the board.
 * Neighbours can wind far away, and so can their numbers.
 */
export function Surroundings({ size, areas, area, neighbours }: Props) {
  const cellsIn = (isPart: (each: number) => boolean) =>
    areas.flatMap((each, cell) => (isPart(each) ? [cell] : []));
  const selected = cellsIn((each) => each === area);
  const around = cellsIn((each) => neighbours.has(each));
  const cover = (cells: readonly number[]) =>
    cells.map((cell) => `M${cell % size} ${Math.floor(cell / size)}h1v1h-1z`).join('');
  return (
    <>
      <path class="area-beside" d={cover(around)} />
      <path class="area-selected" d={cover(selected)} />
      <path
        class="area-edge"
        d={innerEdgePath(size, new Set([...selected, ...around]), edge)}
      />
    </>
  );
}
