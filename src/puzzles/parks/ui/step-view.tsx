import type { StepViewProps } from '../../module';
import type { ParksPuzzle } from '../types';
import { describePlacements, describeStep } from './describe';
import { columnOf, Drawing, MarkShape, rowOf } from './drawing';
import type { ParksPage } from './pages';

export function ParksStepView({ puzzle, page }: StepViewProps<ParksPuzzle, ParksPage>) {
  const { size } = puzzle;
  const { step, rounds, consequences } = page;
  const imagined = step?.whatIf?.forced.map(({ cell }) => cell) ?? [];
  const placedInRound = rounds.map((round) => [...new Set(round.flatMap(({ cells }) => cells))]);
  const focus = new Set([
    ...(step ? [...step.evidence, ...step.placed, ...step.eliminated] : []),
    ...imagined,
    ...placedInRound.flat(),
    ...consequences,
  ]);

  const draw = (cells: readonly number[], kind: 'piece' | 'cross', look?: string) =>
    cells.map((cell) => (
      <MarkShape key={`${kind}-${cell}`} cell={cell} size={size} kind={kind} look={look} />
    ));

  return (
    <>
      <Drawing puzzle={puzzle} label="The position, with the cells of this step" focus={focus}>
        {draw(page.crosses, 'cross')}
        {draw(page.pieces, 'piece')}
        {draw(imagined, 'piece', 'mark-imagined')}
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
                  <text class="mark-number" x={x} y={y}>
                    {round + 1}
                  </text>
                )}
              </g>
            );
          }),
        )}
      </Drawing>
      <p class="step-text">{describePage(page, size)}</p>
    </>
  );
}

export function describePage(page: ParksPage, size: number): string {
  const { step, rounds, consequences, pieces, crosses } = page;
  const sentences: string[] = [];
  if (step) sentences.push(describeStep(step, size));
  if (rounds.length > 1) {
    sentences.push(
      'Only placements are left. In the order of the numbers, each piece goes where a row, ' +
        'column or region has no other room.',
    );
  } else if (rounds[0]) {
    const isStart = pieces.length + crosses.length === 0;
    sentences.push(describePlacements(rounds[0], step ? 'this' : isStart ? 'start' : 'before'));
  }
  if (consequences.length > 0 && rounds.length <= 1) {
    const added = (step?.placed.length ?? 0) + new Set(rounds.flat().flatMap((p) => p.cells)).size;
    sentences.push(`The thin crosses follow from the new ${added === 1 ? 'piece' : 'pieces'}.`);
  }
  return sentences.join(' ');
}
