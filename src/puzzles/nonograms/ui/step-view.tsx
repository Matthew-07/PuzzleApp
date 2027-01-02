import { useId } from 'preact/hooks';
import { Dim } from '../../../board/look-at';
import { Cross, Filled } from '../../../board/marks';
import type { StepViewProps } from '../../module';
import type { NonogramPuzzle } from '../types';
import { Clues, measureClues } from './clues';
import { linePaths } from './lines';
import type { NonogramPage } from './pages';

export function NonogramStepView({ puzzle, page }: StepViewProps<NonogramPuzzle, NonogramPage>) {
  const { size, rows, columns } = puzzle;
  const { step, filled, crossed, consequences } = page;
  const clip = useId();
  const { left, top } = measureClues(puzzle);
  const lines = linePaths(size);
  const bars = barPath(puzzle, page);
  const isAbout = (kind: 'row' | 'column', index: number) =>
    step.lines.some((line) => line.kind === kind && line.index === index);
  /** Fades the clues of all other lines. A line without numbers shows a 0. */
  const fade = (kind: 'row' | 'column', clues: number[][]) =>
    clues.map((clue, index) => [0, ...clue].map(() => !isAbout(kind, index)));
  const cells = Array.from({ length: size * size }, (_, cell) => cell).filter(
    (cell) => isAbout('row', Math.floor(cell / size)) || isAbout('column', cell % size),
  );

  return (
    <svg
      class="board"
      viewBox={`${-left} ${-top} ${size + left + 0.08} ${size + top + 0.08}`}
      role="img"
      aria-label="The position, with the lines and cells of this step"
    >
      <Clues
        puzzle={puzzle}
        settled={{ rows: fade('row', rows), columns: fade('column', columns) }}
        view={{ x: 0, y: 0, scale: 1 }}
      />
      <clipPath id={clip}>
        <rect width={size} height={size} rx="0.2" />
      </clipPath>
      <g clip-path={`url(#${clip})`}>
        <rect class="board-paper" width={size} height={size} />
        {filled.map((cell) => (
          <Filled key={cell} cell={cell} size={size} look="" />
        ))}
        {crossed.map((cell) => (
          <Cross key={cell} cell={cell} size={size} look="" />
        ))}
        <Dim size={size} cells={cells} />
        {consequences.map((cell) => (
          <Cross key={cell} cell={cell} size={size} look="mark-follows" />
        ))}
        {step.filled.map((cell) => (
          <Filled key={cell} cell={cell} size={size} look="mark-new" />
        ))}
        {step.crossed.map((cell) => (
          <Cross key={cell} cell={cell} size={size} look="mark-new" />
        ))}
        <path class="board-grid" d={lines.thin} />
        <path class="board-borders" d={lines.thick} />
        <path class="run-ends-edge" d={bars} />
        <path class="run-ends" d={bars} />
      </g>
      <rect class="board-outline" width={size} height={size} rx="0.2" />
    </svg>
  );
}

/**
 * For an overlap: a bar for each number along one side of the line, all pushed to one end, and
 * along the other side pushed to the other end. What is between two bars of a number is covered.
 */
function barPath({ rows, columns }: NonogramPuzzle, { step }: NonogramPage): string {
  if (!step.parts.some(({ technique }) => technique === 'overlap')) return '';
  const { kind, index } = step.lines[0]!;
  const clue = (kind === 'row' ? rows : columns)[index]!;
  return step.spans
    .map(([first, last], run) => {
      const bar = (start: number, across: number) => {
        const [from, length] = [start + 0.16, clue[run]! - 0.32];
        return kind === 'row'
          ? `M${from} ${index + across}h${length}`
          : `M${index + across} ${from}v${length}`;
      };
      return bar(first, 0.24) + bar(last, 0.76);
    })
    .join('');
}
