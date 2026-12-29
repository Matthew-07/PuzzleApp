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
