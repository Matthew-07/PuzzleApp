/**
 * All solutions of a Skyscrapers board, up to a limit, by trying everything. It shares no code
 * with the app. Returns null if that takes more than `patience` tries.
 */
export function findSkyscrapers(
  size: number,
  clues: readonly (number | null)[],
  limit = Infinity,
  patience = Infinity,
): number[][] | null {
  // How each row and column can start, as numbers in base 10, given both of its clues.
  const orders = listOrders(size).map((order) => ({
    order,
    seen: [countPeaks(order), countPeaks([...order].reverse())],
  }));
  const starts = Array.from({ length: 2 * size }, (_, line) => {
    const wanted = [clues[2 * line], clues[2 * line + 1]];
    const possible = new Set<number>();
    for (const { order, seen } of orders) {
      if (wanted.some((clue, end) => clue !== null && clue !== seen[end])) continue;
      let start = 0;
      for (const height of order) possible.add((start = start * 10 + height));
    }
    return possible;
  });

  const solutions: number[][] = [];
  const heights: number[] = [];
  const begun = new Array<number>(2 * size).fill(0);
  let tries = 0;
  function fill(cell: number): void {
    if (cell === size * size) {
      solutions.push([...heights]);
      return;
    }
    const row = Math.floor(cell / size);
    const column = size + (cell % size);
    const [across, down] = [begun[row]!, begun[column]!];
    for (let height = 1; height <= size; height++) {
      if (solutions.length >= limit || ++tries > patience) return;
      const [nextAcross, nextDown] = [across * 10 + height, down * 10 + height];
      if (!starts[row]!.has(nextAcross) || !starts[column]!.has(nextDown)) continue;
      heights[cell] = height;
      begun[row] = nextAcross;
      begun[column] = nextDown;
      fill(cell + 1);
    }
    begun[row] = across;
    begun[column] = down;
  }
  fill(0);
  return tries > patience ? null : solutions;
}

/** Every order of the heights. */
function listOrders(size: number): number[][] {
  if (size === 0) return [[]];
  return listOrders(size - 1).flatMap((order) =>
    Array.from({ length: size }, (_, at) => [...order.slice(0, at), size, ...order.slice(at)]),
  );
}

const countPeaks = (order: readonly number[]) =>
  order.filter((height, at) => order.slice(0, at).every((other) => other < height)).length;
