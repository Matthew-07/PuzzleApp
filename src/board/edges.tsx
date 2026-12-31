import type { FillMark } from '../puzzles/filling';
import { placeOfEdge } from '../puzzles/edges';
import './edges.css';

interface Props {
  /** Of the board, in cells. */
  size: number;
  marks: readonly FillMark[];
  /** Empty edges with an automatic cross. */
  automatic: ReadonlySet<number>;
  /** The edges that a touch in progress is about, whose marks are shown as they will be. */
  touched: readonly number[];
  /** An extra class to change how the mark on an edge looks. */
  lookOf(edge: number): string;
}

/** The lines and crosses on the edges of cells. */
export function EdgeMarks({ size, marks, automatic, touched, lookOf }: Props) {
  const lookAt = (edge: number) => (touched.includes(edge) ? 'edge-coming' : lookOf(edge));
  return (
    <>
      {/* A single path, or it would be darker where edges meet. */}
      {touched.length > 0 && (
        <path class="edge-touched" d={touched.map((edge) => linePath(size, edge)).join('')} />
      )}
      {marks.map((mark, edge) => {
        if (mark === 'filled' || (mark === 'empty' && !automatic.has(edge))) return null;
        const look = mark === 'cross' ? lookAt(edge) : 'mark-automatic';
        return (
          <path key={edge} class={`edge-cross ${look}`} data-edge={edge} d={crossPath(size, edge)} />
        );
      })}
      {marks.map((mark, edge) =>
        mark === 'filled' ? (
          <path
            key={edge}
            class={`edge-line ${lookAt(edge)}`}
            data-edge={edge}
            d={linePath(size, edge)}
          />
        ) : null,
      )}
    </>
  );
}

function linePath(size: number, edge: number): string {
  const { x, y, isAcross } = placeOfEdge(size, edge);
  return `M${x} ${y}${isAcross ? 'h1' : 'v1'}`;
}

function crossPath(size: number, edge: number): string {
  const { x, y, isAcross } = placeOfEdge(size, edge);
  const [middle, line] = isAcross ? [x + 0.5, y] : [x, y + 0.5];
  return `M${middle - 0.1} ${line - 0.1}l.2 .2m0-.2-.2 .2`;
}
