/** זזים עם קיפלי (סעיף 9.4): 6 תנועות של 10 שניות, בלי ניקוד */
export const MOVES = ['jump', 'stretch', 'arms', 'one_leg', 'toes', 'breathe'] as const;
export type MoveId = (typeof MOVES)[number];

export function moveAt(elapsedSec: number, moveSec: number): { index: number; left: number; totalLeft: number; done: boolean } {
  const total = MOVES.length * moveSec;
  const e = Math.max(0, Math.min(total, elapsedSec));
  const done = e >= total;
  const index = done ? MOVES.length - 1 : Math.floor(e / moveSec);
  return { index, left: done ? 0 : Math.ceil((index + 1) * moveSec - e), totalLeft: Math.ceil(total - e), done };
}
