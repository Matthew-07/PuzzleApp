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
