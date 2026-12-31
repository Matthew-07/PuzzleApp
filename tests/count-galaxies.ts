/**
 * Every way to divide a board into galaxies around some dots, up to a limit. For each dot it lists
 * the cells of its galaxy. It tries every dot for the cell with the fewest left, and shares no
 * code with the solver.
 */
export function findDivisions(
  size: number,
  dots: readonly { x: number; y: number }[],
  limit = Infinity,
): number[][][] {
  const owners = new Array<number>(size * size).fill(-1);
  const divisions: number[][][] = [];
  dots.forEach(({ x, y }, dot) => {
    for (let row = 0; row < size; row++) {
      for (let column = 0; column < size; column++) {
        // The middle of the cell is at most half a cell away from the dot, both ways.
        const isAtDot = Math.abs(2 * column + 1 - x) <= 1 && Math.abs(2 * row + 1 - y) <= 1;
        if (isAtDot) owners[row * size + column] = dot;
      }
    }
  });
  const turn = (dot: number, cell: number): number => {
    const column = dots[dot]!.x - 1 - (cell % size);
    const row = dots[dot]!.y - 1 - Math.floor(cell / size);
    return Math.min(column, row) < 0 || Math.max(column, row) >= size ? -1 : row * size + column;
  };

  /** The cells that each dot can still get to, over its own cells and free ones. */
  function findReach(): Set<number>[] | null {
    const reach: Set<number>[] = [];
    for (const dot of dots.keys()) {
      const reached = new Set([owners.indexOf(dot)]);
      for (const cell of reached) {
        const [column, row] = [cell % size, Math.floor(cell / size)];
        const beside = [
          [column - 1, row], [column + 1, row], [column, row - 1], [column, row + 1],
        ] as const;
        for (const [x, y] of beside) {
          if (Math.min(x, y) < 0 || Math.max(x, y) >= size) continue;
          const next = y * size + x;
          const other = turn(dot, next);
          if (owners[next] === dot || (owners[next] === -1 && other >= 0 && owners[other] === -1)) {
            reached.add(next);
          }
        }
      }
      // A cell of its own that is cut off.
      if (owners.some((owner, cell) => owner === dot && !reached.has(cell))) return null;
      reach.push(reached);
    }
    return reach;
  }

  function divide(): void {
    if (divisions.length >= limit) return;
    const reach = findReach();
    if (!reach) return;
    let next = -1;
    let options: number[] = [];
    for (const [cell, owner] of owners.entries()) {
      if (owner !== -1) continue;
      const possible = [...dots.keys()].filter((dot) => reach[dot]!.has(cell));
      if (next === -1 || possible.length < options.length) [next, options] = [cell, possible];
    }
    if (next === -1) {
      divisions.push(
        dots.map((_, dot) => owners.flatMap((owner, cell) => (owner === dot ? [cell] : []))),
      );
      return;
    }
    for (const dot of options) {
      const other = turn(dot, next);
      owners[next] = dot;
      owners[other] = dot;
      divide();
      owners[next] = -1;
      owners[other] = -1;
    }
  }
  divide();
  return divisions;
}
