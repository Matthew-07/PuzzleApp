/** The lines between all cells of a square board, as an SVG path. */
export function gridPath(size: number): string {
  let path = '';
  for (let line = 1; line < size; line++) path += `M${line} 0v${size}M0 ${line}h${size}`;
  return path;
}

/** The borders between areas, as an SVG path. `areas` has the area of each cell. */
export function borderPath(size: number, areas: readonly number[]): string {
  let path = '';
  areas.forEach((area, cell) => {
    const row = Math.floor(cell / size);
    const column = cell % size;
    if (column < size - 1 && areas[cell + 1] !== area) path += `M${column + 1} ${row}v1`;
    if (row < size - 1 && areas[cell + size] !== area) path += `M${column} ${row + 1}h1`;
  });
  return path;
}

/** How far from a bend in a band its rounding starts. */
const rounding = 0.07;

/**
 * A band along the inside of a group of cells, where it meets the rest of the board but not
 * the outside of it, as an SVG path to fill. The border drawn over it hides half its own width.
 *
 * Where the group goes around a corner, a diagonal cut narrows the band down to nothing, just
 * where it touches the outside of the border. So neither sticks out past the other.
 */
export function innerEdgePath(
  size: number,
  group: ReadonlySet<number>,
  { width, border }: { width: number; border: number },
): string {
  /** Where the cut touches the round corner of the border, both ways from the grid point. */
  const touching = border / 2 / Math.SQRT2;
  let path = '';
  for (const cell of group) {
    const [x, y] = [cell % size, Math.floor(cell / size)];
    const has = (dx: number, dy: number) =>
      x + dx >= 0 && x + dx < size && group.has(cell + dy * size + dx);
    // Out of the cell, and along that side of it. Always turned the same way, so that bands
    // that overlap in a corner add up.
    for (const [outX, outY] of [[0, -1], [1, 0], [0, 1], [-1, 0]] as const) {
      const [alongX, alongY] = [-outY, outX];
      const isBoardEdge = x + outX < 0 || x + outX >= size || y + outY < 0 || y + outY >= size;
      if (isBoardEdge || has(outX, outY)) continue;

      /** The corners at one end, from the border inwards. The third to fifth are one bend. */
      const cornersAt = (end: 1 | -1) => {
        const at = (beyond: number, inwards: number) => {
          const along = end * (0.5 + beyond);
          const out = 0.5 - inwards;
          return `${x + 0.5 + along * alongX + out * outX} ${y + 0.5 + along * alongY + out * outY}`;
        };
        const goesAround =
          has(end * alongX, end * alongY) && has(outX + end * alongX, outY + end * alongY);
        if (!goesAround) return [at(0, 0), at(0, 0), at(0, width), at(0, width), at(0, width)];
        const bend = 2 * touching - width;
        const diagonal = rounding / Math.SQRT2;
        return [
          at(0, 0),
          at(touching, touching),
          at(bend + diagonal, width - diagonal),
          at(bend, width),
          at(bend - rounding, width),
        ];
      };
      const [a, b, c, d, e] = cornersAt(1);
      const [f, g, h, i, j] = cornersAt(-1);
      path += `M${a}L${b}L${c}Q${d} ${e}L${j}Q${i} ${h}L${g}L${f}z`;
    }
  }
  return path;
}
