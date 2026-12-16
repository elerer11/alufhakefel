import type { Rng } from '../../domain/rng';

/** חוקרי לוח המאה (סעיף 9.2.5) */

export const multiplesUpTo100 = (base: number) => Array.from({ length: Math.floor(100 / base) }, (_, i) => (i + 1) * base);

export const commonMultiples = (x: number, y: number) => multiplesUpTo100(x).filter((n) => n % y === 0);

/** באילו טורים של לוח הכפל (1–10) המספר מופיע: k כך ש־n = k × m, עם m בין 1 ל־10 */
export const tablesContaining = (n: number) => Array.from({ length: 10 }, (_, i) => i + 1).filter((k) => n % k === 0 && n / k <= 10);

export type PatternId = 'even' | 'odd' | 'ends_0' | 'ends_0_5' | 'ends_base' | 'digit_sum_3' | 'over_10';

const digitSum = (n: number) => String(n).split('').reduce((s, d) => s + Number(d), 0);

export function patternHolds(id: PatternId, n: number, base: number): boolean {
  switch (id) {
    case 'even':
      return n % 2 === 0;
    case 'odd':
      return n % 2 === 1;
    case 'ends_0':
      return n % 10 === 0;
    case 'ends_0_5':
      return n % 5 === 0;
    case 'ends_base':
      return n % 10 === base % 10;
    case 'digit_sum_3':
      return digitSum(n) % 3 === 0;
    case 'over_10':
      return n > 10;
  }
}

/** הדפוס הנכון לכל בסיס במשימה 1 */
export const PATTERN_FOR: Record<number, PatternId> = { 2: 'even', 3: 'digit_sum_3', 4: 'even', 5: 'ends_0_5', 10: 'ends_0' };
export const PATTERN_BASES = [2, 3, 4, 5, 10] as const;
const ALL: PatternId[] = ['even', 'odd', 'ends_0', 'ends_0_5', 'ends_base', 'digit_sum_3', 'over_10'];

/** שאלת הדפוס: אחת שמתקיימת בכל הכפולות, ושתיים שנכשלות לפחות בכפולה אחת */
export function patternQuestion(base: number, rng: Rng): { correct: PatternId; options: PatternId[] } {
  const ms = multiplesUpTo100(base);
  const correct = PATTERN_FOR[base]!;
  const wrong = ALL.filter((id) => id !== correct && !ms.every((n) => patternHolds(id, n, base)));
  return { correct, options: rng.shuffle([correct, ...rng.shuffle(wrong).slice(0, 2)]) };
}

export interface HundredRound {
  base: number;
  common: [number, number];
  tablesNeeded: number;
}

export function hundredRound(rng: Rng, first: boolean, cfg: { firstBase: number; firstCommon: readonly number[]; tablesNeeded: number }): HundredRound {
  if (first) return { base: cfg.firstBase, common: [cfg.firstCommon[0]!, cfg.firstCommon[1]!], tablesNeeded: cfg.tablesNeeded };
  const commons: [number, number][] = [
    [3, 4],
    [2, 5],
    [4, 6],
    [3, 5],
    [2, 3],
    [6, 8],
  ];
  return { base: rng.pick(PATTERN_BASES), common: rng.pick(commons), tablesNeeded: cfg.tablesNeeded };
}

/** הבדלים בין הבחירה לבין הקבוצה הנכונה */
export function diffSelection(selected: readonly number[], correct: readonly number[]): { missed: number[]; extra: number[] } {
  const s = new Set(selected);
  const c = new Set(correct);
  return { missed: correct.filter((n) => !s.has(n)), extra: selected.filter((n) => !c.has(n)).sort((x, y) => x - y) };
}
