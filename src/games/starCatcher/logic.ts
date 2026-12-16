import { config } from '../../domain/config';
import type { Rng } from '../../domain/rng';

/**
 * אוספים כוכבים (סעיף 9.5.9) – לוגיקה טהורה.
 * כוכב = +10, ענן = −10 עד מינימום 0, פריט שחמק לא מוריד נקודות. לכל פריט מזהה, והוא מוסר אחרי בחירה אחת.
 * שלושה טורים: מקשים 1–3 תופסים את הפריט הקרוב ביותר לתחתית בטור.
 */
export type ItemKind = 'star' | 'cloud';

export interface FallingItem {
  id: number;
  kind: ItemKind;
  col: number;
  /** 0 – ראש המסך, 1 – התחתית; פריט שעבר את 1 חמק */
  y: number;
}

export interface StarState {
  mode: 'challenge' | 'calm';
  t: number;
  items: FallingItem[];
  nextId: number;
  spawnIn: number;
  score: number;
  streak: number;
  bestStreak: number;
  stars: number;
  clouds: number;
  missed: number;
  finished: boolean;
  last: { kind: 'star' | 'cloud'; at: number; col: number; y: number } | null;
}

const P = config.starCatcherPhysics;
const C = config.starCatcher;

export function createStarRound(): StarState {
  return { mode: 'challenge', t: 0, items: [], nextId: 1, spawnIn: 0, score: 0, streak: 0, bestStreak: 0, stars: 0, clouds: 0, missed: 0, finished: false, last: null };
}

/** מדרגת קושי: כל 50 נקודות */
export const starLevel = (score: number) => Math.floor(score / C.stepEveryPoints);

/** מרווח ההופעה: 600ms, קצר ב־50ms בכל מדרגה, עד 200ms */
export function spawnIntervalMs(score: number): number {
  return Math.max(C.spawnMinMs, C.spawnStartMs - C.spawnStepMs * starLevel(score));
}

/** מהירות הנפילה עולה עם המדרגה עד תקרה */
export function fallSpeed(score: number): number {
  return Math.min(P.fallMax, P.fallStart + P.fallStep * starLevel(score));
}

/** טור פנוי: הפריט האחרון בו כבר ירד מספיק – כך אין חפיפות */
export function freeColumns(items: readonly FallingItem[]): number[] {
  const cols: number[] = [];
  for (let c = 0; c < P.columns; c++) if (!items.some((i) => i.col === c && i.y < P.columnGap)) cols.push(c);
  return cols;
}

/** צעד סימולציה של האתגר. dt בשניות. נגמר אחרי 30 שניות בדיוק */
export function stepStars(s: StarState, dtIn: number, rng: Rng): void {
  if (s.finished) return;
  const dt = Math.min(dtIn, C.challengeSec - s.t);
  s.t += dt;
  const v = fallSpeed(s.score);
  for (const i of s.items) i.y += v * dt;
  const before = s.items.length;
  s.items = s.items.filter((i) => i.y <= 1);
  s.missed += before - s.items.length;
  s.spawnIn -= dt * 1000;
  if (s.spawnIn <= 0) {
    const cols = freeColumns(s.items);
    if (cols.length) {
      // סיכוי שווה לשני הסוגים
      s.items.push({ id: s.nextId++, kind: rng.next() < 0.5 ? 'star' : 'cloud', col: rng.pick(cols), y: 0 });
      s.spawnIn = spawnIntervalMs(s.score);
    } else s.spawnIn = 0;
  }
  if (s.t >= C.challengeSec) {
    s.finished = true;
    s.items = [];
  }
}

/** בחירה בפריט: כוכב +10 ורצף, ענן −10 (לא מתחת ל־0) והרצף מתאפס. פריט נבחר פעם אחת בלבד */
export function catchItem(s: StarState, id: number): ItemKind | null {
  if (s.finished) return null;
  const item = s.items.find((i) => i.id === id);
  if (!item) return null;
  s.items = s.items.filter((i) => i.id !== id);
  applyCatch(s, item.kind);
  s.last = { kind: item.kind, at: s.t, col: item.col, y: item.y };
  return item.kind;
}

type Tally = Pick<StarState, 'score' | 'stars' | 'clouds' | 'streak' | 'bestStreak'>;

function applyCatch(s: Tally, kind: ItemKind) {
  if (kind === 'star') {
    s.score += P.starPoints;
    s.stars++;
    s.streak++;
    s.bestStreak = Math.max(s.bestStreak, s.streak);
  } else {
    s.score = Math.max(0, s.score - P.cloudPenalty);
    s.clouds++;
    s.streak = 0;
  }
}

/** הפריט הקרוב ביותר לתחתית בטור (הוא שמסומן ונתפס במקש) */
export function lowestInColumn(items: readonly FallingItem[], col: number): FallingItem | null {
  return items.filter((i) => i.col === col).sort((a, b) => b.y - a.y)[0] ?? null;
}

/* ---------------- מצב רגוע: 15 פריטים בזה אחר זה ---------------- */

export interface CalmStarState {
  items: ItemKind[];
  index: number;
  score: number;
  streak: number;
  bestStreak: number;
  stars: number;
  clouds: number;
  finished: boolean;
}

export function createCalmStars(rng: Rng, count = C.calmItems): CalmStarState {
  // לפחות כוכב אחד וענן אחד, בסדר אקראי
  const items: ItemKind[] = Array.from({ length: count }, () => (rng.next() < 0.5 ? 'star' : 'cloud'));
  if (!items.includes('star')) items[0] = 'star';
  if (!items.includes('cloud')) items[count - 1] = 'cloud';
  return { items, index: 0, score: 0, streak: 0, bestStreak: 0, stars: 0, clouds: 0, finished: false };
}

/** ״לאסוף״ או ״להעביר״. איסוף ענן מוריד 10; העברה לא משנה ניקוד */
export function calmChoose(s: CalmStarState, collect: boolean): ItemKind | null {
  if (s.finished) return null;
  const kind = s.items[s.index]!;
  if (collect) applyCatch(s, kind);
  s.index++;
  if (s.index >= s.items.length) s.finished = true;
  return kind;
}

export const calmMax = (s: CalmStarState) => s.items.filter((k) => k === 'star').length * P.starPoints;
