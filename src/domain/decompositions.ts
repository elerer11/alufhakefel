import { unlockAchievement, type AchievementId } from './achievements';
import { config } from './config';
import { pairKey } from './facts';
import type { StrategyId } from './strategies';
import type { ProfileEnvelope } from './types';

/**
 * פירוק של תרגיל rows × cols לפי השורות (מוסכמה: a × b = a שורות של b).
 * parts – חלקי השורות עם סימן: 5 + 2 עבור 7 × 8, או 10 − 1 עבור 9 × 7.
 * החלק הראשון הוא ״העוגן״.
 */
export interface Decomposition {
  rows: number;
  cols: number;
  parts: Array<{ r: number; sign: 1 | -1 }>;
}

export interface DecompStep {
  /** ביטוי LTR */
  expr: string;
  value: number;
  kind: 'partial' | 'combine';
}

/** פירוק תקין: כל החלקים חיוביים, בטווח הלוח, הראשון בסימן +, וסכום החלקים הוא בדיוק מספר השורות */
export function isValidDecomposition(d: Decomposition): boolean {
  if (d.parts.length < 2 || d.parts[0]!.sign !== 1) return false;
  if (!d.parts.every((p) => Number.isInteger(p.r) && p.r >= 1 && p.r <= config.factorMax)) return false;
  return d.parts.reduce((s, p) => s + p.sign * p.r, 0) === d.rows && d.rows >= 1 && d.cols >= 1;
}

/** פיצול חיבורי ל־p ועוד (rows − p), החלק הגדול ראשון */
export function splitDecomposition(rows: number, cols: number, p: number): Decomposition {
  const q = rows - p;
  const [x, y] = p >= q ? [p, q] : [q, p];
  return { rows, cols, parts: [{ r: x, sign: 1 }, { r: y, sign: 1 }] };
}

/** מזהה ייחודי לפירוק (נשמר בפרופיל): ״7x8:5+2״ */
export function decompositionKey(d: Decomposition): string {
  const parts = d.parts.map((p, i) => `${i === 0 ? '' : p.sign > 0 ? '+' : '-'}${p.r}`).join('');
  return `${d.rows}x${d.cols}:${parts}`;
}

export function parseDecompositionKey(key: string): Decomposition | null {
  const m = /^(\d{1,2})x(\d{1,2}):(\d{1,2})((?:[+-]\d{1,2})+)$/.exec(key);
  if (!m) return null;
  const parts: Decomposition['parts'] = [{ r: Number(m[3]), sign: 1 }];
  for (const t of m[4]!.match(/[+-]\d{1,2}/g) ?? []) parts.push({ r: Number(t.slice(1)), sign: t[0] === '-' ? -1 : 1 });
  const d = { rows: Number(m[1]), cols: Number(m[2]), parts };
  return isValidDecomposition(d) ? d : null;
}

/** שם הדרך בספריית הדרכים (סעיף 5.3) כשהפירוק תואם לה; אחרת מזהה כללי */
export function strategyName(d: Decomposition): StrategyId | `split_${number}_${number}` | `minus_${number}_${number}` | 'other' {
  if (d.parts.length !== 2) return 'other';
  const [x, y] = [d.parts[0]!, d.parts[1]!];
  if (y.sign === 1) {
    if (x.r === 5 && y.r === 1) return 'five_plus_one';
    if (x.r === 5 && y.r === 2) return 'five_plus_two';
    if (x.r === 2 && y.r === 1) return 'two_plus_one';
    if (x.r === 2 && y.r === 2) return 'double_double';
    if (x.r === 4 && y.r === 4) return 'double_four';
    if (y.r === 1) return 'add_one_row';
    return `split_${x.r}_${y.r}`;
  }
  if (x.r === 10 && y.r === 1) return 'ten_minus_one';
  if (x.r === d.cols && y.r === 1) return 'square_minus';
  return `minus_${x.r}_${y.r}`;
}

export function decompositionSteps(d: Decomposition): DecompStep[] {
  const steps: DecompStep[] = d.parts.map((p) => ({ expr: `${p.r} × ${d.cols} = ${p.r * d.cols}`, value: p.r * d.cols, kind: 'partial' }));
  const total = d.parts.reduce((s, p) => s + p.sign * p.r * d.cols, 0);
  const combine = d.parts.map((p, i) => `${i === 0 ? '' : p.sign > 0 ? ' + ' : ' − '}${p.r * d.cols}`).join('') + ` = ${total}`;
  steps.push({ expr: combine, value: total, kind: 'combine' });
  return steps;
}

/**
 * רישום פירוק שהילד ביצע בפועל ואומת (מכפלות חלקיות וסכום נכונים).
 * מעדכן את ספירת השימוש בדרך לזוג (ל״ללמד את קיפלי״), ואת רשימת הפירוקים המאומתים (להישג ״שתי דרכים״).
 * לא משנה את מצב השליטה בזוג.
 */
export function recordVerifiedDecomposition(env: ProfileEnvelope, d: Decomposition, ctx: { now: number; achievementTitle(id: AchievementId): string }): { key: string; uses: number; achievements: AchievementId[] } {
  if (!isValidDecomposition(d)) throw new Error('invalid decomposition');
  const key = decompositionKey(d);
  const out: AchievementId[] = [];
  const pk = pairKey(d.rows, d.cols);
  const pair = env.pairs[pk];
  let uses = 0;
  if (pair) {
    uses = (pair.strategyUses[key] ?? 0) + 1;
    pair.strategyUses[key] = uses;
  }
  const exercise = `${d.rows}x${d.cols}`;
  const list = env.profile.verifiedDecompositions[exercise] ?? [];
  if (!list.includes(key)) env.profile.verifiedDecompositions[exercise] = [...list, key];
  if ((env.profile.verifiedDecompositions[exercise]?.length ?? 0) >= config.twoWaysMin && unlockAchievement(env.profile, 'two_ways_solver', ctx.achievementTitle('two_ways_solver'), ctx.now)) out.push('two_ways_solver');
  return { key, uses, achievements: out };
}
