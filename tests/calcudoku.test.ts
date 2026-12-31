import { describe, expect, it } from 'vitest';
import { findCalcudoku, type CountedCage } from './count-calcudoku';

const cage = (operation: CountedCage['operation'], target: number, ...cells: number[]) => ({
  cells,
  operation,
  target,
});

describe('findCalcudoku', () => {
  it('finds every board if the cages say nothing', () => {
    const rows = [0, 1, 2, 3].map((row) => cage('+', 10, ...[0, 1, 2, 3].map((at) => row * 4 + at)));
    expect(findCalcudoku(4, rows)).toHaveLength(576);
    expect(findCalcudoku(4, rows, 2)).toHaveLength(2);
    expect(findCalcudoku(4, rows, 2, 5)).toBeNull();
  });

  it('knows all signs, either way around, and digits that come twice in a cage', () => {
    // 1 2 3
    // 3 1 2
    // 2 3 1
    const cages = [
      cage('÷', 2, 0, 1),
      cage('−', 1, 2, 5),
      cage('×', 3, 3, 4),
      cage('+', 6, 6, 7, 8),
    ];
    const solutions = findCalcudoku(3, cages)!;
    expect(solutions).toContainEqual([1, 2, 3, 3, 1, 2, 2, 3, 1]);
    for (const digits of solutions) {
      expect([digits[0]! / digits[1]!, digits[1]! / digits[0]!]).toContain(2);
      expect(Math.abs(digits[2]! - digits[5]!)).toBe(1);
      expect(digits[3]! * digits[4]!).toBe(3);
    }
  });

  it('allows a digit twice in a cage, but not in line', () => {
    const board = [1, 2, 3, 2, 3, 1, 3, 1, 2];
    // Every other cell has a cage of its own.
    const single = (cells: number[]) => cells.map((cell) => cage('+', board[cell]!, cell));
    const bent = (target: number) => [cage('+', target, 0, 1, 3), ...single([2, 4, 5, 6, 7, 8])];
    expect(findCalcudoku(3, bent(5))).toEqual([board]);
    expect(findCalcudoku(3, bent(4))).toEqual([]);
  });
});
