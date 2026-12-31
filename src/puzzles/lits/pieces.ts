import { edgeNeighbours } from '../cells';

export const shapes = ['L', 'I', 'T', 'S'] as const;

export type Shape = (typeof shapes)[number];

/** Rows and columns, counted from the top left corner of the piece. */
type Form = readonly (readonly [row: number, column: number])[];

/** One way to lay each piece. The fourth kind of four cells, the square, isn't allowed. */
const laid: Record<Shape, Form> = {
  L: [[0, 0], [1, 0], [2, 0], [2, 1]],
  I: [[0, 0], [1, 0], [2, 0], [3, 0]],
  T: [[0, 0], [0, 1], [0, 2], [1, 1]],
  S: [[0, 1], [0, 2], [1, 0], [1, 1]],
};

/** Moves a form into the corner, with its cells in reading order. */
function toCorner(form: Form): Form {
  const top = Math.min(...form.map(([row]) => row));
  const left = Math.min(...form.map(([, column]) => column));
  return form
    .map(([row, column]) => [row - top, column - left] as const)
    .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
}

/** Every way to turn and mirror each piece, by its cells. */
const forms = new Map<string, { form: Form; shape: Shape }>();
for (const shape of shapes) {
  let form = laid[shape];
  for (let turn = 0; turn < 8; turn++) {
    form = toCorner(form.map(([row, column]) => (turn === 4 ? [row, -column] : [column, -row])));
    forms.set(form.join(';'), { form, shape });
  }
}

/** Which piece some cells are, or null if they aren't one. */
export function findShape(size: number, cells: readonly number[]): Shape | null {
  if (cells.length !== 4) return null;
  const form = toCorner(cells.map((cell) => [Math.floor(cell / size), cell % size]));
  return forms.get(form.join(';'))?.shape ?? null;
}

/** Everything about the places where pieces can lie on a board, whatever its areas are. */
export interface Places {
  size: number;
  /** The cells of each place, in ascending order. */
  cells: number[][];
  shapes: Shape[];
  /** The places that cover each cell. */
  through: number[][];
  /** The cells beside each cell. */
  beside: number[][];
  /**
   * For each place, the 2×2 squares that it is partly in, each as its cells outside the
   * place. If all of those are filled, a piece can't lie there.
   */
  squares: number[][][];
  /** The 2×2 squares that each cell is part of. */
  squaresWith: number[][][];
  /** Whether two places can't be used together, once it has been worked out, see `clash`. */
  clashes: Uint8Array;
}

const placesBySize = new Map<number, Places>();

export function findPlaces(size: number): Places {
  const known = placesBySize.get(size);
  if (known) return known;
  const cells: number[][] = [];
  const shapesAt: Shape[] = [];
  for (const { form, shape } of forms.values()) {
    const height = 1 + Math.max(...form.map(([row]) => row));
    const width = 1 + Math.max(...form.map(([, column]) => column));
    for (let top = 0; top + height <= size; top++) {
      for (let left = 0; left + width <= size; left++) {
        cells.push(form.map(([row, column]) => (top + row) * size + left + column));
        shapesAt.push(shape);
      }
    }
  }
  const all = Array.from({ length: size * size }, (_, cell) => cell);
  const through: number[][] = all.map(() => []);
  cells.forEach((piece, place) => piece.forEach((cell) => through[cell]!.push(place)));
  const places: Places = {
    size,
    cells,
    shapes: shapesAt,
    through,
    beside: all.map((cell) => edgeNeighbours(size, cell)),
    squares: cells.map((piece) =>
      squaresAround(size, piece).map((square) => square.filter((cell) => !piece.includes(cell))),
    ),
    squaresWith: all.map((cell) => squaresAround(size, [cell])),
    clashes: new Uint8Array(cells.length * cells.length),
  };
  placesBySize.set(size, places);
  return places;
}

/** The cells of every 2×2 square that has at least one of these cells. */
export function squaresAround(size: number, cells: readonly number[]): number[][] {
  const corners = new Set<number>();
  for (const cell of cells) {
    const [row, column] = [Math.floor(cell / size), cell % size];
    for (const top of [row - 1, row]) {
      for (const left of [column - 1, column]) {
        const isInside = top >= 0 && left >= 0 && top + 1 < size && left + 1 < size;
        if (isInside) corners.add(top * size + left);
      }
    }
  }
  return [...corners].map((corner) => [corner, corner + 1, corner + size, corner + size + 1]);
}

const [allowed, forbidden] = [1, 2];

/** Whether pieces in these two places would touch although they are equal, or fill a square. */
export function clash(places: Places, a: number, b: number): boolean {
  const { cells, shapes, beside, squares, clashes } = places;
  const index = a * cells.length + b;
  if (!clashes[index]) {
    const other = cells[b]!;
    const isTouching = () => cells[a]!.some((cell) => beside[cell]!.some((next) => other.includes(next)));
    const clashing =
      (shapes[a] === shapes[b] && isTouching()) ||
      squares[a]!.some((square) => square.every((cell) => other.includes(cell)));
    clashes[index] = clashing ? forbidden : allowed;
    clashes[b * cells.length + a] = clashes[index]!;
  }
  return clashes[index] === forbidden;
}
