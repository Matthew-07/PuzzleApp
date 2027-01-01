import { useId, useMemo } from 'preact/hooks';
import { borderPath, gridPath } from '../../../board/lines';
import { Cross } from '../../../board/marks';
import type { StepViewProps } from '../../module';
import type { IslandsPuzzle } from '../types';
import { describeStep } from './describe';
import { Land } from './land';
import type { IslandsPage } from './pages';
import { Sea } from './sea';
import { Sizes } from './sizes';

export function IslandsStepView({ puzzle, page }: StepViewProps<IslandsPuzzle, IslandsPage>) {
  const { size, areas, numbers } = puzzle;
  const { step, filled, crossed, sizes, following, consequences } = page;
  const [clip, stripes] = [useId(), useId()];
  const borders = useMemo(() => borderPath(size, areas), [puzzle]);
  const isPair = step.technique === 'pair';
  const shaded = new Set(step.technique === 'room' ? step.areas.slice(0, 1) : step.areas);
  const striped = new Set(
    step.technique === 'room' ? step.areas.slice(1) : isPair ? step.besides : [],
  );
  /** Their sizes matter, and they can be far away from where they are needed. */
  const circled = new Set(step.technique === 'differ' ? step.besides : []);
  const found = new Set([...step.filled, ...step.crossed]);
  const next = new Set(following.flatMap(({ filled }) => filled));
  const nextAreas = new Set(following.flatMap((each) => each.areas));
  const isInView = (cell: number) => {
    const area = areas[cell]!;
    return shaded.has(area) || striped.has(area) || nextAreas.has(area) || found.has(cell);
  };

  const cover = (isPart: (cell: number) => boolean) =>
    areas
      .map((_, cell) => (isPart(cell) ? `M${cell % size} ${Math.floor(cell / size)}h1v1h-1z` : ''))
      .join('');
  const land = new Set([...filled, ...step.filled, ...next]);
  const sea = new Set([...crossed, ...consequences]);

  return (
    <>
      <svg
        class="board"
        viewBox={`-0.08 -0.08 ${size + 0.16} ${size + 0.16}`}
        role="img"
        aria-label="The position, with the areas and cells of this step"
      >
        <clipPath id={clip}>
          <rect width={size} height={size} rx="0.4" />
        </clipPath>
        <pattern
          id={stripes}
          width="0.25"
          height="0.25"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          <rect class="area-stripe" width="0.11" height="0.25" />
        </pattern>
        <g clip-path={`url(#${clip})`}>
          <Sea
            size={size}
            areas={areas}
            isLand={(cell) => land.has(cell)}
            isSea={(cell) => sea.has(cell)}
          >
            <path class="area-selected" d={cover((cell) => shaded.has(areas[cell]!))} />
            <path fill={`url(#${stripes})`} d={cover((cell) => striped.has(areas[cell]!))} />
          </Sea>
          <Land
            size={size}
            areas={areas}
            isLand={(cell) => land.has(cell)}
            lookOf={(cell) => (found.has(cell) ? 'mark-new' : next.has(cell) ? 'mark-next' : '')}
          />
          <path class="board-dim" d={cover((cell) => !isInView(cell))} />
          <path class="board-grid" d={gridPath(size)} />
          {step.crossed.map((cell) => (
            <Cross key={cell} cell={cell} size={size} look="mark-new" />
          ))}
          <path class="board-borders" d={borders} />
          {sizes.map((before, area) => {
            const change = step.sizes.find((each) => each.area === area);
            const shown = change?.sizes ?? before;
            if (shown.length === 0) return null;
            const cell = areas.indexOf(area);
            const isCircled = circled.has(area);
            const looks = [
              numbers[area] === null && 'area-number-noted',
              change ? 'area-number-new' : isCircled && 'area-number-circled',
              land.has(cell) && !isCircled && !change && 'area-number-filled',
            ];
            return (
              <Sizes
                key={area}
                sizes={shown}
                isCircled={isCircled}
                look={looks.filter(Boolean).join(' ')}
                x={cell % size}
                y={Math.floor(cell / size)}
              />
            );
          })}
        </g>
        <rect class="board-outline" width={size} height={size} rx="0.4" />
      </svg>
      <p class="step-text">{describeStep(page)}</p>
    </>
  );
}
