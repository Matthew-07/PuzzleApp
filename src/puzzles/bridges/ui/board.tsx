import { useEffect, useRef, useState } from 'preact/hooks';
import { toBaseline } from '../../../board/geometry';
import { useCursor } from '../../../board/use-cursor';
import type { BoardProps } from '../../module';
import { countBridges, directions, findLinkTowards, isHorizontal, type Direction } from '../links';
import { applyMove, findInTheWay, nextBridges } from '../play';
import type { BridgesMove, BridgesPuzzle, BridgesState, Island, Link } from '../types';
import { findGapAt, findIsland, findTouched, islandRadius, middleOf, type Point } from './touch';

const numberSize = 0.5;
/** Water around the outer islands, in cells. */
const margin = 0.12;
/** How long the bridges in the way of a new one stay marked, in milliseconds. */
const refusalTime = 900;

const arrows: Record<string, Direction> = {
  ArrowRight: 'right',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowUp: 'up',
};

/** A finger or mouse button held down. */
interface Touch {
  pointerId: number;
  start: Point;
  /** What it will change when it is lifted. */
  link: number | null;
}

export function BridgesBoard({
  puzzle,
  state,
  since,
  mistakes,
  locked,
  onMove,
}: BoardProps<BridgesPuzzle, BridgesState, BridgesMove>) {
  const { size, islands, links } = puzzle;
  const touch = useRef<Touch | null>(null);
  const [preview, setPreview] = useState<Touch | null>(null);
  /** The island picked with the keyboard, from which the arrow keys build bridges. */
  const [picked, setPicked] = useState<number | null>(null);
  /** The bridges that were in the way of the last change. */
  const [refusal, setRefusal] = useState<number[]>([]);
  const { cursor, hideCursor, keys } = useCursor(size, locked, press);

  const link = preview?.link ?? null;
  const next = link === null ? 0 : nextBridges(puzzle, state, link);
  const inTheWay = link === null ? refusal : findInTheWay(puzzle, state, link);
  const shown =
    link === null ? state : applyMove(puzzle, state, { links: [link], bridges: next });
  const from = preview ? findIsland(puzzle, preview.start) : picked;
  const wrong = new Set(mistakes.flatMap((mistake) => ('link' in mistake ? [mistake.link] : [])));

  function change(target: number | null): void {
    if (target === null) return;
    setRefusal(findInTheWay(puzzle, state, target));
    onMove({ links: [target], bridges: nextBridges(puzzle, state, target) });
  }

  function press(cell: number): void {
    if (islands.some((island) => island.cell === cell)) setPicked(cell);
    else change(findGapAt(puzzle, state, cell));
  }

  function onKeyDown(event: KeyboardEvent): void {
    const direction = arrows[event.key];
    if (picked === null || locked) return keys.onKeyDown(event);
    if (direction) change(findLinkTowards(puzzle, picked, direction));
    else if ([' ', 'Enter', 'Escape'].includes(event.key)) setPicked(null);
    else return;
    event.preventDefault();
  }

  function leaveKeys(): void {
    hideCursor();
    setPicked(null);
  }

  function locate(event: PointerEvent): Point {
    const box = (event.currentTarget as Element).getBoundingClientRect();
    return {
      x: ((event.clientX - box.left) / box.width) * size,
      y: ((event.clientY - box.top) / box.height) * size,
    };
  }

  function follow(changed: Touch | null): void {
    touch.current = changed;
    setPreview(changed);
  }

  function onPointerDown(event: PointerEvent): void {
    if (locked || touch.current || event.button !== 0) return;
    (event.currentTarget as Element).setPointerCapture(event.pointerId);
    leaveKeys();
    setRefusal([]);
    const start = locate(event);
    const pointerId = event.pointerId;
    follow({ pointerId, start, link: findTouched(puzzle, state, start, start) });
  }

  function onPointerMove(event: PointerEvent): void {
    const active = touch.current;
    if (active?.pointerId !== event.pointerId) return;
    const touched = findTouched(puzzle, state, active.start, locate(event));
    if (touched !== active.link) follow({ ...active, link: touched });
  }

  function onPointerUp(event: PointerEvent): void {
    const active = touch.current;
    if (active?.pointerId !== event.pointerId) return;
    follow(null);
    change(active.link);
  }

  // Neither a touch nor a picked island may outlive the puzzle it belongs to.
  useEffect(() => {
    follow(null);
    setPicked(null);
    setRefusal([]);
  }, [puzzle]);
  useEffect(() => {
    if (refusal.length === 0) return;
    const timer = setTimeout(() => setRefusal([]), refusalTime);
    return () => clearTimeout(timer);
  }, [refusal]);

  return (
    <div class="board-keys" {...keys} onKeyDown={onKeyDown} onBlur={leaveKeys}>
      <svg
        class="board"
        viewBox={`${-margin} ${-margin} ${size + 2 * margin} ${size + 2 * margin}`}
        role="img"
        aria-label={`Bridges board, ${size} by ${size}`}
      >
        <rect
          class="sea"
          x={-margin}
          y={-margin}
          width={size + 2 * margin}
          height={size + 2 * margin}
          rx="0.45"
        />
        {from !== null &&
          directions.map((direction) => {
            const open = findLinkTowards(puzzle, from, direction);
            if (open === null || shown.bridges[open]! > 0) return null;
            if (findInTheWay(puzzle, state, open).length > 0) return null;
            return <path key={direction} class="route" d={bridgePath(size, links[open]!, 1)} />;
          })}
        {links.map((each, index) => {
          const count = shown.bridges[index]!;
          const isTouched = index === link && inTheWay.length === 0;
          // What is about to go stays visible until the finger is lifted.
          const drawn = count || (isTouched ? state.bridges[index]! : 0);
          if (drawn === 0) return null;
          const looks = [
            isTouched && (count > 0 ? 'bridge-coming' : 'bridge-going'),
            inTheWay.includes(index) && 'bridge-in-the-way',
            wrong.has(index) && 'mark-wrong',
            since && since.bridges[index] !== count && 'mark-new',
          ];
          return (
            <path
              key={index}
              class={`bridge ${looks.filter(Boolean).join(' ')}`}
              data-link={index}
              data-bridges={count}
              d={bridgePath(size, each, drawn)}
            />
          );
        })}
        {islands.map((island) => (
          <IslandShape
            key={island.cell}
            island={island}
            size={size}
            bridges={countBridges(links, shown.bridges, island.cell)}
            isPicked={island.cell === from}
          />
        ))}
        {cursor !== null && (
          <rect
            class="board-cursor"
            x={(cursor % size) + 0.04}
            y={Math.floor(cursor / size) + 0.04}
            width="0.92"
            height="0.92"
            rx="0.2"
          />
        )}
        {/* Input is measured against this rectangle, which matches the cells exactly. */}
        <rect
          class="board-input"
          width={size}
          height={size}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={() => follow(null)}
        />
      </svg>
    </div>
  );
}

/** One line from island to island, or two next to each other. */
function bridgePath(size: number, link: Link, bridges: number): string {
  const [from, to] = [middleOf(size, link.from), middleOf(size, link.to)];
  return (bridges === 1 ? [0] : [-0.1, 0.1])
    .map((aside) =>
      isHorizontal(size, link)
        ? `M${from.x} ${from.y + aside}H${to.x}`
        : `M${from.x + aside} ${from.y}V${to.y}`,
    )
    .join('');
}

interface IslandProps {
  island: Island;
  size: number;
  /** How many it has now. */
  bridges: number;
  isPicked: boolean;
}

function IslandShape({ island: { cell, number }, size, bridges, isPicked }: IslandProps) {
  const { x, y } = middleOf(size, cell);
  const looks = [
    bridges === number && 'island-complete',
    bridges > number && 'island-over',
    isPicked && 'island-picked',
  ];
  return (
    <g class={`island ${looks.filter(Boolean).join(' ')}`} data-cell={cell}>
      <circle cx={x} cy={y} r={islandRadius} />
      <text style={{ fontSize: `${numberSize}px` }} x={x} y={y + numberSize * toBaseline}>
        {number}
      </text>
    </g>
  );
}
