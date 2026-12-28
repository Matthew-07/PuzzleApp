import { useRef } from 'preact/hooks';
import { cellAt, cellsBetween, type Cell } from './geometry';

export type Mark = 'empty' | 'cross' | 'piece';

const SIZE = 10;
const indexOf = ({ row, column }: Cell) => row * SIZE + column;

/** Fixed, irregular regions, only so the palette and borders can be judged. */
const seeds = [
  [0, 1], [1, 7], [2, 4], [3, 0], [3, 9], [5, 3], [5, 6], [7, 1], [7, 8], [9, 5],
] as const;

const regions = Array.from({ length: SIZE * SIZE }, (_, i) => {
  const row = Math.floor(i / SIZE);
  const column = i % SIZE;
  const distances = seeds.map(([r, c]) => Math.abs(r - row) + Math.abs(c - column));
  return distances.indexOf(Math.min(...distances));
});

const regionBorders = regions
  .map((region, i) => {
    const row = Math.floor(i / SIZE);
    const column = i % SIZE;
    let path = '';
    if (column < SIZE - 1 && regions[i + 1] !== region) path += `M${column + 1} ${row}v1`;
    if (row < SIZE - 1 && regions[i + SIZE] !== region) path += `M${column} ${row + 1}h1`;
    return path;
  })
  .join('');

const gridLines = Array.from(
  { length: SIZE - 1 },
  (_, i) => `M${i + 1} 0v${SIZE}M0 ${i + 1}h${SIZE}`,
).join('');

export const emptyBoard = (): Mark[] => Array<Mark>(SIZE * SIZE).fill('empty');

const nextMark: Record<Mark, Mark> = { empty: 'cross', cross: 'piece', piece: 'empty' };

interface Stroke {
  pointerId: number;
  start: Cell;
  last: Cell;
  dragged: boolean;
  /** What a drag writes, or null if it started on a piece. */
  paint: Mark | null;
  marks: Mark[];
}

interface Props {
  marks: Mark[];
  onChange: (marks: Mark[]) => void;
}

export function TestBoard({ marks, onChange }: Props) {
  const stroke = useRef<Stroke | null>(null);

  const locate = (event: PointerEvent): Cell | null => {
    const box = (event.currentTarget as Element).getBoundingClientRect();
    return cellAt(
      ((event.clientX - box.left) / box.width) * SIZE,
      ((event.clientY - box.top) / box.height) * SIZE,
      SIZE,
    );
  };

  const onPointerDown = (event: PointerEvent) => {
    const cell = locate(event);
    if (!cell || stroke.current || event.button !== 0) return;
    (event.currentTarget as Element).setPointerCapture(event.pointerId);
    // A drag from an empty cell marks; from a cross it clears. Pieces never change.
    const from = marks[indexOf(cell)];
    stroke.current = {
      pointerId: event.pointerId,
      start: cell,
      last: cell,
      dragged: false,
      paint: from === 'empty' ? 'cross' : from === 'cross' ? 'empty' : null,
      marks,
    };
  };

  const onPointerMove = (event: PointerEvent) => {
    const current = stroke.current;
    const cell = current?.pointerId === event.pointerId ? locate(event) : null;
    if (!current || !cell || indexOf(cell) === indexOf(current.last)) return;

    const cells = cellsBetween(current.last, cell);
    if (!current.dragged) cells.unshift(current.start);
    current.dragged = true;
    current.last = cell;
    if (!current.paint) return;

    const next = [...current.marks];
    for (const each of cells) {
      if (next[indexOf(each)] !== 'piece') next[indexOf(each)] = current.paint;
    }
    current.marks = next;
    onChange(next);
  };

  const onPointerUp = (event: PointerEvent) => {
    const current = stroke.current;
    if (current?.pointerId !== event.pointerId) return;
    stroke.current = null;
    if (current.dragged) return;
    const i = indexOf(current.start);
    onChange(marks.map((mark, j) => (i === j ? nextMark[mark] : mark)));
  };

  const onPointerCancel = () => {
    stroke.current = null;
  };

  return (
    <svg
      class="board"
      viewBox={`-0.08 -0.08 ${SIZE + 0.16} ${SIZE + 0.16}`}
      role="img"
      aria-label="Test board"
    >
      <clipPath id="board-shape">
        <rect width={SIZE} height={SIZE} rx="0.4" />
      </clipPath>
      <g clip-path="url(#board-shape)">
        {regions.map((region, i) => (
          <rect
            key={i}
            x={i % SIZE}
            y={Math.floor(i / SIZE)}
            width="1"
            height="1"
            style={{ fill: `var(--region-${region})` }}
          />
        ))}
        <path class="board-grid" d={gridLines} />
        <path class="board-borders" d={regionBorders} />
      </g>
      <rect class="board-outline" width={SIZE} height={SIZE} rx="0.4" />
      {marks.map((mark, i) => {
        const x = (i % SIZE) + 0.5;
        const y = Math.floor(i / SIZE) + 0.5;
        if (mark === 'cross') {
          return (
            <path
              key={i}
              class="mark-cross"
              data-cell={i}
              d={`M${x - 0.15} ${y - 0.15}l.3 .3m0-.3-.3 .3`}
            />
          );
        }
        if (mark === 'piece') {
          return <circle key={i} class="mark-piece" data-cell={i} cx={x} cy={y} r="0.26" />;
        }
        return null;
      })}
      {/* Input is measured against this rectangle, which matches the cells exactly. */}
      <rect
        class="board-input"
        width={SIZE}
        height={SIZE}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
      />
    </svg>
  );
}
