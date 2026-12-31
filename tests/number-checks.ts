/**
 * Counts by brute force for the tests of number puzzles. It shares no code with the solver, so
 * that a mistake there can't hide here.
 */
export interface Limits {
  size: number;
  /** Cells in which every digit has to be different. */
  groups: readonly (readonly number[])[];
  /** The digits that each cell can have. */
  options: readonly (readonly number[])[];
  /** Whether the digits can still be right. Those not chosen yet are 0. */
  isPossible?: (digits: readonly number[], changed: number) => boolean;
}

/** Every full board within the limits, up to so many. Null if that takes too many steps. */
export function findBoards(
  { size, groups, options, isPossible }: Limits,
  most = Infinity,
  maxSteps = Infinity,
): number[][] | null {
  const digits = new Array<number>(size * size).fill(0);
  const around = digits.map((_, cell) => [
    ...new Set(groups.filter((group) => group.includes(cell)).flat()),
  ]);
  const found: number[][] = [];
  let steps = 0;

  function goOn(): void {
    if (++steps > maxSteps) return;
    let next = -1;
    let choices: number[] = [];
    for (let cell = 0; cell < digits.length; cell++) {
      if (digits[cell] !== 0) continue;
      const free = options[cell]!.filter(
        (digit) => !around[cell]!.some((other) => digits[other] === digit),
      );
      if (next >= 0 && free.length >= choices.length) continue;
      [next, choices] = [cell, free];
      if (free.length < 2) break;
    }
    if (next < 0) {
      found.push([...digits]);
      return;
    }
    for (const digit of choices) {
      digits[next] = digit;
      if (isPossible?.(digits, next) ?? true) goOn();
      digits[next] = 0;
      if (found.length >= most) return;
    }
  }
  goOn();
  return steps > maxSteps ? null : found;
}

/** Rows, columns, and boxes of so many rows and columns if there are any. */
export function groupsOf(size: number, [rows, columns]: readonly [number, number] | []): number[][] {
  const groups = new Map<string, number[]>();
  for (let cell = 0; cell < size * size; cell++) {
    const [row, column] = [Math.floor(cell / size), cell % size];
    const names = [`row ${row}`, `column ${column}`];
    if (rows && columns) names.push(`box ${Math.floor(row / rows)} ${Math.floor(column / columns)}`);
    for (const name of names) groups.set(name, [...(groups.get(name) ?? []), cell]);
  }
  return [...groups.values()];
}
