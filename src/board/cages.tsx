import { toBaseline } from './geometry';
import './cages.css';

/** How far the outline of a cage is from the edges of its cells. */
const inset = 0.07;

/** Along the top, right, bottom and left of a cell, so that the cell is always on the right. */
const sides = [
  { from: [0, 0], along: [1, 0], inwards: [0, 1], beside: [0, -1] },
  { from: [1, 0], along: [0, 1], inwards: [-1, 0], beside: [1, 0] },
  { from: [1, 1], along: [-1, 0], inwards: [0, -1], beside: [0, 1] },
  { from: [0, 1], along: [0, -1], inwards: [1, 0], beside: [-1, 0] },
] as const;

/** A line around connected cells without holes, a little inside their edges, as an SVG path. */
export function cageOutline(size: number, cells: readonly number[]): string {
  const cage = new Set(cells);
  const has = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < size && y < size && cage.has(y * size + x);

  // Follows the edge clockwise from the top left corner of the first cell, corner by corner.
  const first = Math.min(...cells);
  const start = { x: first % size, y: Math.floor(first / size), side: 0 };
  let { x, y, side } = start;
  const corners: string[] = [];
  do {
    const { from, along, inwards, beside } = sides[side]!;
    /** The cell further along, and the one that the edge would turn around. */
    const [aheadX, aheadY] = [x + along[0], y + along[1]];
    const [cornerX, cornerY] = [aheadX + beside[0], aheadY + beside[1]];
    const isInnerCorner = has(aheadX, aheadY) && has(cornerX, cornerY);
    const isOuterCorner = !has(aheadX, aheadY);
    if (isInnerCorner || isOuterCorner) {
      const turned = (side + (isOuterCorner ? 1 : 3)) % 4;
      const next = sides[turned]!;
      const at = (axis: 0 | 1) =>
        [x, y][axis]! + from[axis] + along[axis] + inset * (inwards[axis] + next.inwards[axis]);
      corners.push(`${at(0)} ${at(1)}`);
      side = turned;
      if (isInnerCorner) [x, y] = [cornerX, cornerY];
    } else [x, y] = [aheadX, aheadY];
  } while (x !== start.x || y !== start.y || side !== start.side);
  return `M${corners.join('L')}z`;
}

interface OutlinesProps {
  /** Of the board, in cells. */
  size: number;
  cages: readonly { cells: readonly number[] }[];
}

/** Dashed lines around cages. */
export function CageOutlines({ size, cages }: OutlinesProps) {
  return <path class="cage-outline" d={cages.map(({ cells }) => cageOutline(size, cells)).join('')} />;
}

/** In the first cell, the label makes way for the round corner of the board. */
const besideCorner = 0.06;

interface LabelsProps {
  size: number;
  /** What each cage says, in the first of its cells. */
  labels: readonly { cell: number; text: string }[];
  /** The numbers of those to point out. */
  broken?: ReadonlySet<number>;
  /** In cells. */
  textSize?: number;
}

/** The numbers of cages, in the corners that digits leave free with `hasLabels`. */
export function CageLabels({ size, labels, broken, textSize = 0.22 }: LabelsProps) {
  return (
    <>
      {labels.map(({ cell, text }, index) => {
        const aside = cell === 0 ? besideCorner : 0;
        const top = Math.floor(cell / size) + 0.085 + aside / 3;
        return (
          <text
            key={cell}
            class={broken?.has(index) ? 'cage-label conflict-text' : 'cage-label'}
            data-label={cell}
            style={{ fontSize: `${textSize}px` }}
            x={(cell % size) + 0.11 + aside}
            y={top + textSize * (0.5 + toBaseline)}
          >
            {text}
          </text>
        );
      })}
    </>
  );
}
