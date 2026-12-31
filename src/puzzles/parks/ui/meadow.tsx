import { useMemo } from 'preact/hooks';
import { createRng } from '../../random';
import type { ParksPuzzle } from '../types';

/** Five petals in a ring around 0, 0, as one path. */
const petals = [0, 1, 2, 3, 4]
  .map((index) => {
    const angle = (index / 5) * 2 * Math.PI;
    const [x, y, radius] = [Math.cos(angle) * 0.083, Math.sin(angle) * 0.083, 0.066];
    return `M${x - radius} ${y}a${radius} ${radius} 0 1 1 ${2 * radius} 0a${radius} ${radius} 0 1 1${-2 * radius} 0z`;
  })
  .join('');

const parkColour = (puzzle: ParksPuzzle, cell: number) => ({
  '--park': `var(--region-${puzzle.regions[cell]})`,
});

interface FlowerProps {
  puzzle: ParksPuzzle;
  cell: number;
  isAutomatic: boolean;
}

/** Stands for a cross. Paler than the park, but in its colour, so that trees stand out. */
export function Flower({ puzzle, cell, isAutomatic }: FlowerProps) {
  const { size } = puzzle;
  const place = `translate(${(cell % size) + 0.5} ${Math.floor(cell / size) + 0.5})`;
  return (
    <g
      class={`mark-flower ${isAutomatic ? 'mark-automatic' : ''}`}
      data-cell={cell}
      style={parkColour(puzzle, cell)}
      // The player's own are a little larger, because only those can be taken away.
      transform={`${place} rotate(${(cell * 37) % 72}) scale(${isAutomatic ? 0.9 : 1.04})`}
    >
      <path d={petals} />
      <circle class="flower-heart" r="0.05" />
    </g>
  );
}

/** Where blades of grass stand in a cell, more or less. */
const tufts = [
  [0.14, 0.21],
  [0.62, 0.17],
  [0.08, 0.63],
  [0.38, 0.87],
  [0.74, 0.71],
] as const;

/** Grass in the cells that have a tree or flower, so that the others stand out. */
export function Grass({ puzzle, isGrown }: { puzzle: ParksPuzzle; isGrown: (cell: number) => boolean }) {
  const { size, regions } = puzzle;
  const cells = useMemo(
    () =>
      regions.map((_, cell) => {
        const [column, row] = [cell % size, Math.floor(cell / size)];
        const rng = createRng(`grass/${cell}`);
        const blades = tufts.map(([left, top]) => {
          const at = `M${column + left + rng.int(18) / 100} ${row + top + rng.int(12) / 100}`;
          const height = 0.08 + rng.int(4) / 100;
          const side = `${height / 3}-${height * 0.75}`;
          return `${at}q0-${height / 2}-${side}${at}v-${height}${at}q0-${height / 2} ${side}`;
        });
        return (
          <g key={cell} style={parkColour(puzzle, cell)}>
            <path class="park-grown" d={`M${column} ${row}h1v1h-1z`} />
            <path class="park-blades" d={blades.join('')} />
          </g>
        );
      }),
    [puzzle],
  );
  return <>{cells.filter((_, cell) => isGrown(cell))}</>;
}
