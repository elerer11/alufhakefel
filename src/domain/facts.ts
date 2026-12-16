import { config } from './config';
import type { PairKey, Tier } from './types';

export interface Fact {
  key: PairKey;
  a: number; // a ≤ b
  b: number;
  product: number;
  tier: Tier;
}

export function pairKey(x: number, y: number): PairKey {
  const a = Math.min(x, y);
  const b = Math.max(x, y);
  return `${a}_${b}`;
}

export function parsePairKey(key: PairKey): [number, number] {
  const [a, b] = key.split('_').map(Number);
  return [a ?? 0, b ?? 0];
}

/** רמה לפי התנאי הראשון שמתקיים (סעיף 5.1). */
export function tierOf(x: number, y: number): Tier {
  const has = (...v: number[]) => v.includes(x) || v.includes(y);
  if (has(1, 10)) return 1;
  if (has(2, 5)) return 2;
  if (has(3, 4)) return 3;
  return 4;
}

function buildCatalog(): Fact[] {
  const out: Fact[] = [];
  for (let a = config.factorMin; a <= config.factorMax; a++) {
    for (let b = a; b <= config.factorMax; b++) {
      out.push({ key: pairKey(a, b), a, b, product: a * b, tier: tierOf(a, b) });
    }
  }
  return out;
}

export const FACTS: readonly Fact[] = Object.freeze(buildCatalog());
export const FACT_BY_KEY: ReadonlyMap<PairKey, Fact> = new Map(FACTS.map((f) => [f.key, f]));

export function getFact(key: PairKey): Fact {
  const f = FACT_BY_KEY.get(key);
  if (!f) throw new Error(`unknown pair ${key}`);
  return f;
}

export function isPairKey(v: unknown): v is PairKey {
  return typeof v === 'string' && FACT_BY_KEY.has(v as PairKey);
}

/** כל 100 הסדרים (a×b ו־b×a נפרדים). */
export function allOrderedFacts(): Array<{ a: number; b: number; key: PairKey }> {
  const out: Array<{ a: number; b: number; key: PairKey }> = [];
  for (let a = config.factorMin; a <= config.factorMax; a++) for (let b = config.factorMin; b <= config.factorMax; b++) out.push({ a, b, key: pairKey(a, b) });
  return out;
}

export interface FamilyMember {
  kind: 'multiply' | 'divide';
  x: number;
  y: number;
  result: number;
  text: string; // ביטוי LTR, למשל "6 × 4 = 24"
}

/** משפחת עובדות: a×b, b×a, p÷a, p÷b. כשהגורמים שווים – שניים בלבד (7 × 7 = 49, 49 ÷ 7 = 7). אין חילוק באפס. */
export function getFactFamily(key: PairKey): FamilyMember[] {
  const { a, b, product: p } = getFact(key);
  const members: FamilyMember[] = [{ kind: 'multiply', x: a, y: b, result: p, text: `${a} × ${b} = ${p}` }];
  if (a !== b) members.push({ kind: 'multiply', x: b, y: a, result: p, text: `${b} × ${a} = ${p}` });
  if (a !== 0) members.push({ kind: 'divide', x: p, y: a, result: b, text: `${p} ÷ ${a} = ${b}` });
  if (a !== b && b !== 0) members.push({ kind: 'divide', x: p, y: b, result: a, text: `${p} ÷ ${b} = ${a}` });
  return members;
}

export function factsWithMultiplier(m: number): Fact[] {
  return FACTS.filter((f) => f.a === m || f.b === m);
}

/** המכפלות השונות שמופיעות בלוח 1..10 */
export const TABLE_PRODUCTS: readonly number[] = Object.freeze([...new Set(FACTS.map((f) => f.product))].sort((x, y) => x - y));
