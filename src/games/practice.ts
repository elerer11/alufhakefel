import { isDue } from '../domain/pedagogicalEngine';
import type { LocalDate, PairRecord } from '../domain/types';

/**
 * ״גישה לחזרות מומלצות״ בלוח התרגול: הכפולות שמופיעות הכי הרבה בזוגות שממתינים לחזרה היום,
 * בזוגות שצריכים רענון, או בזוגות שנמצאים בלמידה. עד שלוש כפולות, בלי 1 ו־10 כשיש אחרות.
 */
export function recommendedMultipliers(pairs: Record<string, PairRecord>, today: LocalDate, max = 3): number[] {
  const count = new Map<number, number>();
  for (const p of Object.values(pairs)) {
    const relevant = (p.masteryState !== 'unseen' && isDue(p, today)) || p.needsRefresh || p.masteryState === 'learning';
    if (!relevant) continue;
    for (const m of new Set([p.a, p.b])) count.set(m, (count.get(m) ?? 0) + 1);
  }
  const ranked = [...count.entries()].sort((x, y) => y[1] - x[1] || x[0] - y[0]).map(([m]) => m);
  const core = ranked.filter((m) => m !== 1 && m !== 10);
  return (core.length ? core : ranked).slice(0, max).sort((a, b) => a - b);
}

/** כפולות התחלתיות למשחק: מהקישור (״?m=3,7״), אחרת הבחירה בהגדרות, אחרת ריק */
export function initialMultipliers(param: string | undefined, selected: readonly number[]): number[] {
  const fromParam = (param ?? '')
    .split(',')
    .map(Number)
    .filter((n) => Number.isInteger(n) && n >= 1 && n <= 10);
  if (fromParam.length) return [...new Set(fromParam)].sort((a, b) => a - b);
  return [...selected];
}

/** השיא הגבוה ביותר במפתחות שמתחילים ב־prefix (למשל ״balloons:calm:״ – כל הבסיסים) */
export function bestWithPrefix(scores: Record<string, number>, prefix: string): number | undefined {
  let best: number | undefined;
  for (const [k, v] of Object.entries(scores)) if (k === prefix || k.startsWith(`${prefix}:`)) best = best === undefined ? v : Math.max(best, v);
  return best;
}
