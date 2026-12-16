import { pairKey } from './facts';
import type { MasteryState, PairKey } from './types';

/**
 * ספריית דרכים (סעיף 5.3). מוסכמה: a × b = a שורות של b.
 * כל דרך מפרקת את מספר השורות (או את הגורם השני, אם הוא שמתאים) לעוגנים מוכרים.
 */
export type StrategyId = 'add_one_row' | 'double_double' | 'five_plus_one' | 'five_plus_two' | 'double_four' | 'ten_minus_one' | 'square_minus' | 'two_plus_one' | 'mnemonic_5678' | 'equal_groups';

export interface StrategyStep {
  /** ביטוי LTR, למשל "5 × 8 = 40" */
  expr: string;
  value: number;
}

export interface Strategy {
  id: StrategyId;
  /** שורות (rows) וגודל השורה (cols) שהדרך מתייחסת אליהם */
  rows: number;
  cols: number;
  /** העוגנים שהדרך נשענת עליהם */
  anchors: PairKey[];
  steps: StrategyStep[];
  /** ניסוח קצר (נבנה בקובץ התוכן לפי id) */
  formula: string;
  result: number;
  anchorsKnown: boolean;
}

type Known = (key: PairKey) => boolean;

function build(id: StrategyId, rows: number, cols: number, parts: Array<[number, number, 1 | -1]>, formula: string, known: Known): Strategy {
  const steps: StrategyStep[] = parts.map(([r, c]) => ({ expr: `${r} × ${c} = ${r * c}`, value: r * c }));
  const total = parts.reduce((s, [r, c, sign]) => s + sign * r * c, 0);
  const anchors = [...new Set(parts.map(([r, c]) => pairKey(r, c)))];
  steps.push({ expr: parts.map(([r, c, sign], i) => `${i === 0 ? '' : sign > 0 ? ' + ' : ' − '}${r * c}`).join('') + ` = ${total}`, value: total });
  return { id, rows, cols, anchors, steps, formula, result: total, anchorsKnown: anchors.every(known) };
}

/** דרכים לפירוק מספר השורות r עבור שורות של c */
function forRows(r: number, c: number, known: Known): Strategy[] {
  const out: Strategy[] = [];
  switch (r) {
    case 3:
      out.push(build('two_plus_one', r, c, [[2, c, 1], [1, c, 1]], `3 × ${c} = 2 × ${c} + ${c}`, known));
      break;
    case 4:
      out.push(build('double_double', r, c, [[2, c, 1], [2, c, 1]], `4 × ${c} = 2 × ${c} + 2 × ${c}`, known));
      break;
    case 6:
      out.push(build('five_plus_one', r, c, [[5, c, 1], [1, c, 1]], `6 × ${c} = 5 × ${c} + ${c}`, known));
      break;
    case 7:
      out.push(build('five_plus_two', r, c, [[5, c, 1], [2, c, 1]], `7 × ${c} = 5 × ${c} + 2 × ${c}`, known));
      if (c === 8) out.push(build('square_minus', r, c, [[8, 8, 1], [1, 8, -1]], `7 × 8 = 8 × 8 − 8`, known));
      break;
    case 8:
      out.push(build('double_four', r, c, [[4, c, 1], [4, c, 1]], `8 × ${c} = 4 × ${c} + 4 × ${c}`, known));
      break;
    case 9:
      out.push(build('ten_minus_one', r, c, [[10, c, 1], [1, c, -1]], `9 × ${c} = 10 × ${c} − ${c}`, known));
      break;
  }
  return out;
}

export interface TailoredStrategies {
  /** הדרך המוצעת קודם (אחת) */
  primary: Strategy | null;
  /** דרכים נוספות לבחירה */
  others: Strategy[];
  /** כשהעוגן לא מוכר – חוזרים לציור של קבוצות שוות וקפיצות */
  fallbackToDrawing: boolean;
  /** התזכורת 5,6,7,8 → 56 = 7×8 – רק אחרי הבנה */
  mnemonic: string | null;
}

/**
 * מחזיר דרכים לפי מה שהילד כבר יודע. `stateOf` מחזיר את מצב השליטה בזוג.
 * a × b מוצג כ־a שורות של b. בודקים גם את הפירוק בכיוון ההפוך (b שורות של a).
 */
export function getTailoredStrategies(a: number, b: number, stateOf: (key: PairKey) => MasteryState, opts: { understood?: boolean } = {}): TailoredStrategies {
  const known: Known = (k) => {
    if (k.startsWith('1_')) return true; // קבוצה אחת של c – תמיד ידוע
    const s = stateOf(k);
    return s === 'independent' || s === 'stable';
  };
  const all = [...forRows(a, b, known), ...(a !== b ? forRows(b, a, known) : [])];
  // מעדיפים: עוגנים מוכרים → פירוק לפי השורות כפי שהוצגו → פחות צעדים
  const ranked = [...all].sort((x, y) => Number(y.anchorsKnown) - Number(x.anchorsKnown) || Number(y.rows === a) - Number(x.rows === a) || x.steps.length - y.steps.length);
  const primary = ranked.find((s) => s.anchorsKnown) ?? null;
  const isSevenEight = pairKey(a, b) === '7_8';
  return {
    primary,
    others: ranked.filter((s) => s !== primary),
    fallbackToDrawing: primary === null,
    mnemonic: isSevenEight && opts.understood ? '5, 6, 7, 8 → 56 = 7 × 8' : null,
  };
}
