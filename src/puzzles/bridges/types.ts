export interface Island {
  cell: number;
  /** How many bridges have to end here. */
  number: number;
}

/** Two islands that can be joined, because there is only water between them. */
export interface Link {
  /** The cell of the island on the left or at the top. */
  from: number;
  /** The cell of the other island, in the same row or column. */
  to: number;
}

/** Everything that the player gets to see. */
export interface Layout {
  size: number;
  /** In the order of their cells. */
  islands: Island[];
  links: Link[];
}

export interface BridgesPuzzle extends Layout {
  /** How many bridges each link has. */
  solution: number[];
}

export interface BridgesState {
  /** How many bridges each link has. */
  bridges: number[];
}

/** Gives every listed link the same number of bridges, so that clearing the board is one move. */
export interface BridgesMove {
  links: number[];
  bridges: number;
}
