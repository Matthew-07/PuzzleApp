interface Props {
  cell: number;
  /** Of the board, in cells. */
  size: number;
  /** An extra class to change how it looks. */
  look: string;
}

/** Glass above a screw base. */
export function Bulb({ cell, size, look }: Props) {
  return (
    <g
      class={`bulb ${look}`}
      data-cell={cell}
      transform={`translate(${(cell % size) + 0.5} ${Math.floor(cell / size) + 0.5})`}
    >
      <path
        class="bulb-glass"
        d="M-.11 .15c0-.09-.14-.13-.14-.27a.25 .25 0 0 1 .5 0c0 .14-.14 .18-.14 .27Z"
      />
      <path class="bulb-base" d="M-.1 .24h.2m-.16 .08h.12" />
    </g>
  );
}
