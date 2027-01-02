/**
 * Some lines are thicker, to make counting easier. Up to four cells can be seen at a glance,
 * so they are four apart if that fits, and otherwise five.
 */
export function linePaths(size: number): { thin: string; thick: string } {
  const group = size % 4 === 0 ? 4 : 5;
  let [thin, thick] = ['', ''];
  for (let line = 1; line < size; line++) {
    const path = `M${line} 0v${size}M0 ${line}h${size}`;
    if (line % group === 0) thick += path;
    else thin += path;
  }
  return { thin, thick };
}
