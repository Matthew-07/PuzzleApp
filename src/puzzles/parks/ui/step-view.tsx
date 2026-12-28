import type { StepViewProps } from '../../module';
import type { ParksPuzzle, ParksStep } from '../types';
import { describeStep } from './describe';
import { Drawing, MarkShape } from './drawing';

export function ParksStepView({ puzzle, steps }: StepViewProps<ParksPuzzle, ParksStep>) {
  const { size } = puzzle;
  const step = steps.at(-1)!;
  const before = steps.slice(0, -1);
  const pieces = before.flatMap(({ placed }) => placed);
  const crosses = before.flatMap(({ eliminated }) => eliminated);
  const imagined = step.whatIf?.forced.map(({ cell }) => cell) ?? [];
  const focus = new Set([...step.evidence, ...step.placed, ...step.eliminated, ...imagined]);

  const draw = (cells: number[], kind: 'piece' | 'cross', look?: string) =>
    cells.map((cell) => (
      <MarkShape key={`${kind}-${cell}`} cell={cell} size={size} kind={kind} look={look} />
    ));

  return (
    <>
      <Drawing puzzle={puzzle} label="The position, with the cells of this step" focus={focus}>
        {draw(crosses, 'cross')}
        {draw(pieces, 'piece')}
        {draw(imagined, 'piece', 'mark-imagined')}
        {draw(step.eliminated, 'cross', 'mark-new')}
        {draw(step.placed, 'piece', 'mark-new')}
      </Drawing>
      <p class="step-text">{describeStep(step, size)}</p>
    </>
  );
}
