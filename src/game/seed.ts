/**
 * Seeds get read from one screen and typed on another, so they are short and leave out
 * whatever is easily mixed up: 0 and o, 1 and l and i and j, 2 and z, 5 and s, 8 and b, 9 and
 * g and q, u and v, and m, which looks like rn. Without vowels they don't form words.
 */
export const seedCharacters = 'cdfghknprtwxy3467';

/** For example "k7f-4xp", one of 24 million. The only place where chance comes in. */
export function randomSeed(): string {
  const characters = [...crypto.getRandomValues(new Uint32Array(6))].map(
    (value) => seedCharacters[value % seedCharacters.length],
  );
  return `${characters.slice(0, 3).join('')}-${characters.slice(3).join('')}`;
}

/** What it takes to make a puzzle again. Only the seed is always there when it was typed. */
export interface PuzzleCode {
  variantId?: string;
  seed: string;
  version?: number;
}

/** As shown below a board, for example "8x8 · k7f-4xp · v1". */
export const formatCode = ({ variantId, seed, version }: Required<PuzzleCode>) =>
  `${variantId} · ${seed} · v${version}`;

/** Reads a seed or a whole code, however it was typed. Null if it can't be either. */
export function readCode(text: string): PuzzleCode | null {
  const parts = text.toLowerCase().replace(/[–—]/g, '-').split(/[\s·]+/).filter(Boolean);
  const version = /^v(\d+)$/.exec(parts.length > 1 ? parts.at(-1)! : '')?.[1];
  if (version) parts.pop();
  const typed = parts.pop();
  if (!typed || parts.length > 1) return null;
  return {
    seed: typed.replace(/^(\w{3})(\w{3})$/, '$1-$2'),
    ...(parts[0] && { variantId: parts[0] }),
    ...(version && { version: Number(version) }),
  };
}
