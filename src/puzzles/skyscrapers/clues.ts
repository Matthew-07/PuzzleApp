import type { Candidates, Deduction } from '../candidates';

/** For each clue, the cells of its row or column, starting with the nearest. */
export type Sightlines = readonly (readonly number[])[];

/** In the order of the clues: both ends of each row, then both ends of each column. */
export function findSightlines(size: number): Sightlines {
  const places = Array.from({ length: size }, (_, place) => place);
  const rows = places.map((row) => places.map((column) => row * size + column));
  const columns = places.map((column) => places.map((row) => row * size + column));
  return [...rows, ...columns].flatMap((line) => [line, line.toReversed()]);
}

/** How many buildings stand out above all those in front of them. */
export function countSeen(heights: readonly number[]): number {
  let seen = 0;
  let highest = 0;
  for (const height of heights) {
    if (height <= highest) continue;
    highest = height;
    seen++;
  }
  return seen;
}

/** Every clue of a full board. */
export const findClues = (size: number, solution: readonly number[]): number[] =>
  findSightlines(size).map((cells) => countSeen(cells.map((cell) => solution[cell]!)));

type Clues = readonly (number | null)[];

/**
 * Keeps tall buildings away from high clues. To see 4 buildings with heights up to 6, there have
 * to be three in front of a 6, two in front of a 5 and one in front of a 4. For a 1, the tallest
 * building is right there.
 *
 * `fitClues` finds all of this too, but it is easier to see.
 */
export function clueLimits(sightlines: Sightlines, clues: Clues): Deduction {
  return (candidates) => {
    let hasChanged = false;
    clues.forEach((clue, index) => {
      if (clue === null) return;
      const cells = sightlines[index]!;
      const size = cells.length;
      cells.forEach((cell, place) => {
        const highest = Math.min(size, size - clue + 1 + place);
        const lowest = clue === 1 && place === 0 ? size : 1;
        const kept = candidates[cell]! & ((1 << highest) - 1) & -(1 << (lowest - 1));
        if (kept === candidates[cell]) return;
        candidates[cell] = kept;
        hasChanged = true;
      });
    });
    return hasChanged;
  };
}

/** Enough for 9 heights, and one more for having seen nothing yet. */
const most = 10;
/** Used again for every clue, as the generator solves thousands of boards. */
const fitting = new Uint16Array((most + 1) * most);
let seenBefore = new Uint16Array(most);
let seenAfter = new Uint16Array(most);

/**
 * Leaves only heights with which a clue can still come out right, going by what the other cells
 * of the line can be. For example, a 3 can't stand where at least four would then be seen.
 *
 * It looks at one clue at a time, and mostly ignores that a line can't have a height twice. That
 * only allows too much, so whatever is removed is impossible in every solution.
 */
export function fitClues(sightlines: Sightlines, clues: Clues): Deduction {
  /** What each line was left with. As long as it stays that way, there is nothing new in it. */
  const before = sightlines.map((cells) => new Uint16Array(cells.length));
  return (candidates) => {
    let hasChanged = false;
    for (let index = 0; index < clues.length; index++) {
      const clue = clues[index]!;
      const cells = sightlines[index]!;
      const last = before[index]!;
      if (clue === null || cells.every((cell, place) => candidates[cell] === last[place])) continue;
      if (fitClue(cells, clue, candidates)) hasChanged = true;
      for (let place = 0; place < cells.length; place++) last[place] = candidates[cells[place]!]!;
    }
    return hasChanged;
  };
}

/**
 * All that matters about the cells in front of a place is how high they go and how many of them
 * can be seen. The numbers seen that are possible are kept as bits, for each highest building.
 */
function fitClue(cells: readonly number[], clue: number, candidates: Candidates): boolean {
  const size = cells.length;

  // From the far end: how many can have been seen before a place, for the clue to come out.
  // The tallest building is always seen in the end.
  for (let highest = 0; highest <= size; highest++) {
    fitting[size * most + highest] = highest === size ? 1 << clue : 0;
  }
  for (let place = size - 1; place > 0; place--) {
    const heights = candidates[cells[place]!]!;
    for (let highest = 0; highest <= size; highest++) {
      const lower = ((1 << highest) - 1) >> 1;
      let fits = heights & lower ? fitting[(place + 1) * most + highest]! : 0;
      for (let height = highest + 1; height <= size; height++) {
        if (heights & (1 << (height - 1))) fits |= fitting[(place + 1) * most + height]! >> 1;
      }
      fitting[place * most + highest] = fits;
    }
  }

  // From the clue: how many can really have been seen.
  let hasChanged = false;
  seenBefore.fill(0);
  seenBefore[0] = 1;
  for (let place = 0; place < size; place++) {
    const cell = cells[place]!;
    const heights = candidates[cell]!;
    let kept = 0;
    seenAfter.fill(0);
    for (let height = 1; height <= size; height++) {
      if (!(heights & (1 << (height - 1)))) continue;
      for (let highest = 0; highest <= size; highest++) {
        if (seenBefore[highest] === 0 || highest === height) continue;
        const next = Math.max(highest, height);
        const seen = height > highest ? seenBefore[highest]! << 1 : seenBefore[highest]!;
        const fits = seen & fitting[(place + 1) * most + next]!;
        if (fits === 0) continue;
        kept |= 1 << (height - 1);
        seenAfter[next]! |= fits;
      }
    }
    if (kept !== heights) {
      candidates[cell] = kept;
      hasChanged = true;
    }
    [seenBefore, seenAfter] = [seenAfter, seenBefore];
  }
  return hasChanged;
}
