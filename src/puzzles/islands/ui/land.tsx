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

/** Filled cells as islands: those of one area that share an edge grow together. */
export function Land({ size, areas, isLand, lookOf }: Props) {
  const cells = areas.flatMap((_, cell) => (isLand(cell) ? [cell] : []));
  const isJoined = (a: number, b: number) => areas[a] === areas[b] && isLand(b);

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
      {cells.map((cell) => {
        const look = lookOf(cell);
        return look && <rect key={cell} class={`land-pointer ${look}`} {...place(cell, pointer)} />;
      })}
    </>
  );
}
