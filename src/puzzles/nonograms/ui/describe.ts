import { capital, list } from '../../describe';
import type { Line, NonogramStep, Part, Technique } from '../steps';
import type { NonogramPuzzle } from '../types';
import type { NonogramPage } from './pages';

const names: Record<Technique, string> = {
  oneWay: 'One way left',
  placed: 'One place left',
  overlap: 'Overlap',
  reach: 'Out of reach',
  gap: 'Small gaps',
  long: 'Too long',
  ways: 'Comparing all ways',
};

export const nameStep = ({ technique, lines }: NonogramStep) =>
  lines.length > 1 ? 'Line by line' : names[technique];

/** For example "rows 1, 2 and 5". All have to be of the same kind. */
export function nameLines(lines: readonly Line[]): string {
  const numbers = list(lines.map(({ index }) => index + 1));
  return `${lines[0]!.kind}${lines.length > 1 ? 's' : ''} ${numbers}`;
}

const ordinals = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth'];

/** For example "the 5 and the second 2". Equal numbers need telling apart. */
function nameRuns(clue: readonly number[], runs: readonly number[]): string {
  const names = runs.map((run) => {
    const length = clue[run]!;
    const equal = clue.flatMap((each, index) => (each === length ? [index] : []));
    if (equal.length === 1) return `the ${length}`;
    // Said once, for the first of them.
    if (equal.every((each) => runs.includes(each))) {
      if (run !== equal[0]) return null;
      return equal.length === 2 ? `both ${length}s` : `all the ${length}s`;
    }
    const place = equal.indexOf(run);
    return `the ${place === equal.length - 1 ? 'last' : ordinals[place]!} ${length}`;
  });
  return list(names.filter((name) => name !== null));
}

/** Explains a page in plain words, to read beside a board that shows its lines and cells. */
export function describeStep(puzzle: NonogramPuzzle, page: NonogramPage): string {
  const { step, completed } = page;
  const lines = (['row', 'column'] as const).flatMap((kind) => {
    const ofKind = completed.filter((line) => line.kind === kind);
    return ofKind.length > 0 ? [nameLines(ofKind)] : [];
  });
  const rest = completed.length > 1 ? 'the rest of each is' : 'the rest of it is';
  const then = lines.length > 0 ? ` That completes ${list(lines)}, so ${rest} blank.` : '';
  return describeReasons(puzzle, step) + then;
}

function describeReasons(puzzle: NonogramPuzzle, { lines, parts }: NonogramStep): string {
  const [{ kind, index }] = lines as [Line];
  if (lines.length > 1) {
    return (
      `Each of these ${kind}s can be looked at by itself. The marked cells are the same in every ` +
      'way that its numbers fit.'
    );
  }
  const clue = (kind === 'row' ? puzzle.rows : puzzle.columns)[index]!;
  /** Whether an earlier sentence was about crossed cells. */
  let hasCrossed = false;
  const sentences = parts.map((part) => {
    const sentence = describePart(part, clue, kind, hasCrossed ? 'other ' : '');
    hasCrossed ||= part.crossed.length > 0;
    return sentence;
  });
  return sentences.join(' ');
}

function describePart(
  { technique, runs, filled, crossed }: Part,
  clue: readonly number[],
  kind: Line['kind'],
  other: string,
): string {
  const which = nameRuns(clue, runs);
  const isOne = runs.length === 1;
  const cells = crossed.length > 1 ? 'cells' : 'cell';
  const are = crossed.length > 1 ? 'are' : 'is';

  switch (technique) {
    case 'oneWay':
      return clue.length > 1
        ? `There is only one way left to fit the numbers of this ${kind}.`
        : `There is only one place left for the ${clue[0]}.`;
    case 'placed': {
      const beside =
        crossed.length > 0 ? `, so the ${cells} beside ${isOne ? 'it' : 'them'} ${are} blank` : '';
      if (filled.length === 0)
        return `${capital(which)} ${isOne ? 'is' : 'are'} complete${beside}.`;
      return `${capital(which)} can only go in one place${isOne ? '' : ' each'}${beside}.`;
    }
    case 'overlap': {
      const marked = filled.length > 1 ? 'the marked cells' : 'the marked cell';
      const numbers = clue.length > 1 ? 'all numbers' : which;
      return (
        `The bars show ${numbers} pushed to one end, and then to the other. ` +
        `Either way, ${which} ${isOne ? 'covers' : 'cover'} ${marked}.`
      );
    }
    case 'reach':
      return `No number gets to the ${other}crossed ${cells}.`;
    case 'gap': {
      const gaps = crossed.length > 1 ? 'The gaps at' : 'The gap at';
      return `${gaps} the ${other}crossed ${cells} ${are} too small for any number that could go there.`;
    }
    case 'long':
      return (
        `Filling ${crossed.length > 1 ? 'one of ' : ''}the ${other}crossed ${cells} would make a ` +
        'run longer than any number that could be there.'
      );
    case 'ways':
      return `The ${other}marked cells are the same in every way that the numbers fit.`;
  }
}

/** What to ask yourself to find the step, without giving it away. */
export function askAbout({ size, rows, columns }: NonogramPuzzle, { step }: NonogramPage) {
  const [{ kind, index }] = step.lines as [Line];
  const clue = (kind === 'row' ? rows : columns)[index]!;
  const questions: Record<Technique, string> = {
    oneWay:
      clue.length > 1
        ? `How can the numbers of this ${kind} still fit?`
        : `Where in this ${kind} can the ${clue[0]} still go?`,
    placed: 'Is there a number here that can only go in one place?',
    overlap: 'Push the numbers to one end, then to the other. Which cells are covered both times?',
    reach: 'Which cells are too far away for any of the numbers?',
    gap: 'Which gaps are too small for the numbers that could go there?',
    long: 'Where would one more filled cell make a run too long?',
    ways: 'What do all ways to fit these numbers have in common?',
  };
  const cells = Array.from({ length: size }, (_, at) =>
    kind === 'row' ? index * size + at : at * size + index,
  );
  return { question: questions[step.technique], cells };
}
