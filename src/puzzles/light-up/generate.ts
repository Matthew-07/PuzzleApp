import { edgeNeighbours } from '../cells';
import { createRng, type Rng } from '../random';
import { createGrid, type Grid } from './grid';
import { isSolved, solve } from './solve';
import type { LightUpPuzzle, Wall } from './types';

/** With fewer, hardly any board has a single solution. With more, the light doesn't get far. */
const percentWalls = 22;
/** On average it takes about ten, so this is never reached. */
const maxAttempts = 2000;

/**
 * Makes random boards until one has a single solution that can be found without guessing, and
 * that takes more than the direct steps. Then it leaves out every number that isn't needed.
 */
export function generatePuzzle(size: number, seed: string, version: number): LightUpPuzzle {
  const rng = createRng(`light-up/${version}/${size}/${seed}`);
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const grid = createGrid(size, placeWalls(size, rng));
    const solution = placeBulbs(grid, rng);
    const walls = hideNumbers(grid, countBulbs(grid, solution), rng);
    if (walls && !isSolved(solve(grid, walls, true))) return { size, walls, solution };
  }
  throw new Error(`Seed ${seed} gives no ${size}×${size} light up`);
}

/** Half a turn leaves the walls as they are. That looks better, and more of these boards work. */
function placeWalls(size: number, rng: Rng): boolean[] {
  const isWall = new Array<boolean>(size * size).fill(false);
  const wanted = Math.round((isWall.length * percentWalls) / 100);
  let count = 0;
  for (const cell of rng.shuffle([...isWall.keys()])) {
    if (count >= wanted) break;
    if (isWall[cell]) continue;
    const pair = [...new Set([cell, isWall.length - 1 - cell])];
    for (const each of pair) isWall[each] = true;
    if (pair.some((each) => makesBlock(size, isWall, each) || closesIn(size, isWall, each))) {
      for (const each of pair) isWall[each] = false;
    } else {
      count += pair.length;
    }
  }
  return isWall;
}

/** Whether a wall completes a square of 2×2, which looks heavy. */
function makesBlock(size: number, isWall: readonly boolean[], wall: number): boolean {
  const corners = [wall, wall - 1, wall - size, wall - size - 1];
  return corners.some((corner) => {
    if (corner < 0 || corner % size === size - 1) return false;
    return [corner, corner + 1, corner + size, corner + size + 1].every((cell) => isWall[cell]);
  });
}

/** Whether an open cell beside a wall sees no other. Its bulb would be given away. */
const closesIn = (size: number, isWall: readonly boolean[], wall: number) =>
  edgeNeighbours(size, wall).some(
    (cell) => !isWall[cell] && edgeNeighbours(size, cell).every((next) => isWall[next]),
  );

/** Puts bulbs in dark cells until there are none left, so that they always follow the rules. */
function placeBulbs({ isWall, sees }: Grid, rng: Rng): number[] {
  const isLit = [...isWall];
  const bulbs = rng.shuffle([...isWall.keys()]).filter((cell) => {
    if (isLit[cell]) return false;
    for (const each of [cell, ...sees[cell]!]) isLit[each] = true;
    return true;
  });
  return bulbs.sort((a, b) => a - b);
}

function countBulbs({ isWall, beside }: Grid, solution: readonly number[]): Wall[] {
  const bulbs = new Set(solution);
  return isWall.flatMap((wall, cell) =>
    wall ? [{ cell, number: beside[cell]!.filter((each) => bulbs.has(each)).length }] : [],
  );
}

/** Leaves out numbers as long as the board can be solved. Null if it can't be with all of them. */
function hideNumbers(grid: Grid, all: readonly Wall[], rng: Rng): Wall[] | null {
  if (!isSolved(solve(grid, all))) return null;
  let walls = [...all];
  for (const index of rng.shuffle([...all.keys()])) {
    const fewer = walls.with(index, { cell: all[index]!.cell, number: null });
    if (isSolved(solve(grid, fewer))) walls = fewer;
  }
  return walls;
}
