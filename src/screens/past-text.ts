import { formatTime, type Game } from '../game/game';

/** For example "Solved in 4:07 · difficulty 3.4 · felt 3". */
export function describeResult(game: Game, isCurrent: boolean, score: number | undefined): string {
  const { completed, elapsedMs, felt, solveId } = game;
  const time = formatTime(elapsedMs);
  if (!completed) return `${isCurrent ? 'In progress' : 'Not finished'}, ${time} so far`;
  // The play screen is still going to ask how hard it felt, and this would sway the answer.
  if (isCurrent && solveId && felt === undefined) return 'Solved';
  return [
    `Solved in ${time}`,
    score !== undefined && `difficulty ${score.toFixed(1)}`,
    felt !== undefined && `felt ${felt}`,
  ]
    .filter(Boolean)
    .join(' · ');
}

/** For example "Today" or "Tuesday 29 December". The year is only added if it is another one. */
export function formatDay(time: number | undefined, now = new Date()): string {
  if (time === undefined) return 'Latest';
  const date = new Date(time);
  const daysAgo = (days: number) =>
    new Date(now.getFullYear(), now.getMonth(), now.getDate() - days).toDateString();
  if (date.toDateString() === daysAgo(0)) return 'Today';
  if (date.toDateString() === daysAgo(1)) return 'Yesterday';
  const isThisYear = date.getFullYear() === now.getFullYear();
  return date.toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    ...(!isThisYear && { year: 'numeric' }),
  });
}
