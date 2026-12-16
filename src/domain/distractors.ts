import { TABLE_PRODUCTS } from './facts';
import type { Rng } from './rng';

/**
 * מסיחים מהקשר מתמטי (סעיף 5.2): product ± a, product ± b, a + b, a×(b±1), (a±1)×b,
 * היפוך ספרות בדו־ספרתי, מכפלה קרובה מהלוח, ±2, ±10.
 * סינון: התשובה הנכונה, כפילויות, ערכים לא סבירים, ורק שלמים חיוביים.
 * השלמה דטרמיניסטית ממאגר סופי. המיקום מעורבב (המחולל האקראי מוזרק).
 */
export interface DistractorInput {
  a: number;
  b: number;
  /** התשובה הנכונה (מכפלה, מנה או גורם חסר) */
  answer: number;
  count?: number;
}

export function reverseDigits(n: number): number | null {
  if (n < 10 || n > 99) return null;
  const tens = Math.floor(n / 10);
  const ones = n % 10;
  if (ones === 0) return null; // 40 → 04 אינו היפוך ודאי
  const r = ones * 10 + tens;
  return r === n ? null : r;
}

export function distractorCandidates(a: number, b: number, answer: number): number[] {
  const p = a * b;
  const isProduct = answer === p;
  const raw: number[] = isProduct
    ? [p - a, p + a, p - b, p + b, a + b, a * (b - 1), a * (b + 1), (a - 1) * b, (a + 1) * b, reverseDigits(p) ?? -1, ...nearestTableProducts(p, 2), p - 2, p + 2, p - 10, p + 10]
    : // מנה או גורם חסר: מסיחים סביב התשובה, והמכפלה/המחלק עצמם (טעות נפוצה)
      [answer - 1, answer + 1, answer - 2, answer + 2, reverseDigits(answer) ?? -1, a === answer ? b : a, answer + 10, answer * 2];
  return raw;
}

function nearestTableProducts(p: number, n: number): number[] {
  return [...TABLE_PRODUCTS]
    .filter((x) => x !== p)
    .sort((x, y) => Math.abs(x - p) - Math.abs(y - p) || x - y)
    .slice(0, n);
}

/** ערך סביר: שלם חיובי, לא רחוק מדי מהתשובה */
function plausible(v: number, answer: number): boolean {
  const maxV = Math.max(answer * 2 + 10, 20);
  return Number.isInteger(v) && v > 0 && v <= Math.min(maxV, 999);
}

export function generateMathDistractors(input: DistractorInput, rng?: Rng): { options: number[]; distractors: number[]; correct: number } {
  const { a, b, answer } = input;
  const count = input.count ?? 3;
  const out: number[] = [];
  const push = (v: number) => {
    if (v !== answer && plausible(v, answer) && !out.includes(v) && out.length < count) out.push(v);
  };
  for (const v of distractorCandidates(a, b, answer)) push(v);
  // השלמה דטרמיניסטית: answer+1, answer−1, answer+3, answer−3, ...
  for (let d = 1; out.length < count && d < 200; d++) {
    push(answer + d);
    push(answer - d);
  }
  const options = rng ? rng.shuffle([answer, ...out]) : [answer, ...out];
  return { options, distractors: out, correct: answer };
}
