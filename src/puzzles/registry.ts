/**
 * Every puzzle type is listed here. The full module interface (generation,
 * solving, board) is designed alongside Parks in the next step.
 */
export interface PuzzleInfo {
  id: string;
  name: string;
  tagline: string;
}

export const puzzles: readonly PuzzleInfo[] = [
  { id: 'parks', name: 'Parks', tagline: 'One per row, column and region' },
  { id: 'bridges', name: 'Bridges', tagline: 'Connect every island' },
  { id: 'nonograms', name: 'Nonograms', tagline: 'Fill cells from the clues' },
];

export function findPuzzle(id: string): PuzzleInfo | undefined {
  return puzzles.find((puzzle) => puzzle.id === id);
}
