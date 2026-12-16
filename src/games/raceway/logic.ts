import { config } from '../../domain/config';
import type { Rng } from '../../domain/rng';

/**
 * מרוץ הניאון (סעיף 9.2.1) – סימולציה טהורה, בלי ציור.
 * שורת שערים אחת בכל פעם: 3 שערים זה לצד זה (נתיבים -1, 0, 1) עם התשובה הנכונה ושני מסיחים.
 * z הוא המרחק של שורת השערים מהמכונית: 1 – באופק, 0 – המכונית עוברת בשער.
 * כל צבעי השערים זהים, והנתיב של התשובה הנכונה מוגרל – אין רמז מהצבע או מהסדר.
 */
export type Lane = -1 | 0 | 1;
export const LANES: readonly Lane[] = [-1, 0, 1];
export type RaceMode = 'calm' | 'challenge';

export interface GateRow {
  id: number;
  a: number;
  b: number;
  answer: number;
  /** הערכים לפי סדר הנתיבים -1, 0, 1 */
  options: [number, number, number];
  z: number;
  /** הנתיב שהילד בחר במפורש (null – עוד לא בחר) */
  chosen: Lane | null;
  /** במצב רגוע: כבר הייתה טעות בשורה הזאת (תיקון) */
  hadError: boolean;
}

export interface RaceLogEntry {
  a: number;
  b: number;
  answer: number;
  chosen: number | null;
  /** first – נכון בניסיון הראשון; corrected – נכון אחרי תיקון; wrong – שגוי; missed – לא נבחר */
  outcome: 'first' | 'corrected' | 'wrong' | 'missed';
}

export interface RaceState {
  mode: RaceMode;
  multipliers: number[];
  /** זמן שחלף בשניות (בזמן משחק, בלי השהיות) */
  t: number;
  lane: Lane;
  row: GateRow | null;
  /** במצב רגוע: השורה עצרה וממתינה לבחירה, או ממתינה לתיקון אחרי טעות */
  waiting: 'none' | 'choice' | 'correction';
  streak: number;
  bestStreak: number;
  correct: number;
  wrong: number;
  missed: number;
  score: number;
  /** הצלחות באתגר (לתאוצה) */
  successes: number;
  lastErrorT: number | null;
  resolvedRows: number;
  finished: boolean;
  log: RaceLogEntry[];
  /** מרחק כולל שנסע (לגלילת הנוף) */
  distance: number;
  nextId: number;
  /** אירוע אחרון לתצוגה (בוסט, טעות) – מתאפס בצריכה */
  event: { kind: 'correct' | 'wrong' | 'missed' | 'boost'; at: number; row: GateRow } | null;
}

const R = config.raceway;
const D = config.racewayDifficulty;

export function difficultyTier(streak: number): 0 | 1 | 2 {
  return streak >= D.highStreak ? 2 : streak >= D.midStreak ? 1 : 0;
}

/**
 * מסיחים לפי הרצף: ±10 בהתחלה, ±2/±5 באמצע, ans ± a או ans ± b ברצף גבוה.
 * תמיד שני ערכים חיוביים, שונים זה מזה ומהתשובה.
 */
export function gateDistractors(a: number, b: number, streak: number, rng: Rng): [number, number] {
  const ans = a * b;
  const tier = difficultyTier(streak);
  const cand: number[][] =
    tier === 0
      ? // ±10 ו־±20 בכיוון אקראי: התשובה הנכונה יכולה להיות הקטנה, האמצעית או הגדולה
        [rng.shuffle([ans + 10, ans - 10]), [...rng.shuffle([ans + 20, ans - 20]), ans + 10, ans - 10]]
      : tier === 1
        ? [rng.shuffle([ans + 2, ans - 2]), rng.shuffle([ans + 5, ans - 5])]
        : [rng.shuffle([ans + a, ans - a]), rng.shuffle([ans + b, ans - b])];
  const out: number[] = [];
  const ok = (v: number) => v > 0 && v !== ans && !out.includes(v);
  for (const group of cand) {
    const v = group.find(ok);
    if (v !== undefined) out.push(v);
  }
  // השלמה: ±1, ±2, ... (קורה רק כשהתשובה קטנה מאוד או a = b)
  for (let d = 1; out.length < 2; d++) {
    if (ok(ans + d)) out.push(ans + d);
    else if (out.length < 2 && ok(ans - d)) out.push(ans - d);
  }
  return [out[0]!, out[1]!];
}

/** תרגיל מתוך הכפולות שנבחרו (a מהכפולה, b בין 1 ל־10, בסדר אקראי), לא זהה לקודם */
export function pickExercise(rng: Rng, multipliers: readonly number[], prev?: { a: number; b: number }): { a: number; b: number } {
  for (let i = 0; i < 20; i++) {
    const m = rng.pick(multipliers);
    const k = rng.int(1, 10);
    const [a, b] = rng.next() < 0.5 ? [m, k] : [k, m];
    if (!prev || prev.a !== a || prev.b !== b) return { a, b };
  }
  const m = multipliers[0]!;
  return { a: m, b: prev && prev.b < 10 ? prev.b + 1 : 1 };
}

export function makeRow(id: number, a: number, b: number, streak: number, rng: Rng): GateRow {
  const answer = a * b;
  const [d1, d2] = gateDistractors(a, b, streak, rng);
  const options = rng.shuffle([answer, d1, d2]) as [number, number, number];
  return { id, a, b, answer, options, z: 1, chosen: null, hadError: false };
}

export function createRace(mode: RaceMode, multipliers: readonly number[], rng: Rng): RaceState {
  if (!multipliers.length) throw new Error('no multipliers');
  const ex = pickExercise(rng, multipliers);
  return {
    mode,
    multipliers: [...multipliers],
    t: 0,
    lane: 0,
    row: makeRow(1, ex.a, ex.b, 0, rng),
    waiting: 'none',
    streak: 0,
    bestStreak: 0,
    correct: 0,
    wrong: 0,
    missed: 0,
    score: 0,
    successes: 0,
    lastErrorT: null,
    resolvedRows: 0,
    finished: false,
    log: [],
    distance: 0,
    nextId: 2,
    event: null,
  };
}

/** נקודות לשער נכון באתגר: 10 + 5 × אורך הרצף הקודם */
export const challengeGatePoints = (prevStreak: number) => 10 + 5 * prevStreak;

/** תאוצה: כל 5 הצלחות +5%, עד פי 1.5 */
export const speedFactor = (successes: number) => Math.min(R.maxSpeedFactor, 1 + R.accelStep * Math.floor(successes / R.accelEvery));

/** האטה אחרי טעות: 40% למשך שנייה, ואז התאוששות הדרגתית (ליניארית) במשך שנייה נוספת */
export function slowFactor(sinceErrorSec: number | null): number {
  if (sinceErrorSec === null) return 1;
  if (sinceErrorSec < R.errorSlowSec) return R.errorSlowFactor;
  const k = Math.min(1, (sinceErrorSec - R.errorSlowSec) / R.errorSlowSec);
  return R.errorSlowFactor + (1 - R.errorSlowFactor) * k;
}

/** איפה שורת השערים עוצרת במצב רגוע (לפני השער) */
export const CALM_STOP_Z = D.calmStopZ;

export function currentSpeed(s: RaceState): number {
  if (s.mode === 'calm') return D.baseGatesPerSec;
  return D.baseGatesPerSec * speedFactor(s.successes) * slowFactor(s.lastErrorT === null ? null : s.t - s.lastErrorT);
}

/** הזזת המכונית בחצים. באתגר – זו בחירה; במצב רגוע רק הזזה, והאישור ב־Enter */
export function moveCar(s: RaceState, dir: -1 | 1): void {
  if (s.finished) return;
  const next = Math.max(-1, Math.min(1, s.lane + dir)) as Lane;
  s.lane = next;
  if (s.mode === 'challenge' && s.row) s.row.chosen = next;
}

/** בחירה מפורשת של נתיב (מקשים 1–3, הקשה, כפתור תשובה, או Enter על הנתיב הנוכחי) */
export function chooseLane(s: RaceState, lane: Lane): void {
  if (s.finished || !s.row) return;
  s.lane = lane;
  const row = s.row;
  if (s.mode === 'challenge') {
    row.chosen = lane;
    return;
  }
  // מצב רגוע: בחירה נבדקת מיד כשהמכונית עומדת לפני השער
  if (s.waiting === 'none' && row.z > CALM_STOP_Z) {
    row.chosen = lane;
    return;
  }
  judgeCalm(s, lane);
}

function judgeCalm(s: RaceState, lane: Lane) {
  const row = s.row!;
  const v = row.options[lane + 1]!;
  if (v === row.answer) {
    row.chosen = lane;
    s.waiting = 'none';
    return;
  }
  // טעות: נשארים לפני השער, ציור עזרה ואפשרות תיקון
  if (!row.hadError) {
    s.wrong++;
    s.log.push({ a: row.a, b: row.b, answer: row.answer, chosen: v, outcome: 'wrong' });
  }
  row.hadError = true;
  row.chosen = null;
  s.streak = 0;
  s.waiting = 'correction';
  s.event = { kind: 'wrong', at: s.t, row };
}

/** צעד סימולציה. dt בשניות (כבר מוגבל בלולאה) */
export function stepRace(s: RaceState, dtIn: number, rng: Rng): void {
  if (s.finished) return;
  const dt = Math.max(0, dtIn);
  const limit = R.challengeSec;
  if (s.mode === 'challenge') {
    s.t = Math.min(limit, s.t + dt);
    if (s.t >= limit) {
      s.finished = true;
      return;
    }
  } else s.t += dt;
  const row = s.row;
  if (!row) return;
  if (s.mode === 'calm' && s.waiting !== 'none') return; // המכונית עומדת
  const v = currentSpeed(s);
  let nz = row.z - v * dt;
  if (s.mode === 'calm' && row.chosen === null && nz <= CALM_STOP_Z) {
    nz = CALM_STOP_Z;
    s.waiting = 'choice';
  } else if (s.mode === 'calm' && row.chosen !== null && row.z > CALM_STOP_Z && nz <= CALM_STOP_Z && row.options[row.chosen + 1] !== row.answer) {
    // בחירה מוקדמת שגויה: עוצרים לפני השער ובודקים
    nz = CALM_STOP_Z;
    s.row!.z = nz;
    judgeCalm(s, row.chosen);
    return;
  }
  s.distance += (row.z - nz) * 10;
  row.z = nz;
  if (row.z <= 0) resolveRow(s, rng);
}

function resolveRow(s: RaceState, rng: Rng) {
  const row = s.row!;
  s.resolvedRows++;
  if (s.mode === 'calm') {
    const ok = row.chosen !== null && row.options[row.chosen + 1] === row.answer;
    if (ok && !row.hadError) {
      s.correct++;
      s.score += config.thinkingGames.independent;
      s.streak++;
      s.log.push({ a: row.a, b: row.b, answer: row.answer, chosen: row.answer, outcome: 'first' });
    } else if (ok) {
      s.score += config.thinkingGames.afterHint;
      s.log.push({ a: row.a, b: row.b, answer: row.answer, chosen: row.answer, outcome: 'corrected' });
    }
    s.bestStreak = Math.max(s.bestStreak, s.streak);
    s.event = { kind: 'correct', at: s.t, row };
    if (s.resolvedRows >= R.calmGates) {
      s.finished = true;
      s.row = null;
      return;
    }
  } else {
    if (row.chosen === null) {
      // החמצה: לא זוקפים לשחקן תשובה שלא בחר, ולא מסיקים מכך שגיאה מתמטית
      s.missed++;
      s.log.push({ a: row.a, b: row.b, answer: row.answer, chosen: null, outcome: 'missed' });
      s.event = { kind: 'missed', at: s.t, row };
    } else {
      const v = row.options[row.chosen + 1]!;
      if (v === row.answer) {
        s.score += challengeGatePoints(s.streak);
        s.streak++;
        s.correct++;
        s.successes++;
        s.bestStreak = Math.max(s.bestStreak, s.streak);
        s.log.push({ a: row.a, b: row.b, answer: row.answer, chosen: v, outcome: 'first' });
        s.event = { kind: s.successes % R.accelEvery === 0 && speedFactor(s.successes) > speedFactor(s.successes - 1) ? 'boost' : 'correct', at: s.t, row };
      } else {
        s.streak = 0;
        s.wrong++;
        s.lastErrorT = s.t;
        s.log.push({ a: row.a, b: row.b, answer: row.answer, chosen: v, outcome: 'wrong' });
        s.event = { kind: 'wrong', at: s.t, row };
      }
    }
  }
  const ex = pickExercise(rng, s.multipliers, row);
  s.row = makeRow(s.nextId++, ex.a, ex.b, s.streak, rng);
  s.waiting = 'none';
}

/** משימות מתמטיות בסבב (לכלל 8.1): שערים שנענו בפועל, בלי החמצות */
export const raceMathTasks = (s: RaceState) => s.log.filter((l) => l.outcome !== 'missed').length;

/** ניקוד מרבי במצב רגוע */
export const calmMaxScore = () => R.calmGates * config.thinkingGames.independent;

/** תרגילים לתרגול: מה שנענה בטעות (בלי החמצות), בלי כפילויות */
export function practiceList(s: RaceState): Array<{ a: number; b: number; answer: number }> {
  const seen = new Set<string>();
  const out: Array<{ a: number; b: number; answer: number }> = [];
  for (const l of s.log) {
    if (l.outcome !== 'wrong') continue;
    const k = `${l.a}x${l.b}`;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push({ a: l.a, b: l.b, answer: l.answer });
  }
  return out;
}

/** נכונות באחוזים מתוך השערים שנענו (החמצות נספרות בנפרד) */
export function accuracy(s: RaceState): number {
  const answered = s.correct + s.wrong;
  return answered === 0 ? 0 : Math.round((100 * s.correct) / answered);
}
