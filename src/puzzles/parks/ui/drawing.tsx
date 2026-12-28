import type { ComponentChildren } from 'preact';
import { useId, useMemo } from 'preact/hooks';
import type { ParksPuzzle } from '../types';

export const rowOf = (cell: number, size: number) => Math.floor(cell / size);
export const columnOf = (cell: number, size: number) => cell % size;

interface Props {
  puzzle: ParksPuzzle;
  label: string;
  /** If given, every other cell is dimmed. */
  focus?: ReadonlySet<number>;
  children: ComponentChildren;
}

/** The grid and its regions, with marks and input drawn on top by the caller. */
export function Drawing({ puzzle, label, focus, children }: Props) {
  const { size } = puzzle;
  const clip = useId();
  const cells = useMemo(
    () =>
      puzzle.regions.map((region, cell) => (
        <rect
          key={cell}
          x={columnOf(cell, size)}
          y={rowOf(cell, size)}
          width="1"
          height="1"
          style={{ fill: `var(--region-${region})` }}
        />
      )),
    [puzzle],
  );
  const lines = useMemo(() => linePaths(puzzle), [puzzle]);

  return (
    <svg
      class="board"
      viewBox={`-0.08 -0.08 ${size + 0.16} ${size + 0.16}`}
      role="img"
      aria-label={label}
    >
      <clipPath id={clip}>
        <rect width={size} height={size} rx="0.4" />
      </clipPath>
      <g clip-path={`url(#${clip})`}>
        {cells}
        {focus &&
          puzzle.regions.map((_, cell) =>
            focus.has(cell) ? null : (
              <rect
                key={cell}
                class="board-dim"
                x={columnOf(cell, size)}
                y={rowOf(cell, size)}
                width="1"
                height="1"
              />
            ),
          )}
        <path class="board-grid" d={lines.grid} />
        <path class="board-borders" d={lines.borders} />
      </g>
      <rect class="board-outline" width={size} height={size} rx="0.4" />
      {children}
    </svg>
  );
}

function linePaths({ size, regions }: ParksPuzzle): { grid: string; borders: string } {
  let grid = '';
  for (let line = 1; line < size; line++) grid += `M${line} 0v${size}M0 ${line}h${size}`;
  let borders = '';
  regions.forEach((region, cell) => {
    const row = rowOf(cell, size);
    const column = columnOf(cell, size);
    if (column < size - 1 && regions[cell + 1] !== region) borders += `M${column + 1} ${row}v1`;
    if (row < size - 1 && regions[cell + size] !== region) borders += `M${column} ${row + 1}h1`;
  });
  return { grid, borders };
}

interface MarkProps {
  cell: number;
  size: number;
  kind: 'piece' | 'cross';
  /** An extra class to change how it looks. */
  look?: string;
}

export function MarkShape({ cell, size, kind, look = '' }: MarkProps) {
  const x = columnOf(cell, size) + 0.5;
  const y = rowOf(cell, size) + 0.5;
  return kind === 'piece' ? (
    <circle class={`mark-piece ${look}`} data-cell={cell} cx={x} cy={y} r="0.26" />
  ) : (
    <path
      class={`mark-cross ${look}`}
      data-cell={cell}
      d={`M${x - 0.15} ${y - 0.15}l.3 .3m0-.3-.3 .3`}
    />
  );
}
