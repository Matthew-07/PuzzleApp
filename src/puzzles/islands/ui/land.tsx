import { useId, useMemo } from 'preact/hooks';
import { meadowPaths } from './scenery/meadows';
import { Scenery } from './scenery/scenery';

/** How far the shore, the grass and what is pointed out stay inside their cells. */
const shore = { inset: 0.07, corner: 0.28 };
const grass = { inset: 0.17, corner: 0.2 };
const pointer = { inset: 0.25, corner: 0.14 };

interface Props {
  size: number;
  areas: readonly number[];
  isLand: (cell: number) => boolean;
  /** An extra class to point a cell out, or nothing. */
  lookOf: (cell: number) => string;
}

/**
 * Filled cells as islands: those of one area that share an edge grow together, and get villages
 * and trees as they do. What is pointed out is on top of those.
 */
export function Land({ size, areas, isLand, lookOf }: Props) {
  const cells = areas.flatMap((_, cell) => (isLand(cell) ? [cell] : []));
  const isJoined = (a: number, b: number) => areas[a] === areas[b] && isLand(b);

  const clip = useId();
  const meadows = useMemo(() => meadowPaths(size, areas.join()), [size, areas]);

  /** What closes the gaps between cells, drawn below them. */
  function join(inset: number): string {
    const [long, wide] = [2 * inset, 1 - 2 * inset];
    return cells
      .map((cell) => {
        const [x, y] = [cell % size, Math.floor(cell / size)];
        const right = x < size - 1 && isJoined(cell, cell + 1);
        const down = isJoined(cell, cell + size);
        // Covers the round corners on both sides.
        const across = right ? `M${x + 0.5} ${y + inset}h1v${wide}h-1z` : '';
        const along = down ? `M${x + inset} ${y + 0.5}h${wide}v1h${-wide}z` : '';
        const isSquare = right && down && isJoined(cell, cell + size + 1);
        const middle = `M${x + 1 - inset} ${y + 1 - inset}h${long}v${long}h${-long}z`;
        return across + along + (isSquare ? middle : '');
      })
      .join('');
  }

  /** A round cell as part of a path. */
  function round(cell: number, { inset, corner }: typeof shore): string {
    const [x, y] = [(cell % size) + inset, Math.floor(cell / size) + inset];
    const side = 1 - 2 * inset - 2 * corner;
    const turn = (dx: number, dy: number) => `a${corner} ${corner} 0 0 1 ${dx} ${dy}`;
    return (
      `M${x + corner} ${y}h${side}${turn(corner, corner)}v${side}${turn(-corner, corner)}` +
      `h${-side}${turn(-corner, -corner)}v${-side}${turn(corner, -corner)}z`
    );
  }

  const place = (cell: number, { inset, corner }: typeof shore) => ({
    x: (cell % size) + inset,
    y: Math.floor(cell / size) + inset,
    width: 1 - 2 * inset,
    height: 1 - 2 * inset,
    rx: corner,
  });

  return (
    <>
      <g class="shore">
        <path d={join(shore.inset)} />
        {cells.map((cell) => (
          <rect key={cell} {...place(cell, shore)} />
        ))}
      </g>
      <path class="grass" d={join(grass.inset)} />
      {cells.map((cell) => (
        <rect key={cell} class="mark-filled grass" data-cell={cell} {...place(cell, grass)} />
      ))}
      <clipPath id={clip}>
        <path d={join(grass.inset) + cells.map((cell) => round(cell, grass)).join('')} />
      </clipPath>
      <g clip-path={`url(#${clip})`}>
        <path class="meadow-light" d={meadows.light} />
        <path class="meadow-dark" d={meadows.dark} />
      </g>
      <Scenery size={size} areas={areas} isLand={isLand} />
      {cells.map((cell) => {
        const look = lookOf(cell);
        return look && <rect key={cell} class={`land-pointer ${look}`} {...place(cell, pointer)} />;
      })}
    </>
  );
}
