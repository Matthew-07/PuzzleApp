import { useId } from 'preact/hooks';

interface Props {
  /** Of the board, in cells. */
  size: number;
  cells: readonly number[];
}

const cover = (size: number, cells: readonly number[]) =>
  cells.map((cell) => `M${cell % size} ${Math.floor(cell / size)}h1v1h-1z`).join('');

/** Dims every cell except these. */
export function Dim({ size, cells }: Props) {
  const all = Array.from({ length: size * size }, (_, cell) => cell);
  return <path class="board-dim" d={cover(size, all.filter((cell) => !cells.includes(cell)))} />;
}

/** A line along the inside of these cells, where they meet others or the edge of the board. */
export function Frame({ size, cells }: Props) {
  const clip = useId();
  const has = (cell: number) => cells.includes(cell);
  const sides = cells.map((cell) => {
    const [x, y] = [cell % size, Math.floor(cell / size)];
    return [
      !has(cell - size) && `M${x} ${y}h1`,
      !has(cell + size) && `M${x} ${y + 1}h1`,
      (x === 0 || !has(cell - 1)) && `M${x} ${y}v1`,
      (x === size - 1 || !has(cell + 1)) && `M${x + 1} ${y}v1`,
    ]
      .filter(Boolean)
      .join('');
  });
  return (
    <>
      <clipPath id={clip}>
        <path d={cover(size, cells)} />
      </clipPath>
      <path class="board-frame" clip-path={`url(#${clip})`} d={sides.join('')} />
    </>
  );
}
