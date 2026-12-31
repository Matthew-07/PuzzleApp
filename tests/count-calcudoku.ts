export interface CountedCage {
  cells: readonly number[];
  operation: '+' | '−' | '×' | '÷';
  target: number;
}

/**
 * All solutions of a Calcudoku board, up to a limit, by trying everything. It shares no code
 * with the app. Returns null if that takes more than `patience` tries.
 */
export function findCalcudoku(
  size: number,
  cages: readonly CountedCage[],
  limit = Infinity,
  patience = Infinity,
): number[][] | null {
  // Going through the cages one by one, each beside those before it, shows soonest what is wrong.
  const waiting = [...cages].sort((a, b) => a.cells.length - b.cells.length);
  const path: { cell: number; cage: CountedCage }[] = [];
  while (waiting.length > 0) {
    const inLine = (cage: CountedCage) =>
      cage.cells.reduce(
        (sum, cell) => sum + path.filter((each) => shareLine(size, each.cell, cell)).length,
        0,
      ) / cage.cells.length;
    const next = waiting.reduce((best, cage) => (inLine(cage) > inLine(best) ? cage : best));
    waiting.splice(waiting.indexOf(next), 1);
    for (const cell of next.cells) path.push({ cell, cage: next });
  }

  const solutions: number[][] = [];
  const digits = new Array<number>(size * size).fill(0);
  let tries = 0;
  function fill(step: number): void {
    if (step === path.length) {
      solutions.push([...digits]);
      return;
    }
    const { cell, cage } = path[step]!;
    for (let digit = 1; digit <= size; digit++) {
      if (solutions.length >= limit || ++tries > patience) return;
      const isTaken = path
        .slice(0, step)
        .some((each) => digits[each.cell] === digit && shareLine(size, each.cell, cell));
      if (isTaken) continue;
      digits[cell] = digit;
      if (canWork(cage, cage.cells.map((each) => digits[each]!).filter(Boolean))) fill(step + 1);
      digits[cell] = 0;
    }
  }
  fill(0);
  return tries > patience ? null : solutions;
}

const shareLine = (size: number, a: number, b: number) =>
  a % size === b % size || Math.floor(a / size) === Math.floor(b / size);

/** Whether the digits so far can be part of a cage, and make its number if they are all there. */
function canWork({ cells, operation, target }: CountedCage, digits: readonly number[]): boolean {
  const isFull = digits.length === cells.length;
  const sum = digits.reduce((a, b) => a + b, 0);
  const product = digits.reduce((a, b) => a * b, 1);
  const [low, high] = [Math.min(...digits), Math.max(...digits)];
  if (operation === '+') return isFull ? sum === target : sum < target;
  if (operation === '×') return isFull ? product === target : target % product === 0;
  if (!isFull) return true;
  return operation === '−' ? high - low === target : high === low * target;
}
