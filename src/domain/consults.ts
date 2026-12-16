import { config } from './config';
import type { Rng } from './rng';
import type { PairKey, PairRecord } from './types';

/**
 * ״קיפלי מתייעץ״ (סעיף 6.3): קיפלי מציע תשובה – לפעמים נכונה ולפעמים שגויה.
 * הילד מחליט אם ההצעה מתאימה, בודק בציור (שתי קבוצות זו לצד זו מול a קבוצות של b),
 * ורק אחרי הבדיקה בוחר נימוק אחד מתוך שלושה.
 */
export type ClaimKind = 'correct' | 'addition' | 'missing_group' | 'extra_group';
export type ReasonId = 'groups_match' | 'added_instead' | 'one_group_short' | 'one_group_extra';

export interface ConsultTask {
  a: number;
  b: number;
  /** תבנית הסיפור (שקיות, צלחות, קופסאות) */
  scene: 0 | 1 | 2;
  kind: ClaimKind;
  claim: number;
  fits: boolean;
  /** שלושה נימוקים לבחירה, אחד נכון */
  reasons: ReasonId[];
  correctReason: ReasonId;
}

const REASON_OF: Record<ClaimKind, ReasonId> = {
  correct: 'groups_match',
  addition: 'added_instead',
  missing_group: 'one_group_short',
  extra_group: 'one_group_extra',
};

export function claimValue(kind: ClaimKind, a: number, b: number): number {
  switch (kind) {
    case 'correct':
      return a * b;
    case 'addition':
      return a + b;
    case 'missing_group':
      return (a - 1) * b;
    case 'extra_group':
      return (a + 1) * b;
  }
}

/** טענה שגויה חייבת להיות שונה מהמכפלה (למשל 2 + 2 = 2 × 2 – אז זו לא טענה שגויה) */
export function claimIsDistinct(kind: ClaimKind, a: number, b: number): boolean {
  return kind === 'correct' || claimValue(kind, a, b) !== a * b;
}

/** זוגות מהאימון כשמתאים: קודם זוגות בלמידה, אחרת זוגות בטווח 2–9 */
function pickPairs(rng: Rng, pairs: Record<PairKey, PairRecord> | null, n: number): Array<[number, number]> {
  const learning = pairs ? Object.values(pairs).filter((r) => (r.masteryState === 'learning' || r.masteryState === 'independent') && r.a >= 2 && r.b >= 3) : [];
  const out: Array<[number, number]> = [];
  for (const r of rng.shuffle(learning)) {
    if (out.length >= n) break;
    out.push(rng.next() < 0.5 ? [r.a, r.b] : [r.b, r.a]);
  }
  while (out.length < n) {
    const a = rng.int(3, 9);
    const b = rng.int(3, 9);
    if (!out.some(([x, y]) => x === a && y === b)) out.push([a, b]);
  }
  return out;
}

/** סבב של שלוש משימות: לפחות טענה נכונה אחת ולפחות טענה שגויה אחת */
export function consultRound(rng: Rng, pairs: Record<PairKey, PairRecord> | null): ConsultTask[] {
  const n = config.consults.tasks;
  const wrongKinds = rng.shuffle<ClaimKind>(['addition', 'missing_group', 'extra_group']);
  const kinds = rng.shuffle<ClaimKind>(['correct', wrongKinds[0]!, rng.next() < 0.5 ? 'correct' : wrongKinds[1]!]).slice(0, n);
  const ps = pickPairs(rng, pairs, n);
  return kinds.map((kind, i) => {
    const [a0, b] = ps[i]!;
    let a = kind === 'extra_group' && a0 >= config.factorMax ? config.factorMax - 1 : a0;
    if (!claimIsDistinct(kind, a, b)) a += 1;
    const correctReason = REASON_OF[kind];
    const others = rng.shuffle((Object.values(REASON_OF) as ReasonId[]).filter((r) => r !== correctReason)).slice(0, 2);
    return { a, b, scene: rng.int(0, 2) as 0 | 1 | 2, kind, claim: claimValue(kind, a, b), fits: kind === 'correct', reasons: rng.shuffle([correctReason, ...others]), correctReason };
  });
}
