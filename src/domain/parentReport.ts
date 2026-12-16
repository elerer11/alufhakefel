import { addDays } from './clock';
import { config } from './config';
import { diagnoseAnswer, errorPatterns, type Diagnosis } from './diagnosis';
import { FACTS, factsWithMultiplier, getFactFamily, type FamilyMember } from './facts';
import { isDue, responseMedian, timeBucket } from './pedagogicalEngine';
import type { Rng } from './rng';
import { compareAssessments } from './sessionService';
import type { AssessmentRecord, DailyHistoryEntry, InputType, LocalDate, MasteryState, PairKey, PairObservation, PairRecord, ProfileEnvelope, SessionMode } from './types';

/**
 * נתונים לאזור ההורים (סעיף 4י). הכול מחושב מהנתונים שנשמרו בפועל – בלי השלמות ובלי אומדנים.
 * כשאין נתונים מחזירים null, כדי שהמסך יבדיל בין ״אין נתונים״ לבין 0.
 */

export interface Ratio {
  part: number;
  total: number;
}

export interface DayPoint {
  date: LocalDate;
  /** null – יום בלי פעילות (מוצג ״אין נתונים״, לא אפס) */
  entry: { questions: number; firstTryCorrect: number; stableCount: number } | null;
}

export type ActivityGroup = 'training' | 'focused' | 'intro' | 'assessment' | 'challenge';

export interface ErrorHypothesis {
  kind: string;
  examples: Array<{ a: number; b: number; answer: number }>;
}

export interface ParentReport {
  coverage: { seen: number; total: number; byState: Record<MasteryState, number>; refresh: number };
  /** הצלחה בניסיון ראשון; null כשאין ניסיונות */
  firstTry: Ratio | null;
  /** כמה ניסיונות נעזרו ברמז, ציור, הדגמה או פתרון; null כשאין ניסיונות */
  help: Ratio | null;
  reviews: { dueNow: number; doneToday: number };
  /** null כשמסלול החילוק כבוי */
  division: null | { learning: number; independent: number; unseen: number };
  quickRecall: number;
  /** מגמה על שאלות משותפות בלבד, בין שני המבדקים האחרונים מאותו סוג */
  trend: null | { type: AssessmentRecord['type']; shared: number; prevCorrect: number; curCorrect: number; prevDate: LocalDate; curDate: LocalDate };
  assessments: Array<{ id: string; date: LocalDate; type: AssessmentRecord['type']; correct: number; length: number }>;
  days: DayPoint[];
  accuracy: Array<{ group: ActivityGroup; asked: number; correct: number }>;
  timing: Record<InputType, { median: number | null; samples: number; buckets: [number, number, number, number] | null }>;
  errors: ErrorHypothesis[];
  strengthen: PairKey[];
  homeActivity: HomeActivity;
}

export type HomeActivity = { kind: 'buttons'; rows: number; each: number; total: number } | { kind: 'skip_count'; step: number; to: number; jumps: number };

const GROUP_OF: Record<SessionMode, ActivityGroup> = {
  NORMAL: 'training',
  SHORT: 'training',
  FREE: 'training',
  FOCUSED: 'focused',
  TARGETED: 'focused',
  INTRO: 'intro',
  ASSESSMENT_FULL: 'assessment',
  ASSESSMENT_PARTIAL: 'assessment',
  GRADED_CHALLENGE: 'challenge',
  RETRIEVAL_CHALLENGE: 'challenge',
};
const GROUP_ORDER: ActivityGroup[] = ['training', 'focused', 'intro', 'assessment', 'challenge'];
const STATE_RANK: Record<MasteryState, number> = { learning: 0, independent: 1, stable: 2, unseen: 3 };

function allObservations(pairs: PairRecord[]): PairObservation[] {
  return pairs.flatMap((p) => p.observations).sort((x, y) => x.at - y.at);
}

/** ניסיון שבו הילד ענה בעצמו (לא דילוג ולא עזרה לפני ניסיון) */
const attempted = (o: PairObservation) => !o.skipped && !o.helpBeforeAttempt && o.firstAnswer !== null;

export function dailySeries(history: DailyHistoryEntry[], today: LocalDate, days = config.parentReport.chartDays): DayPoint[] {
  const by = new Map(history.map((h) => [h.date, h]));
  const out: DayPoint[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const date = addDays(today, -i);
    const h = by.get(date);
    out.push({ date, entry: h && h.questions > 0 ? { questions: h.questions, firstTryCorrect: h.firstTryCorrect, stableCount: h.stableCount } : null });
  }
  return out;
}

export function accuracyByGroup(history: DailyHistoryEntry[]): ParentReport['accuracy'] {
  const sum = new Map<ActivityGroup, { asked: number; correct: number }>();
  for (const h of history) {
    for (const [mode, v] of Object.entries(h.accuracyByMode) as Array<[SessionMode, { asked: number; correct: number }]>) {
      const g = GROUP_OF[mode];
      if (!g || !v) continue;
      const s = sum.get(g) ?? { asked: 0, correct: 0 };
      s.asked += v.asked;
      s.correct += v.correct;
      sum.set(g, s);
    }
  }
  return GROUP_ORDER.filter((g) => (sum.get(g)?.asked ?? 0) > 0).map((g) => ({ group: g, ...sum.get(g)! }));
}

export function errorHypotheses(pairs: PairRecord[]): ErrorHypothesis[] {
  const diags: Array<{ questionId: string; diagnosis: Diagnosis }> = [];
  for (const o of allObservations(pairs)) {
    if (!o.direct || !attempted(o) || o.firstCorrect) continue;
    diags.push({ questionId: o.questionId, diagnosis: diagnoseAnswer(o.displayA, o.displayB, o.firstAnswer!) });
  }
  return errorPatterns(diags, config.minErrorPatternQuestions).map((p) => ({ kind: p.kind, examples: p.examples.map((d) => ({ a: d.a, b: d.b, answer: d.answer })) }));
}

/** זוגות לחיזוק: רק זוגות שהיה בהם קושי (טעות, עזרה או דילוג) בניסיונות האחרונים, או שסומנו ״נרענן״. זוג חדש שהצליח לא נחשב קושי. */
export function pairsToStrengthen(pairs: Record<PairKey, PairRecord>, n = 3): PairKey[] {
  const recent = config.parentReport.recentAttempts;
  return FACTS.map((f) => pairs[f.key]!)
    .filter((p) => p.masteryState !== 'unseen')
    .map((p) => {
      const last = p.observations.slice(-recent);
      const difficulties = last.filter((o) => !o.firstCorrect || o.help !== 'none' || o.skipped).length;
      return { p, difficulties };
    })
    .filter((x) => x.difficulties > 0 || x.p.needsRefresh)
    .sort((x, y) => y.difficulties - x.difficulties || Number(y.p.needsRefresh) - Number(x.p.needsRefresh) || STATE_RANK[x.p.masteryState] - STATE_RANK[y.p.masteryState] || x.p.key.localeCompare(y.p.key))
    .slice(0, n)
    .map((x) => x.p.key);
}

/** פעילות לבית אחת, לפי הזוג הראשון לחיזוק (אחרת כפולה שנבחרה, אחרת 3 × 6) */
export function homeActivity(env: ProfileEnvelope, strengthen: PairKey[]): HomeActivity {
  const sel = env.profile.preferences.selectedMultipliers;
  const candidates: Array<[number, number]> = [];
  for (const k of strengthen) {
    const p = env.pairs[k]!;
    candidates.push([p.a, p.b]);
  }
  for (const m of sel.length ? sel : [3]) {
    const f = factsWithMultiplier(m).find((x) => x.a >= 2 && x.b >= 2 && env.pairs[x.key]!.masteryState !== 'stable');
    if (f) candidates.push([f.a, f.b]);
  }
  candidates.push([3, 6]);
  const [a, b] = candidates.find(([x, y]) => x >= 2 && y >= 2) ?? [3, 6];
  const rows = Math.min(a, b);
  const each = Math.max(a, b);
  const total = a * b;
  if (total <= config.parentReport.maxButtons) return { kind: 'buttons', rows, each, total };
  return { kind: 'skip_count', step: each, to: total, jumps: rows };
}

export function buildParentReport(env: ProfileEnvelope, today: LocalDate): ParentReport {
  const pairs = FACTS.map((f) => env.pairs[f.key]!);
  const obs = allObservations(pairs);
  const byState: Record<MasteryState, number> = { unseen: 0, learning: 0, independent: 0, stable: 0 };
  for (const p of pairs) byState[p.masteryState]++;
  const tried = obs.filter(attempted);
  const p = env.profile;

  const doneToday = new Set(obs.filter((o) => o.date === today && o.dueReview).map((o) => `${Math.min(o.displayA, o.displayB)}_${Math.max(o.displayA, o.displayB)}`)).size;
  const dueNow = pairs.filter((x) => x.masteryState !== 'unseen' && isDue(x, today)).length;

  let trend: ParentReport['trend'] = null;
  const sorted = [...p.assessmentHistory].sort((x, y) => y.at - x.at);
  const cur = sorted[0];
  if (cur) {
    const prev = sorted.find((a) => a.type === cur.type && a.assessmentId !== cur.assessmentId);
    const cmp = compareAssessments(prev, cur);
    if (cmp && prev) trend = { type: cur.type, shared: cmp.shared.length, prevCorrect: cmp.prevCorrect, curCorrect: cmp.curCorrect, prevDate: prev.date, curDate: cur.date };
  }

  const timing = {} as ParentReport['timing'];
  for (const t of ['numpad', 'keyboard'] as const) {
    const valid = obs.filter((o) => attempted(o) && o.timingValid && o.activeMs !== null && o.inputType === t);
    const buckets: [number, number, number, number] = [0, 0, 0, 0];
    for (const o of valid) buckets[timeBucket(o.activeMs!)]++;
    timing[t] = { median: responseMedian(pairs, t), samples: valid.length, buckets: valid.length >= config.timingSamples.min ? buckets : null };
  }

  const strengthen = pairsToStrengthen(env.pairs);
  return {
    coverage: { seen: FACTS.length - byState.unseen, total: FACTS.length, byState, refresh: pairs.filter((x) => x.needsRefresh).length },
    firstTry: tried.length ? { part: tried.filter((o) => o.firstCorrect).length, total: tried.length } : null,
    help: obs.length ? { part: obs.filter((o) => o.help !== 'none').length, total: obs.length } : null,
    reviews: { dueNow, doneToday },
    division: p.preferences.divisionTrack
      ? { learning: pairs.filter((x) => x.divisionState === 'learning').length, independent: pairs.filter((x) => x.divisionState === 'independent').length, unseen: pairs.filter((x) => x.divisionState === 'unseen').length }
      : null,
    quickRecall: pairs.filter((x) => x.quickRecall).length,
    trend,
    assessments: sorted.map((a) => ({ id: a.assessmentId, date: a.date, type: a.type, correct: a.correct, length: a.length })),
    days: dailySeries(p.dailyHistory, today),
    accuracy: accuracyByGroup(p.dailyHistory),
    timing,
    errors: errorHypotheses(pairs),
    strengthen,
    homeActivity: homeActivity(env, strengthen),
  };
}

/** סיכום שבועי להדפסה: 7 הימים האחרונים כולל היום */
export function weeklySummary(env: ProfileEnvelope, today: LocalDate) {
  const from = addDays(today, -6);
  const week = env.profile.dailyHistory.filter((h) => h.date >= from && h.date <= today);
  const before = [...env.profile.dailyHistory].filter((h) => h.date < from).sort((x, y) => (x.date < y.date ? 1 : -1))[0];
  const stableNow = FACTS.filter((f) => env.pairs[f.key]!.masteryState === 'stable').length;
  return {
    from,
    to: today,
    activeDays: week.filter((h) => h.questions > 0).length,
    questions: week.reduce((s, h) => s + h.questions, 0),
    firstTryCorrect: week.reduce((s, h) => s + h.firstTryCorrect, 0),
    stableNow,
    /** null כשאין תמונת מצב מלפני השבוע (אין עם מה להשוות) */
    stableChange: before ? stableNow - before.stableCount : null,
  };
}

/** קלפי משפחות עובדות לכפולות שנבחרו (כל זוג פעם אחת) */
export function familyCards(multipliers: number[]): Array<{ key: PairKey; members: FamilyMember[] }> {
  const keys = new Set<PairKey>();
  for (const m of [...multipliers].sort((x, y) => x - y)) for (const f of factsWithMultiplier(m)) keys.add(f.key);
  return [...keys].map((key) => ({ key, members: getFactFamily(key) }));
}

/**
 * ״בינגו כפל״ לשני שחקנים: לכל שחקן לוח 4×4 של מכפלות שונות מהכפולות שנבחרו,
 * ורשימת קריאה – תרגיל אחד לכל מכפלה שמופיעה באחד הלוחות, בסדר אקראי.
 */
export function bingoSheet(multipliers: number[], rng: Rng): { boards: [number[], number[]]; calls: Array<{ a: number; b: number; product: number }> } {
  const size = config.parentReport.bingoSize ** 2;
  const facts = multipliers.length ? [...new Map(multipliers.flatMap((m) => factsWithMultiplier(m)).map((f) => [f.key, f])).values()] : [...FACTS];
  let products = [...new Set(facts.map((f) => f.product))];
  if (products.length < size) products = [...new Set(FACTS.map((f) => f.product))];
  const board = () => rng.shuffle(products).slice(0, size);
  const boards: [number[], number[]] = [board(), board()];
  const used = [...new Set([...boards[0], ...boards[1]])];
  const calls = rng.shuffle(used).map((product) => {
    const options = FACTS.filter((f) => f.product === product && (!multipliers.length || multipliers.includes(f.a) || multipliers.includes(f.b)));
    const f = rng.pick(options.length ? options : FACTS.filter((x) => x.product === product));
    return rng.next() < 0.5 ? { a: f.a, b: f.b, product } : { a: f.b, b: f.a, product };
  });
  return { boards, calls };
}

