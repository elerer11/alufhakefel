import type { Rng } from '../../domain/rng';

/** מסיבת בלונים (סעיף 9.2.2) – לוגיקה טהורה. */
export interface Balloon {
  id: string;
  value: number;
  isTarget: boolean;
  /** מיקום יחסי 0..1 – בלי חפיפה */
  x: number;
}

export interface CalmScreen {
  /** בבסיס 1: ״מצאו את 1 × k״ (יעד יחיד). אחרת: ״סמנו את כל הכפולות של base״ */
  task: { kind: 'find_product'; k: number } | { kind: 'all_multiples'; base: number };
  balloons: Balloon[];
}

export const isMultiple = (v: number, base: number) => v > 0 && v % base === 0;

/** רשימה סופית מראש: כפולות בטווח 1..10×base, ומסיחים שאינם מתחלקים בלי שארית */
export function calmScreen(base: number, rng: Rng, screenIndex: number): CalmScreen {
  const count = rng.int(4, 6);
  if (base === 1) {
    // כל מספר הוא כפולה של 1 – עוברים במפורש למשימה ״מצאו את התוצאה של 1 × k״
    const k = rng.int(1, 10);
    const others = rng.shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].filter((x) => x !== k)).slice(0, count - 1);
    const values = rng.shuffle([k, ...others]);
    return { task: { kind: 'find_product', k }, balloons: place(values.map((v) => ({ value: v, isTarget: v === k })), screenIndex) };
  }
  const multiples = Array.from({ length: 10 }, (_, i) => (i + 1) * base);
  const nTargets = rng.int(1, Math.max(1, count - 2));
  const targets = rng.shuffle(multiples).slice(0, nTargets);
  const pool: number[] = [];
  for (let v = 1; v <= 10 * base; v++) if (!isMultiple(v, base)) pool.push(v);
  const others = rng.shuffle(pool).slice(0, count - targets.length);
  const values = rng.shuffle([...targets, ...others]);
  return { task: { kind: 'all_multiples', base }, balloons: place(values.map((v) => ({ value: v, isTarget: isMultiple(v, base) })), screenIndex) };
}

function place(items: Array<{ value: number; isTarget: boolean }>, screen: number): Balloon[] {
  const slot = 1 / items.length;
  return items.map((it, i) => ({ id: `s${screen}_b${i}`, ...it, x: slot * i + slot / 2 }));
}

/** בדיקת סט במצב רגוע: מה נשכח ומה נבחר בטעות */
export function checkSelection(screen: CalmScreen, selected: string[]): { complete: boolean; missed: Balloon[]; wrong: Balloon[] } {
  const sel = new Set(selected);
  const missed = screen.balloons.filter((b) => b.isTarget && !sel.has(b.id));
  const wrong = screen.balloons.filter((b) => !b.isTarget && sel.has(b.id));
  return { complete: missed.length === 0 && wrong.length === 0, missed, wrong };
}

export interface CalmGame {
  base: number;
  screens: number;
  index: number;
  score: number;
  finished: boolean;
}

export function calmGameAdvance(g: CalmGame, firstTryComplete: boolean, points = 10): CalmGame {
  const index = g.index + 1;
  return { ...g, index, score: g.score + (firstTryComplete ? points : 0), finished: index >= g.screens };
}

/** אתגר: מהירות וקצב הופעה עולים כל 50 נקודות, עד מינימום */
export function challengeSpawnMs(score: number, startMs: number, stepMs: number, everyPoints: number, minMs: number): number {
  return Math.max(minMs, startMs - Math.floor(score / everyPoints) * stepMs);
}

/** אתגר בבסיס 1: אחרי מציאת היעד נוצר גל חדש עם יעד חדש */
export function nextBase1Target(rng: Rng, previous: number): number {
  let k = rng.int(1, 10);
  if (k === previous) k = (k % 10) + 1;
  return k;
}

/* ---------- שלב 6: אתגר 30 שניות ---------- */

/** למה מספר לא מתאים: שתי הכפולות שהוא נמצא ביניהן (lower = 0 כשהוא קטן מהבסיס) */
export function whyNotMultiple(v: number, base: number): { lower: number; upper: number; q: number } {
  const q = Math.floor(v / base);
  return { lower: q * base, upper: (q + 1) * base, q };
}

export interface FlyingBalloon {
  id: number;
  value: number;
  isTarget: boolean;
  /** עמודה 0..COLUMNS-1 – בלון חדש לא נולד בעמודה שיש בה בלון נמוך, ולכן אין חפיפה */
  col: number;
  /** גובה: 0 – תחתית המסך, 1 – ראש המסך */
  y: number;
  color: number;
  /** זיגזג מתון: שלב התנודה */
  phase: number;
}

export const BALLOON_COLUMNS = 6;
export const BALLOON_COLORS = 8;
/** בלון חדש לא ייווצר בעמודה שיש בה בלון מתחת לגובה הזה */
const COLUMN_CLEAR_Y = 0.3;

export interface ChallengeState {
  base: number;
  /** בבסיס 1: היעד הנוכחי (1 × k) */
  target: number | null;
  t: number;
  score: number;
  correct: number;
  wrong: number;
  /** ערכים שנבחרו בטעות – לסיכום */
  wrongValues: number[];
  balloons: FlyingBalloon[];
  spawnIn: number;
  nextId: number;
  finished: boolean;
  /** בחירה אחרונה לתצוגה */
  last: { kind: 'ok' | 'wrong'; value: number; at: number; col: number; y: number } | null;
}

export interface ChallengeCfg {
  challengeSec: number;
  minSpawnMs: number;
  spawnStartMs: number;
  spawnStepMs: number;
  stepEveryPoints: number;
  riseStart: number;
  riseStep: number;
  riseMax: number;
  targetShare: number;
}

export function createChallenge(base: number, rng: Rng): ChallengeState {
  return { base, target: base === 1 ? rng.int(1, 10) : null, t: 0, score: 0, correct: 0, wrong: 0, wrongValues: [], balloons: [], spawnIn: 0, nextId: 1, finished: false, last: null };
}

/** מהירות עלייה (גובה מסך לשנייה): עולה כל 50 נקודות, עד תקרה */
export const riseSpeed = (score: number, c: ChallengeCfg) => Math.min(c.riseMax, c.riseStart + c.riseStep * Math.floor(score / c.stepEveryPoints));

function freeColumns(s: ChallengeState): number[] {
  const busy = new Set(s.balloons.filter((b) => b.y < COLUMN_CLEAR_Y).map((b) => b.col));
  return Array.from({ length: BALLOON_COLUMNS }, (_, i) => i).filter((c) => !busy.has(c));
}

/** ערך לבלון: מטרה – כפולה בטווח 1..10×base; אחרת – מספר שאינו מתחלק בבסיס. בבסיס 1 – היעד או מספר אחר */
export function balloonValue(rng: Rng, base: number, isTarget: boolean, target: number | null): number {
  if (base === 1) {
    const k = target ?? 1;
    if (isTarget) return k;
    let v = rng.int(1, 9);
    if (v >= k) v++;
    return v;
  }
  if (isTarget) return base * rng.int(1, 10);
  for (;;) {
    const v = rng.int(1, 10 * base);
    if (!isMultiple(v, base)) return v;
  }
}

export function spawnBalloon(s: ChallengeState, rng: Rng, c: ChallengeCfg): FlyingBalloon | null {
  const cols = freeColumns(s);
  if (!cols.length) return null;
  const isTarget = rng.next() < c.targetShare;
  // אותו מספר לא מופיע פעמיים על המסך בבת אחת (אחרת ״להקליד מספר״ דו־משמעי)
  const onScreen = new Set(s.balloons.map((x) => x.value));
  let value = balloonValue(rng, s.base, isTarget, s.target);
  for (let i = 0; i < 12 && onScreen.has(value); i++) value = balloonValue(rng, s.base, isTarget, s.target);
  if (onScreen.has(value)) return null;
  const b: FlyingBalloon = { id: s.nextId++, value, isTarget, col: rng.pick(cols), y: -0.12, color: rng.int(0, BALLOON_COLORS - 1), phase: rng.next() * Math.PI * 2 };
  s.balloons.push(b);
  return b;
}

/** צעד: זמן, עלייה, הסרת בלונים שיצאו למעלה, הופעת בלונים. 30 שניות בדיוק – בלי תוספות זמן */
export function stepChallenge(s: ChallengeState, dt: number, rng: Rng, c: ChallengeCfg): void {
  if (s.finished) return;
  s.t = Math.min(c.challengeSec, s.t + Math.max(0, dt));
  if (s.t >= c.challengeSec) {
    s.finished = true;
    s.balloons = [];
    return;
  }
  const rise = riseSpeed(s.score, c);
  for (const b of s.balloons) b.y += rise * dt;
  s.balloons = s.balloons.filter((b) => b.y < 1.15);
  s.spawnIn -= dt * 1000;
  if (s.spawnIn <= 0) {
    spawnBalloon(s, rng, c);
    s.spawnIn = challengeSpawnMs(s.score, c.spawnStartMs, c.spawnStepMs, c.stepEveryPoints, c.minSpawnMs);
  }
  // מטרה נגישה תמיד: אם אין על המסך אף מטרה, הבלון הבא יהיה מטרה
  if (!s.balloons.some((b) => b.isTarget) && s.balloons.length >= 2) {
    const cols = freeColumns(s);
    const value = balloonValue(rng, s.base, true, s.target);
    if (cols.length && !s.balloons.some((b) => b.value === value)) s.balloons.push({ id: s.nextId++, value, isTarget: true, col: rng.pick(cols), y: -0.12, color: rng.int(0, BALLOON_COLORS - 1), phase: rng.next() * Math.PI * 2 });
  }
}

/** בחירת בלון באתגר. בבסיס 1: אחרי מציאת היעד נוצר גל חדש עם יעד חדש */
export function tapBalloon(s: ChallengeState, id: number, rng: Rng): 'ok' | 'wrong' | null {
  if (s.finished) return null;
  const b = s.balloons.find((x) => x.id === id);
  if (!b) return null;
  s.balloons = s.balloons.filter((x) => x.id !== id);
  if (b.isTarget) {
    s.score += 10;
    s.correct++;
    s.last = { kind: 'ok', value: b.value, at: s.t, col: b.col, y: b.y };
    if (s.base === 1) {
      s.target = nextBase1Target(rng, s.target ?? 1);
      s.balloons = [];
      s.spawnIn = 0;
    }
    return 'ok';
  }
  s.wrong++;
  if (!s.wrongValues.includes(b.value)) s.wrongValues.push(b.value);
  s.last = { kind: 'wrong', value: b.value, at: s.t, col: b.col, y: b.y };
  return 'wrong';
}
