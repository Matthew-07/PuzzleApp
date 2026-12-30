interface MarkProps {
  cell: number;
  /** Of the board, in cells. */
  size: number;
  /** An extra class to change how it looks. */
  look: string;
}

export function Filled({ cell, size, look }: MarkProps) {
  // Mistakes are also smaller, so colour isn't the only sign.
  const inset = look === 'mark-wrong' ? 0.2 : 0.06;
  return (
    <rect
      class={`mark-filled ${look}`}
      data-cell={cell}
      x={(cell % size) + inset}
      y={Math.floor(cell / size) + inset}
      width={1 - 2 * inset}
      height={1 - 2 * inset}
      rx="0.1"
    />
  );
}

export function Cross({ cell, size, look }: MarkProps) {
  return (
    <path
      class={`mark-cross ${look}`}
      data-cell={cell}
      d={`M${(cell % size) + 0.32} ${Math.floor(cell / size) + 0.32}l.36 .36m0-.36-.36 .36`}
    />
  );
}
