/**
 * Counts every way to draw one closed loop that fits the numbers. It goes from grid point to grid
 * point, row by row, and puts together all ways that look the same to the points still to come.
 * It shares no code with the solver.
 */
interface Way {
  /** The lines so far around the cell below each part of the row, if it has a number. */
  sums: number[];
  /** The lines that go down past the row, with the same number for both ends of a piece. */
  downs: number[];
  /** The line that comes from the left, or 0. */
  right: number;
  isClosed: boolean;
  count: number;
}

export function countLoops(size: number, numbers: readonly (number | null)[]): number {
  const start = { downs: new Array(size + 1).fill(0), right: 0, isClosed: false, count: 1 };
  let ways: Way[] = [{ ...start, sums: new Array(size).fill(0) }];
  for (let point = 0; point < (size + 1) ** 2; point++) {
    const x = point % (size + 1);
    const y = Math.floor(point / (size + 1));
    const numberAt = (column: number, row: number) =>
      column >= 0 && column < size && row >= 0 && row < size ? numbers[row * size + column]! : null;
    const next = new Map<string, Way>();
    for (const way of ways) {
      const [up, left] = [way.downs[x]!, way.right];
      const [above, below] = [Number(up > 0), Number(left > 0)];
      const sums = [...way.sums];
      // The cell above on the left is done, and the one below it starts with this line on top.
      const done = numberAt(x - 1, y - 1);
      if (done !== null && sums[x - 1]! + above + below !== done) continue;
      if (x > 0) sums[x - 1] = numberAt(x - 1, y) === null ? 0 : below;
      // The cell above on the right gets its left side.
      const begun = numberAt(x, y - 1);
      if (begun !== null) {
        sums[x]! += above;
        if (sums[x]! > begun || sums[x]! + 2 < begun) continue;
      }
      for (const goesRight of x < size ? [0, 1] : [0]) {
        for (const goesDown of y < size ? [0, 1] : [0]) {
          const lines = above + below + goesRight + goesDown;
          if (lines !== 0 && (lines !== 2 || way.isClosed)) continue;
          const downs = way.downs.with(x, 0);
          let right = 0;
          let isClosed = way.isClosed;
          if (above + below === 2) {
            if (up !== left) downs.forEach((each, column) => each === up && (downs[column] = left));
            else if (downs.some((each) => each > 0)) continue;
            else isClosed = true;
          } else if (lines === 2) {
            // Goes on with the piece that arrives here, or starts another.
            const piece = up || left || size + 2;
            if (goesRight) right = piece;
            if (goesDown) downs[x] = piece;
          }
          // Pieces are numbered in order, so that equal ways look equal.
          const names = new Map([[0, 0]]);
          const rename = (piece: number) => {
            if (!names.has(piece)) names.set(piece, names.size);
            return names.get(piece)!;
          };
          const renamed = { downs: downs.map(rename), right: rename(right) };
          const key = `${sums.join('')} ${renamed.downs.join()} ${renamed.right} ${isClosed}`;
          const same = next.get(key);
          if (same) same.count += way.count;
          else next.set(key, { ...renamed, sums, isClosed, count: way.count });
        }
      }
    }
    ways = [...next.values()];
  }
  return ways.reduce((sum, { isClosed, count }) => sum + (isClosed ? count : 0), 0);
}
