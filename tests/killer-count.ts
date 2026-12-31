/**
 * Counts the solutions of a killer sudoku, quickly enough for 9×9 boards. It tries digits one
 * by one and only drops what can't be right in that position. It shares no code with the
 * generator's solver, so that a mistake there can't hide here.
 */
interface Board {
  size: number;
  cages: readonly { cells: readonly number[]; sum: number }[];
}

/** Every set of different digits, as bits, by how many there are and what they add up to. */
function listSets(size: number): Map<string, number[]> {
  const sets = new Map<string, number[]>();
  for (let set = 0; set < 1 << size; set++) {
    let [count, sum] = [0, 0];
    for (let digit = 1; digit <= size; digit++) {
      if (!(set & (1 << (digit - 1)))) continue;
      count++;
      sum += digit;
    }
    const key = `${count}/${sum}`;
    sets.set(key, [...(sets.get(key) ?? []), set]);
  }
  return sets;
}

const countBits = (set: number) => {
  let count = 0;
  for (let rest = set; rest > 0; rest >>= 1) count += rest & 1;
  return count;
};

/** The solutions, up to so many. Null if that takes too many steps. */
export function findKillerBoards(
  { size, cages }: Board,
  most: number,
  maxSteps = Infinity,
): number[][] | null {
  const sets = listSets(size);
  const cells = Array.from({ length: size * size }, (_, cell) => cell);
  const [boxRows, boxColumns] = size === 9 ? [3, 3] : [2, 3];
  const units: number[][] = [];
  for (const nameOf of [
    (row: number, _column: number) => row,
    (_row: number, column: number) => column,
    (row: number, column: number) =>
      Math.floor(row / boxRows) * boxRows + Math.floor(column / boxColumns),
  ]) {
    const byName = Array.from({ length: size }, (): number[] => []);
    for (const cell of cells) byName[nameOf(Math.floor(cell / size), cell % size)]!.push(cell);
    units.push(...byName);
  }
  const unitsOf = cells.map((cell) => units.filter((unit) => unit.includes(cell)));

  const found: number[][] = [];
  let steps = 0;

  /** `options` has the digits that each cell can have. Cells with one are settled. */
  function count(options: number[]): void {
    if (++steps > maxSteps || !narrow(options)) return;
    /** The fewest things to try: the digits of a cell, or the cells for a digit. */
    let tries: { cell: number; digit: number }[] | null = null;
    for (const cell of cells) {
      const number = countBits(options[cell]!);
      if (number === 1 || (tries && number >= tries.length)) continue;
      tries = [];
      for (let bit = 1; bit < 1 << size; bit <<= 1) {
        if (options[cell]! & bit) tries.push({ cell, digit: bit });
      }
    }
    if (!tries) {
      found.push(options.map((bits) => Math.log2(bits) + 1));
      return;
    }
    for (const unit of units) {
      for (let bit = 1; bit < 1 << size && tries.length > 2; bit <<= 1) {
        const places = unit.filter((cell) => options[cell]! & bit);
        if (places.length > 1 && places.length < tries.length) {
          tries = places.map((cell) => ({ cell, digit: bit }));
        }
      }
    }
    for (const { cell, digit } of tries) {
      const next = [...options];
      next[cell] = digit;
      count(next);
      if (found.length >= most) return;
    }
  }

  /** Drops digits that can't be there, until nothing changes. False if nothing can be right. */
  function narrow(options: number[]): boolean {
    for (let isChanged = true; isChanged; ) {
      isChanged = false;
      for (const cell of cells) {
        const own = options[cell]!;
        if (own === 0) return false;
        if (countBits(own) > 1) continue;
        for (const unit of unitsOf[cell]!) {
          for (const other of unit) {
            if (other === cell || !(options[other]! & own)) continue;
            options[other]! &= ~own;
            if (options[other] === 0) return false;
            isChanged = true;
          }
        }
      }
      for (const unit of units) {
        for (let bit = 1; bit < 1 << size; bit <<= 1) {
          const places = unit.filter((cell) => options[cell]! & bit);
          if (places.length === 0) return false;
          if (places.length > 1 || options[places[0]!] === bit) continue;
          options[places[0]!] = bit;
          isChanged = true;
        }
      }
      for (const { cells: cage, sum } of cages) {
        let allowed = 0;
        for (const set of sets.get(`${cage.length}/${sum}`) ?? []) {
          const isUsable =
            cage.every((cell) => options[cell]! & set) &&
            (cage.reduce((all, cell) => all | options[cell]!, 0) & set) === set;
          if (isUsable) allowed |= set;
        }
        const settled = cage.filter((cell) => countBits(options[cell]!) === 1);
        for (const cell of cage) {
          let next = options[cell]! & allowed;
          for (const other of settled) if (other !== cell) next &= ~options[other]!;
          if (next === 0) return false;
          if (next === options[cell]) continue;
          options[cell] = next;
          isChanged = true;
        }
      }
    }
    return true;
  }

  count(cells.map(() => (1 << size) - 1));
  return steps > maxSteps ? null : found;
}
