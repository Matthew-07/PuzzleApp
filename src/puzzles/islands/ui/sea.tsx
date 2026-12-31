import type { ComponentChildren, JSX } from 'preact';
import { useMemo } from 'preact/hooks';
import { createRng, type Rng } from '../../random';
import { takeTurns } from './scenery/turns';

/**
 * What can be at sea, around the middle of a cell. Colours are only here, as nothing else uses
 * them.
 */
const foam = '#f6fafc';
const hull = '#7b5a42';
const sails = ['#d9795a', '#d9a441', '#5f86a8', '#7d8f5a'];

const Foam = ({ y, width }: { y: number; width: number }) => (
  <path d={wave(0, y, width)} stroke={foam} stroke-width="0.018" fill="none" />
);

const seaDrawings: Record<string, (rng: Rng) => ComponentChildren> = {
  sailboat: (rng) => (
    <>
      <path d="M-.02-.02v-.27" stroke={hull} stroke-width="0.016" />
      <path d="M0-.29q.15 .09 .15 .22h-.15z" fill={foam} />
      <path d="M-.035-.24q-.1 .08-.1 .17h.1z" fill={rng.pick(sails)} />
      <path d="M-.17-.04h.34q-.04 .1-.1 .1h-.15q-.07 0-.09-.1z" fill={hull} />
      <Foam y={0.09} width={0.36} />
    </>
  ),
  rowingBoat: (rng) => (
    <>
      <path d="M-.02 0v-.06h.04v.06z" fill={rng.pick(sails)} />
      <circle cy="-0.08" r="0.026" fill="#e8c39e" />
      <path d="M-.15-.02q.15 .05 .3 0q-.03 .09-.09 .09h-.12q-.06 0-.09-.09z" fill="#a4663f" />
      <path d="M-.04 0l-.1 .1M.05 0l.1 .1" stroke={hull} stroke-width="0.016" />
    </>
  ),
  whale: () => (
    <>
      <path
        d="M-.2 .05q0-.15 .16-.15q.11 0 .15 .08q.05 .02 .06-.07q-.05-.03-.05-.07q.05 0 .07 .03q.02-.03 .07-.03q0 .05-.05 .07q0 .14-.12 .14z"
        fill="#55778f"
      />
      <circle cx="-0.13" cy="-0.02" r="0.01" fill="#22262d" />
      <path
        d="M-.06-.12v-.06q-.02-.05-.06-.04m.06 .04q.02-.05 .06-.04"
        stroke={foam}
        stroke-width="0.016"
        fill="none"
      />
      <Foam y={0.075} width={0.34} />
    </>
  ),
  dolphin: () => (
    <>
      <path
        d="M-.17 .05q.03-.15 .16-.15l.03-.05l.03 .06q.09 .02 .1 .1l.04 .02l-.06 .015q-.04-.07-.12-.06q-.09 .01-.13 .07l-.07 .005z"
        fill="#6d8ea3"
      />
      <Foam y={0.075} width={0.38} />
    </>
  ),
  buoy: () => (
    <>
      <path d="M-.05 .03l.02-.15h.06l.02 .15z" fill="#d0584a" />
      <path d="M-.04-.04h.08l.005 .03h-.09z" fill={foam} />
      <path d="M0-.12v-.05" stroke="#46525d" stroke-width="0.014" />
      <circle cy="-0.18" r="0.018" fill="#f2d15c" />
      <Foam y={0.06} width={0.24} />
    </>
  ),
  rocks: () => (
    <>
      <path d="M-.13 .04q0-.12 .07-.13q.06 .01 .07 .13zM.02 .05q.01-.07 .05-.08t.06 .08z" fill="#8f979a" />
      <path d="M-.06-.09q.06 .01 .07 .13h-.05z" fill="#737b80" />
      <Foam y={0.06} width={0.34} />
    </>
  ),
  turtle: () => (
    <>
      <path
        d="M-.07-.04l-.06-.06M.05-.05l.05-.07M-.07 .04l-.05 .05M.05 .04l.05 .05"
        stroke="#7fa05c"
        stroke-width="0.035"
        stroke-linecap="round"
      />
      <circle cx="0.12" r="0.03" fill="#7fa05c" />
      <ellipse rx="0.095" ry="0.075" fill="#5f7f45" />
      <path d="M-.05 0l.03-.04h.05l.03 .04l-.03 .04h-.05z" fill="#86a565" />
    </>
  ),
  fish: () => (
    <path
      d="M-.12-.05q.06-.04 .11 0q-.05 .04-.11 0l-.035-.025v.05zM.03 .02q.06-.04 .11 0q-.05 .04-.11 0l-.035-.025v.05zM-.07 .08q.06-.04 .11 0q-.05 .04-.11 0l-.035-.025v.05z"
      fill="#7199b5"
    />
  ),
};

/** How far apart boats and animals are, in cells, and one for how many cells there can be. */
const spacing = 2.3;
const cellsForEach = 8;
/** Cells with a number have their waves further from it. */
const besideNumber = 0.14;

function wave(x: number, y: number, width: number): string {
  return `M${x - width / 2} ${y}q${width / 4}-.08 ${width / 2} 0t${width / 2} 0`;
}

/** What every cell shows if it turns out to be sea. It doesn't depend on the solution. */
function planSea(size: number, areas: readonly number[]): JSX.Element[] {
  const rng = createRng(`sea/${size}/${areas.join()}`);
  const isFirst = (cell: number) => areas.indexOf(areas[cell]!) === cell;
  const distance = (a: number, b: number) =>
    Math.hypot((a % size) - (b % size), Math.floor(a / size) - Math.floor(b / size));
  const chosen: number[] = [];
  for (const cell of rng.shuffle([...areas.keys()])) {
    if (chosen.length >= areas.length / cellsForEach) break;
    if (!isFirst(cell) && chosen.every((other) => distance(cell, other) > spacing)) chosen.push(cell);
  }
  const next = takeTurns(Object.values(seaDrawings), rng);
  return areas.map((_, cell) => {
    const [x, y] = [cell % size, Math.floor(cell / size)];
    if (chosen.includes(cell)) {
      const isFlipped = rng.int(2) === 0;
      return (
        <g transform={`translate(${x + 0.5} ${y + 0.52}) scale(${isFlipped ? -1 : 1} 1)`}>{next()(rng)}</g>
      );
    }
    const shift = isFirst(cell) ? besideNumber : 0;
    const somewhere = () => x + 0.38 + shift + rng.int(24) / 100;
    const top = y + 0.3 + shift + rng.int(15) / 100;
    const second = rng.int(3) > 0 ? wave(somewhere(), top + 0.27, 0.26) : '';
    return <path class="waves" d={wave(somewhere(), top, 0.32) + second} />;
  });
}

interface Props {
  size: number;
  areas: readonly number[];
  isLand: (cell: number) => boolean;
  /** Whether a cell without land is known to have none. */
  isSea: (cell: number) => boolean;
  /** Something that lies on the water, but below what is on it. */
  children?: ComponentChildren;
}

/** Deeper water with waves where there is no island, and here and there something on it. */
export function Sea({ size, areas, isLand, isSea, children }: Props) {
  const plan = useMemo(() => planSea(size, areas), [size, areas]);
  const cells = [...areas.keys()].filter((cell) => !isLand(cell) && isSea(cell));
  // Also below the islands, whose shore doesn't fill their cells.
  const water = [...areas.keys()].filter((cell) => isLand(cell) || isSea(cell));
  return (
    <>
      <rect class="sea-open" width={size} height={size} />
      <path
        class="sea-known"
        d={water.map((cell) => `M${cell % size} ${Math.floor(cell / size)}h1v1h-1z`).join('')}
      />
      {children}
      {cells.map((cell) => (
        <g key={cell} class="mark-sea" data-cell={cell}>
          {plan[cell]}
        </g>
      ))}
    </>
  );
}
