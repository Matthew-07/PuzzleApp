import type { ComponentChildren } from 'preact';
import { useId, useMemo } from 'preact/hooks';
import { borderPath, gridPath } from '../../../board/lines';
import { Frame } from '../../../board/look-at';
import { litLeaves, treeLeaves, treeTrunk, trunkShade } from '../../../board/tree';
import type { ParksPuzzle } from '../types';

export const rowOf = (cell: number, size: number) => Math.floor(cell / size);
export const columnOf = (cell: number, size: number) => cell % size;

interface Props {
  puzzle: ParksPuzzle;
  label: string;
  /** If given, every other cell is dimmed. */
  focus?: ReadonlySet<number> | undefined;
  /** Whether the cells in focus have a line around them as well. */
  isFramed?: boolean;
  /** What lies on the regions, below the grid. */
  ground?: ComponentChildren;
  children: ComponentChildren;
}

/** The grid and its regions, with marks and input drawn on top by the caller. */
export function Drawing({ puzzle, label, focus, isFramed, ground, children }: Props) {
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
  const borders = useMemo(() => borderPath(size, puzzle.regions), [puzzle]);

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
        {ground}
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
        <path class="board-grid" d={gridPath(size)} />
        {focus && isFramed && <Frame size={size} cells={[...focus]} />}
        <path class="board-borders" d={borders} />
      </g>
      <rect class="board-outline" width={size} height={size} rx="0.4" />
      {children}
    </svg>
  );
}

interface MarkProps {
  cell: number;
  size: number;
  kind: 'piece' | 'cross';
  /** An extra class to change how it looks. */
  look?: string;
}

/** The middle of a tree's leaves, above that of its cell. */
export const leavesAbove = 0.07;

/** A tree for each piece, or a cross. */
export function MarkShape({ cell, size, kind, look = '' }: MarkProps) {
  const x = columnOf(cell, size) + 0.5;
  const y = rowOf(cell, size) + 0.5;
  return kind === 'piece' ? (
    <g class={`mark-piece ${look}`} data-cell={cell} transform={`translate(${x} ${y})`}>
      <path class="trunk" d={treeTrunk} />
      <path class="trunk-shade" d={trunkShade} />
      <path d={treeLeaves} />
      <g class="leaves-lit">
        {litLeaves.map(({ x, y, radius }) => (
          <circle key={x} cx={x} cy={y} r={radius} />
        ))}
      </g>
    </g>
  ) : (
    <path
      class={`mark-cross ${look}`}
      data-cell={cell}
      d={`M${x - 0.15} ${y - 0.15}l.3 .3m0-.3-.3 .3`}
    />
  );
}
