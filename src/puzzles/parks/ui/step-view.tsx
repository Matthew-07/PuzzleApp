import { toBaseline } from '../../../board/geometry';
import type { StepViewProps } from '../../module';
import type { ParksPuzzle } from '../types';
import type { Link } from '../what-if';
import { describeLink, describePlacements, describeStep } from './describe';
import { columnOf, Drawing, leavesAbove, MarkShape, rowOf } from './drawing';
import type { ParksPage } from './pages';

export function ParksStepView({ puzzle, page, picture }: StepViewProps<ParksPuzzle, ParksPage>) {
  const { size } = puzzle;
  const link = page.links[picture];
  if (link) return <LinkView puzzle={puzzle} page={page} link={link} />;

  const { step, rounds, consequences } = page;
  const placedInRound = rounds.map((round) => [...new Set(round.flatMap(({ cells }) => cells))]);
  const focus = new Set([
    ...(step ? [...step.evidence, ...step.placed, ...step.eliminated] : []),
    ...placedInRound.flat(),
    ...consequences,
  ]);

  const draw = drawOn(size);

  return (
    <Drawing puzzle={puzzle} label="The position, with the cells of this step" focus={focus}>
      {draw(page.crosses, 'cross')}
      {draw(page.pieces, 'piece')}
      {draw(consequences, 'cross', 'mark-follows')}
      {step && draw(step.eliminated, 'cross', 'mark-new')}
      {step && draw(step.placed, 'piece', 'mark-new')}
      {placedInRound.flatMap((cells, round) =>
        cells.map((cell) => {
          const x = columnOf(cell, size) + 0.5;
          const y = rowOf(cell, size) + 0.5;
          return (
            <g key={`next-${cell}`}>
              <MarkShape cell={cell} size={size} kind="piece" look="mark-next" />
              <circle class="mark-ring" cx={x} cy={y} r="0.37" />
              {rounds.length > 1 && (
                <text class="mark-number" x={x} y={y - leavesAbove + 0.34 * toBaseline}>
                  {round + 1}
                </text>
              )}
            </g>
          );
        }),
      )}
    </Drawing>
  );
}

const drawOn = (size: number) => (cells: readonly number[], kind: 'piece' | 'cross', look = '') =>
  cells.map((cell) => (
    <MarkShape key={`${kind}-${cell}`} cell={cell} size={size} kind={kind} look={look} />
  ));

interface LinkProps {
  puzzle: ParksPuzzle;
  page: ParksPage;
  link: Link;
}

/** What the imagined trees leave of one group, and the tree that it would need next. */
function LinkView({ puzzle, page, link }: LinkProps) {
  const { size, regions } = puzzle;
  const { group, pieces, ruledOut, next } = link;
  const own = regions.flatMap((region, cell) => {
    const index = { row: rowOf(cell, size), column: columnOf(cell, size), region }[group.kind];
    return index === group.index ? [cell] : [];
  });
  const imagined = next === null ? pieces : [...pieces, next];
  const draw = drawOn(size);
  return (
    <Drawing
      puzzle={puzzle}
      label="The position, with the trees that this step imagines"
      focus={new Set([...own, ...imagined])}
      framed={own}
    >
      {draw(page.crosses, 'cross')}
      {draw(page.pieces, 'piece')}
      {draw(ruledOut, 'cross', 'mark-new')}
      {imagined.map((cell, index) => {
        const x = columnOf(cell, size) + 0.5;
        const y = rowOf(cell, size) + 0.5;
        return (
          <g key={`imagined-${cell}`}>
            <MarkShape cell={cell} size={size} kind="piece" look="mark-imagined" />
            <text class="mark-number mark-number-imagined" x={x} y={y - leavesAbove + 0.34 * toBaseline}>
              {index + 1}
            </text>
            {cell === next && <circle class="mark-ring" cx={x} cy={y} r="0.42" />}
          </g>
        );
      })}
    </Drawing>
  );
}

export function describePage(page: ParksPage, picture = 0): string {
  const { step, rounds, pieces, crosses, links } = page;
  if (links[picture]) return describeLink(links[picture]);
  const sentences: string[] = [];
  if (step) sentences.push(describeStep(step));
  if (rounds.length > 1) {
    sentences.push(
      'Only placements are left. In the order of the numbers, each tree goes where a row, ' +
        'column or region has no other room.',
    );
  } else if (rounds[0]) {
    const isStart = pieces.length + crosses.length === 0;
    sentences.push(describePlacements(rounds[0], step ? 'this' : isStart ? 'start' : 'before'));
  }
  return sentences.join(' ');
}
