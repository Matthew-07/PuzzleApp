/** A tree around the middle of a cell, as SVG paths. Uneven, so that it looks grown. */
export const treeLeaves =
  'M-.093 .102A.11 .11 0 1 1-.241-.048A.15 .15 0 0 1-.082-.249A.15 .15 0 0 1 .209-.182' +
  'A.15 .15 0 0 1 .15 .11A.13 .13 0 0 1-.093 .102Z';
export const treeTrunk = 'M0 .1Q.01 .22 .03 .34';
/** Lit from the upper left: a smaller circle in each of the leaves' round parts. */
export const litLeaves = [
  { x: -0.214, y: 0.014, radius: 0.067 },
  { x: -0.124, y: -0.136, radius: 0.107 },
  { x: 0.036, y: -0.236, radius: 0.107 },
  { x: 0.136, y: -0.076, radius: 0.107 },
  { x: 0.006, y: 0.024, radius: 0.087 },
  { x: -0.044, y: -0.086, radius: 0.107 },
];
/** The side of the trunk that is in the shade. */
export const trunkShade = 'M.028 .1Q.038 .22 .056 .335';
