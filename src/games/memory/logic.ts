import type { Rng } from '../../domain/rng';

/**
 * זיכרון משפחות (סעיף 9.2.4): 3 סבבים מדורגים של 6 זוגות.
 * 1 – תרגיל ↔ תוצאה; 2 – מערך מצויר ↔ תרגיל; 3 – תרגיל כפל ↔ תרגיל חילוק מאותה משפחה.
 * בכל סבב המכפלות שונות זו מזו, כך שלכל קלף יש בן זוג יחיד ואין התאמה דו־משמעית.
 */
export type Face =
  | { kind: 'expr'; a: number; b: number }
  | { kind: 'num'; n: number }
  | { kind: 'array'; rows: number; cols: number }
  | { kind: 'div'; n: number; by: number };

export interface MemCard {
  id: string;
  pair: number;
  face: Face;
}

export type MemoryLevel = 1 | 2 | 3;

/** גורמים לסבב: מערכים קטנים (עד 6) כדי שיהיו קריאים בקלף */
function pickFacts(rng: Rng, count: number, min: number, max: number, preferred: readonly [number, number][]): [number, number][] {
  const out: [number, number][] = [];
  const products = new Set<number>();
  const keys = new Set<string>();
  const tryAdd = (a: number, b: number) => {
    if (a < min || b < min || a > max || b > max) return;
    const k = `${Math.min(a, b)}_${Math.max(a, b)}`;
    if (keys.has(k) || products.has(a * b) || out.length >= count) return;
    keys.add(k);
    products.add(a * b);
    out.push([a, b]);
  };
  for (const [a, b] of rng.shuffle(preferred)) tryAdd(a, b);
  for (let i = 0; out.length < count && i < 500; i++) tryAdd(rng.int(min, max), rng.int(min, max));
  return out;
}

export function memoryDeck(level: MemoryLevel, rng: Rng, pairs: number, preferred: readonly [number, number][] = []): MemCard[] {
  const facts = level === 2 ? pickFacts(rng, pairs, 2, 6, preferred) : pickFacts(rng, pairs, 2, 10, preferred);
  const cards: MemCard[] = [];
  facts.forEach(([a, b], i) => {
    const n = a * b;
    const [x, y]: [Face, Face] =
      level === 1 ? [{ kind: 'expr', a, b }, { kind: 'num', n }] : level === 2 ? [{ kind: 'array', rows: a, cols: b }, { kind: 'expr', a, b }] : [{ kind: 'expr', a, b }, { kind: 'div', n, by: a }];
    cards.push({ id: `c${i}a`, pair: i, face: x }, { id: `c${i}b`, pair: i, face: y });
  });
  return rng.shuffle(cards);
}

export const isMatch = (x: MemCard, y: MemCard) => x.id !== y.id && x.pair === y.pair;

/** הערך שהקלף מייצג (לנימוק כשאין התאמה): מכפלה, מספר, או מנה */
export function faceValue(f: Face): number {
  switch (f.kind) {
    case 'expr':
      return f.a * f.b;
    case 'num':
      return f.n;
    case 'array':
      return f.rows * f.cols;
    case 'div':
      return f.n / f.by;
  }
}

/** דיוק: כמה מהתורות הסתיימו בהתאמה (100 – בלי אף טעות) */
export const memoryAccuracy = (pairsFound: number, turns: number) => (turns === 0 ? 0 : Math.round((100 * pairsFound) / turns));

/** ניווט בחצים ברשת הקלפים. בכיוון ימין לשמאל: חץ ימינה – הקלף הקודם */
export function gridMove(index: number, key: string, count: number, cols: number, rtl = true): number {
  const row = Math.floor(index / cols);
  const col = index % cols;
  const rows = Math.ceil(count / cols);
  let r = row;
  let c = col;
  if (key === 'ArrowUp') r = Math.max(0, row - 1);
  else if (key === 'ArrowDown') r = Math.min(rows - 1, row + 1);
  else if (key === 'ArrowLeft') c = rtl ? col + 1 : col - 1;
  else if (key === 'ArrowRight') c = rtl ? col - 1 : col + 1;
  else if (key === 'Home') c = 0;
  else if (key === 'End') c = cols - 1;
  c = Math.max(0, Math.min(cols - 1, c));
  return Math.min(count - 1, r * cols + c);
}
