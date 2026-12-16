import { addDays, diffDays } from './clock';
import { config } from './config';
import { FACTS, getFact, pairKey } from './facts';
import { isDue, overdueDays } from './pedagogicalEngine';
import { createId, type Rng } from './rng';
import type {
  AssessmentRecord,
  LocalDate,
  PairKey,
  PairRecord,
  QuestionReason,
  Representation,
  ResponseKind,
  SessionMode,
  SessionQuestion,
  Tier,
  UserProfile,
} from './types';

/**
 * בניית סבבים (סעיף 5.10). פונקציות טהורות: הפרופיל, הזוגות, התאריך והמחולל מוזרקים.
 */
export interface BuildContext {
  profile: Pick<UserProfile, 'preferences' | 'pendingNextSessionRecalls' | 'assessmentHistory' | 'previousTestErrors'>;
  pairs: Record<PairKey, PairRecord>;
  today: LocalDate;
  rng: Rng;
}

export interface BuildOptions {
  length?: number;
  /** בחירת כפולות (תרגול חופשי, אימון ממוקד, מבדק חלקי, TARGETED מפורש) */
  multipliers?: number[];
  /** בחירת זוגות מפורשת (ממוקד לזוג, או תחום מוגבל) */
  pairKeys?: PairKey[];
}

export interface BuiltSession {
  sessionId: string;
  mode: SessionMode;
  questions: SessionQuestion[];
  /** הסבר כשאי אפשר לבנות (מאגר ריק / אין מספיק זוגות מוכרים) */
  issue: null | 'empty_pool' | 'not_enough_known';
  /** באתגר שליפה: אורך מוצע כשאין מספיק זוגות */
  suggestedLength?: number;
  /** בזוג יחיד: בלי לולאת שליפה חוזרת */
  noRecallLoop: boolean;
  targets?: { factors: number[]; pairs: PairKey[] };
}

const known = (p: PairRecord) => p.masteryState === 'independent' || p.masteryState === 'stable';

/** התחום המותר: כפולות שנבחרו בהעדפות, או כל הלוח */
export function allowedPairs(ctx: BuildContext, opts: BuildOptions = {}): PairKey[] {
  if (opts.pairKeys?.length) return [...new Set(opts.pairKeys)];
  const sel = opts.multipliers?.length ? opts.multipliers : ctx.profile.preferences.selectedMultipliers;
  if (!sel.length) return FACTS.map((f) => f.key);
  return FACTS.filter((f) => sel.includes(f.a) || sel.includes(f.b)).map((f) => f.key);
}

/** סדר הצגה: מעדיפים את הכיוון ההפוך החסר לזוגות שקרובים ל־stable */
function chooseOrientation(p: PairRecord, rng: Rng, forceMultiplier?: number): [number, number] {
  if (p.a === p.b) return [p.a, p.b];
  if (p.masteryState === 'independent' || p.masteryState === 'stable') {
    const orders = new Set(p.observations.filter((o) => o.independentSuccess).map((o) => `${o.displayA}x${o.displayB}`));
    if (orders.has(`${p.a}x${p.b}`) && !orders.has(`${p.b}x${p.a}`)) return [p.b, p.a];
    if (orders.has(`${p.b}x${p.a}`) && !orders.has(`${p.a}x${p.b}`)) return [p.a, p.b];
  }
  void forceMultiplier;
  return rng.next() < 0.5 ? [p.a, p.b] : [p.b, p.a];
}

function makeQuestion(p: PairRecord, reason: QuestionReason, ctx: BuildContext, extra: Partial<SessionQuestion> = {}): SessionQuestion {
  const [x, y] = chooseOrientation(p, ctx.rng);
  return {
    questionId: createId('q', ctx.rng),
    pairKey: p.key,
    displayA: x,
    displayB: y,
    kind: 'multiply',
    answer: x * y,
    reason,
    showPreDemo: false,
    isRecall: false,
    dueReview: isDue(p, ctx.today),
    representation: 'standard',
    responseKind: 'open',
    ...extra,
  };
}

/** סדר הכנסת זוגות חדשים: עוגנים 1, 2, 5, 10 → 3, 4 → 6–9; בתוך רמה – מכפלה קטנה קודם */
function introOrder(keys: PairKey[]): PairKey[] {
  return [...keys].sort((k1, k2) => {
    const f1 = getFact(k1);
    const f2 = getFact(k2);
    return f1.tier - f2.tier || f1.product - f2.product || f1.a - f2.a;
  });
}

/** ערבוב שווי עדיפות: ממיינים לפי מפתח, ושוברים שוויון באקראי */
function sortTies<T>(items: T[], key: (t: T) => number, rng: Rng): T[] {
  return rng.shuffle(items).map((t, i) => ({ t, i, k: key(t) })).sort((x, y) => x.k - y.k || x.i - y.i).map((x) => x.t);
}

/**
 * סידור שאלות: אין שתי שאלות סמוכות של אותו זוג; לכל היותר maxConsecutiveHard שאלות רמה ד׳ ברצף;
 * שאלה חדשה לא ליד שאלה מאותה כפולה – כשיש חלופה.
 */
export function arrangeQuestions(qs: SessionQuestion[], rng: Rng): SessionQuestion[] {
  const remaining = [...qs];
  const out: SessionQuestion[] = [];
  const tierOf = (q: SessionQuestion) => getFact(q.pairKey).tier;
  const sharesMultiplier = (q1: SessionQuestion, q2: SessionQuestion) => {
    const a = getFact(q1.pairKey);
    const b = getFact(q2.pairKey);
    return a.a === b.a || a.a === b.b || a.b === b.a || a.b === b.b;
  };
  const violations = (q: SessionQuestion, seq: SessionQuestion[]) => {
    const prev = seq[seq.length - 1];
    let v = 0;
    if (prev && prev.pairKey === q.pairKey) v += 100;
    if (tierOf(q) === 4) {
      let run = 0;
      for (let i = seq.length - 1; i >= 0 && tierOf(seq[i]!) === 4; i--) run++;
      if (run >= config.maxConsecutiveHard) v += 10;
    }
    if (prev && (q.showPreDemo || prev.showPreDemo) && sharesMultiplier(q, prev)) v += 1;
    return v;
  };
  while (remaining.length) {
    let bestIdx = 0;
    let best = Infinity;
    for (let i = 0; i < remaining.length; i++) {
      // מתחשבים גם בכך שהשארית תוכל להמשיך (מניעת מבוי סתום פשוט)
      const v = violations(remaining[i]!, out);
      if (v < best) {
        best = v;
        bestIdx = i;
        if (v === 0) break;
      }
    }
    out.push(remaining.splice(bestIdx, 1)[0]!);
  }
  // שיפור מקומי: החלפות שמורידות הפרות
  const total = (seq: SessionQuestion[]) => seq.reduce((s, q, i) => s + violations(q, seq.slice(0, i)), 0);
  let cur = total(out);
  for (let pass = 0; pass < 4 && cur > 0; pass++) {
    for (let i = 0; i < out.length; i++) {
      for (let j = i + 1; j < out.length; j++) {
        const cand = [...out];
        [cand[i], cand[j]] = [cand[j]!, cand[i]!];
        const t = total(cand);
        if (t < cur) {
          out.splice(0, out.length, ...cand);
          cur = t;
        }
      }
    }
  }
  void rng;
  return out;
}

function pickUnique(cands: PairKey[], n: number, used: Set<PairKey>): PairKey[] {
  const out: PairKey[] = [];
  for (const k of cands) {
    if (out.length >= n) break;
    if (!used.has(k)) {
      out.push(k);
      used.add(k);
    }
  }
  return out;
}

/** אימון רגיל (10) או קצר (5) */
function buildPersonal(mode: 'NORMAL' | 'SHORT', ctx: BuildContext, opts: BuildOptions): BuiltSession {
  const allowed = allowedPairs(ctx, opts);
  const sessionId = createId('s', ctx.rng);
  if (!allowed.length) return { sessionId, mode, questions: [], issue: 'empty_pool', noRecallLoop: false };
  const len = opts.length ?? (mode === 'NORMAL' ? config.sessionLength.normal : config.sessionLength.short);
  const mix = mode === 'NORMAL' ? config.sessionMix.normal : { ...config.sessionMix.short, new: 0 };
  const P = (k: PairKey) => ctx.pairs[k]!;
  const used = new Set<PairKey>();
  const chosen: Array<{ key: PairKey; reason: QuestionReason }> = [];
  const add = (keys: PairKey[], reason: QuestionReason) => keys.forEach((key) => chosen.push({ key, reason }));

  // 1. שליפה מושהית אחרי קושי (מהסבב הקודם)
  const pending = ctx.profile.pendingNextSessionRecalls.filter((k) => allowed.includes(k));
  add(pickUnique(pending, mix.due, used), 'recall_after_difficulty');
  // 2. חזרות באיחור – לפי משך האיחור; אחריהן אימות סימונים ישנים
  const due = sortTies(allowed.filter((k) => isDue(P(k), ctx.today) && !used.has(k)), (k) => -overdueDays(P(k), ctx.today), ctx.rng);
  add(pickUnique(due, Math.max(0, mix.due - chosen.length), used), 'due_review');
  const legacy = allowed.filter((k) => P(k).legacyVerifiedPending && !used.has(k));
  add(pickUnique(legacy, Math.max(0, mix.due - chosen.length), used), 'legacy_verify');
  // 3. לחיזוק: בלמידה או ״נרענן״
  const reinforce = sortTies(
    allowed.filter((k) => !used.has(k) && (P(k).masteryState === 'learning' || P(k).needsRefresh)),
    (k) => P(k).observations.filter((o) => o.independentSuccess).length,
    ctx.rng,
  );
  add(pickUnique(reinforce, mix.reinforce, used), 'reinforce');
  // 4. מוכרים להצלחה
  const confidence = ctx.rng.shuffle(allowed.filter((k) => !used.has(k) && known(P(k))));
  add(pickUnique(confidence, mix.confidence, used), 'confidence');
  // 5. חדש עם הדגמה מקדימה
  const unseen = introOrder(allowed.filter((k) => P(k).masteryState === 'unseen' && !used.has(k)));
  const newOnes = pickUnique(unseen, mix.new, used);
  // 6. השלמה: אם חסרים מועמדים – מעוגנים (בלי היסטוריה) ואז מכל המאגר המותר
  const fillOrder = [
    ...reinforce,
    ...confidence,
    ...introOrder(allowed.filter((k) => P(k).masteryState === 'unseen')).map((k) => k),
    ...ctx.rng.shuffle(allowed),
  ];
  const noHistory = allowed.every((k) => P(k).masteryState === 'unseen');
  const fillNeeded = len - chosen.length - newOnes.length;
  add(pickUnique(fillOrder, Math.max(0, fillNeeded), used), noHistory ? 'anchor_start' : 'fill');
  // מאגר קטן מהאורך: חוזרים על זוגות (בסדר הפוך), בלי שזוג אחד ימלא את רוב התור
  let i = 0;
  const maxPerPair = Math.max(1, Math.ceil(len / Math.max(1, allowed.length)));
  while (chosen.length + newOnes.length < len && allowed.length && i < len * 4) {
    const k = allowed[i % allowed.length]!;
    if (chosen.filter((c) => c.key === k).length < maxPerPair) chosen.push({ key: k, reason: 'fill' });
    i++;
  }

  let questions = chosen.map((c) => makeQuestion(P(c.key), c.reason, ctx));
  questions.push(...newOnes.map((k) => makeQuestion(P(k), 'new', ctx, { showPreDemo: true })));

  // שאלות חילוק מהמשפחה לזוגות independent (לא בחזרות ולא בחדשים)
  if (ctx.profile.preferences.divisionTrack) {
    const maxDiv = mode === 'NORMAL' ? config.divisionQuestionsPerSession.normal : config.divisionQuestionsPerSession.short;
    let n = 0;
    questions = questions.map((q) => {
      if (n >= maxDiv || !['confidence', 'fill'].includes(q.reason) || !known(P(q.pairKey))) return q;
      n++;
      return toDivision(q);
    });
  }
  return { sessionId, mode, questions: arrangeQuestions(questions.slice(0, len), ctx.rng), issue: null, noRecallLoop: false };
}

/** p ÷ displayA = displayB */
function toDivision(q: SessionQuestion): SessionQuestion {
  return { ...q, kind: 'divide', answer: q.displayB, reason: 'division', representation: 'division' };
}

function buildFree(ctx: BuildContext, opts: BuildOptions): BuiltSession {
  const sessionId = createId('s', ctx.rng);
  const mult = opts.multipliers ?? [];
  const len = opts.length ?? 10;
  if (!mult.length) return { sessionId, mode: 'FREE', questions: [], issue: 'empty_pool', noRecallLoop: false };
  const qs: SessionQuestion[] = [];
  // כל שאלה מכילה כפולה שנבחרה; שני סדרים אינם שני זוגות
  const pool: Array<{ key: PairKey; m: number }> = [];
  for (const m of mult) for (let x = config.factorMin; x <= config.factorMax; x++) pool.push({ key: pairKey(m, x), m });
  const uniq = ctx.rng.shuffle([...new Map(pool.map((p) => [p.key, p])).values()]);
  let i = 0;
  while (qs.length < len) {
    const { key, m } = uniq[i % uniq.length]!;
    const f = getFact(key);
    const other = f.a === m ? f.b : f.a;
    const [x, y] = ctx.rng.next() < 0.5 ? [m, other] : [other, m];
    qs.push({ ...makeQuestion(ctx.pairs[key]!, 'free_choice', ctx), displayA: x, displayB: y, answer: x * y });
    i++;
  }
  return { sessionId, mode: 'FREE', questions: arrangeQuestions(qs, ctx.rng), issue: null, noRecallLoop: false };
}

const SINGLE_PAIR_REPS: Representation[] = ['groups', 'array', 'number_line', 'standard', 'division'];

function buildFocused(ctx: BuildContext, opts: BuildOptions): BuiltSession {
  const sessionId = createId('s', ctx.rng);
  const domain = allowedPairs(ctx, opts);
  if (!domain.length) return { sessionId, mode: 'FOCUSED', questions: [], issue: 'empty_pool', noRecallLoop: false };
  const P = (k: PairKey) => ctx.pairs[k]!;
  if (domain.length === 1) {
    // זוג יחיד: סבב קצר עם ייצוגים מגוונים, בלי לולאה
    const p = P(domain[0]!);
    const qs = SINGLE_PAIR_REPS.map((rep, i) => {
      const [x, y] = i % 2 === 0 ? [p.a, p.b] : [p.b, p.a];
      const base = makeQuestion(p, 'focused', ctx, { displayA: x, displayB: y, answer: x * y, representation: rep, responseKind: (rep === 'standard' || rep === 'division' ? 'open' : 'choice') as ResponseKind });
      return rep === 'division' ? toDivision({ ...base, reason: 'focused' }) : base;
    });
    return { sessionId, mode: 'FOCUSED', questions: qs, issue: null, noRecallLoop: true };
  }
  const used = new Set<PairKey>();
  const targetCands = sortTies(domain, (k) => (isDue(P(k), ctx.today) ? 0 : P(k).masteryState === 'learning' ? 1 : P(k).masteryState === 'unseen' ? 2 : 3), ctx.rng);
  const target = pickUnique(targetCands, config.focusedMix.target, used);
  const allKeys = FACTS.map((f) => f.key);
  const dueOutside = sortTies(allKeys.filter((k) => isDue(P(k), ctx.today) && !used.has(k)), (k) => -overdueDays(P(k), ctx.today), ctx.rng);
  const review = pickUnique(dueOutside, config.focusedMix.review, used);
  const total = config.focusedMix.target + config.focusedMix.review;
  const extra = pickUnique(ctx.rng.shuffle(domain), total - target.length - review.length, used);
  const qs = [
    ...target.map((k) => makeQuestion(P(k), 'focused', ctx)),
    ...review.map((k) => makeQuestion(P(k), 'due_review', ctx)),
    ...extra.map((k) => makeQuestion(P(k), 'focused', ctx)),
  ];
  return { sessionId, mode: 'FOCUSED', questions: arrangeQuestions(qs, ctx.rng), issue: null, noRecallLoop: false };
}

/** ניתוח מבדק: שיעור טעויות לכל גורם מתוך ניסיונות ממשיים (דילוג אינו ניסיון; ריבוע נספר פעם אחת) */
export function factorErrorRates(a: AssessmentRecord): Array<{ factor: number; attempts: number; errors: number; rate: number }> {
  const out: Array<{ factor: number; attempts: number; errors: number; rate: number }> = [];
  for (let f = config.factorMin; f <= config.factorMax; f++) {
    const rel = a.answers.filter((x) => !x.skipped && (x.displayA === f || x.displayB === f));
    const errors = rel.filter((x) => !x.correct).length;
    out.push({ factor: f, attempts: rel.length, errors, rate: rel.length ? errors / rel.length : 0 });
  }
  return out;
}

function buildTargeted(ctx: BuildContext, opts: BuildOptions): BuiltSession {
  const sessionId = createId('s', ctx.rng);
  const P = (k: PairKey) => ctx.pairs[k]!;
  const last = [...ctx.profile.assessmentHistory].sort((x, y) => y.at - x.at)[0];
  let factors: number[] = [];
  let pairs: PairKey[] = [];
  if (opts.multipliers?.length) {
    factors = opts.multipliers.slice(0, 3); // בחירה מפורשת קודמת להמלצה
  } else if (last) {
    const rates = factorErrorRates(last).filter((r) => r.errors > 0);
    const solid = rates.filter((r) => r.attempts >= 2).sort((x, y) => y.rate - x.rate || y.attempts - x.attempts || x.factor - y.factor);
    if (solid.length) factors = solid.slice(0, 3).map((r) => r.factor);
    else pairs = [...new Set(last.answers.filter((x) => !x.skipped && !x.correct).map((x) => x.pairKey))]; // מעט נתונים: הזוג שנענה בטעות, בלי לתייג כפולה
  }
  if (!factors.length && !pairs.length) return buildPersonal('NORMAL', ctx, opts); // אין מבדק – אימון רגיל
  const used = new Set<PairKey>();
  const wrong = new Set(last?.answers.filter((x) => !x.correct && !x.skipped).map((x) => x.pairKey) ?? []);
  const domain = pairs.length ? pairs : FACTS.filter((f) => factors.some((m) => f.a === m || f.b === m)).map((f) => f.key);
  const ordered = sortTies(domain, (k) => (wrong.has(k) ? 0 : P(k).masteryState === 'learning' ? 1 : 2), ctx.rng);
  const target = pickUnique(ordered, config.focusedMix.target, used);
  // מעט נתונים: חוזרים על הזוג השגוי בסדר הפוך (לא יותר ממחצית)
  const tq: SessionQuestion[] = target.map((k) => makeQuestion(P(k), 'targeted', ctx));
  if (pairs.length && tq.length < 3) {
    for (const k of pairs) if (tq.length < 3) tq.push(makeQuestion(P(k), 'targeted', ctx));
  }
  const support = pickUnique(ctx.rng.shuffle(FACTS.filter((f) => f.tier <= 3 && known(P(f.key))).map((f) => f.key)), 3, used);
  const supportFill = pickUnique(ctx.rng.shuffle(FACTS.filter((f) => f.tier <= 3).map((f) => f.key)), 3 - support.length, used);
  const qs = [...tq, ...[...support, ...supportFill].map((k) => makeQuestion(P(k), 'supporting', ctx))];
  return { sessionId, mode: 'TARGETED', questions: arrangeQuestions(qs, ctx.rng), issue: null, noRecallLoop: false, targets: { factors, pairs } };
}

/** מבדק מלא: 20 זוגות שונים, 4/5/6/5 לרמות, כל הגורמים 1..10, לפחות 4 זוגות מהמבדק הקודם כשאפשר */
export function pickFullAssessmentPairs(rng: Rng, previous: PairKey[]): PairKey[] {
  const mix = config.assessmentLevelMix;
  const byTier = (t: Tier) => FACTS.filter((f) => f.tier === t).map((f) => f.key);
  const covers = (keys: PairKey[]) => {
    const s = new Set<number>();
    keys.forEach((k) => {
      const f = getFact(k);
      s.add(f.a);
      s.add(f.b);
    });
    return s.size === config.factorMax - config.factorMin + 1;
  };
  const prevUniq = [...new Set(previous)];
  const wantShared = Math.min(config.assessmentMinSharedPairs, prevUniq.length);
  for (let attempt = 0; attempt < 500; attempt++) {
    const chosen: PairKey[] = [];
    const quota = [...mix];
    for (const k of rng.shuffle(prevUniq)) {
      if (chosen.length >= wantShared) break;
      const t = getFact(k).tier;
      if (quota[t - 1]! > 0) {
        chosen.push(k);
        quota[t - 1]!--;
      }
    }
    for (const t of [1, 2, 3, 4] as Tier[]) {
      // מעדיפים זוגות שמכסים גורמים חסרים
      const cands = rng.shuffle(byTier(t).filter((k) => !chosen.includes(k)));
      while (quota[t - 1]! > 0 && cands.length) {
        const missing = (k: PairKey) => {
          const f = getFact(k);
          const s = new Set(chosen.flatMap((c) => [getFact(c).a, getFact(c).b]));
          return Number(!s.has(f.a)) + Number(!s.has(f.b));
        };
        cands.sort((x, y) => missing(y) - missing(x));
        chosen.push(cands.shift()!);
        quota[t - 1]!--;
      }
    }
    if (chosen.length === config.assessmentLength && covers(chosen)) return chosen;
  }
  throw new Error('could not build a balanced assessment');
}

function orientAll(keys: PairKey[], reason: QuestionReason, ctx: BuildContext, extra: Partial<SessionQuestion> = {}): SessionQuestion[] {
  return keys.map((k) => {
    const f = getFact(k);
    const [x, y] = ctx.rng.next() < 0.5 ? [f.a, f.b] : [f.b, f.a];
    return makeQuestion(ctx.pairs[k]!, reason, ctx, { displayA: x, displayB: y, answer: x * y, ...extra });
  });
}

function buildAssessment(mode: 'ASSESSMENT_FULL' | 'ASSESSMENT_PARTIAL', ctx: BuildContext, opts: BuildOptions): BuiltSession {
  const sessionId = createId('s', ctx.rng);
  const type = mode === 'ASSESSMENT_FULL' ? 'full' : 'partial';
  const prev = [...ctx.profile.assessmentHistory].filter((a) => a.type === type).sort((x, y) => y.at - x.at)[0];
  if (mode === 'ASSESSMENT_FULL') {
    const keys = pickFullAssessmentPairs(ctx.rng, prev?.answers.map((a) => a.pairKey) ?? []);
    return { sessionId, mode, questions: arrangeQuestions(orientAll(keys, 'assessment', ctx), ctx.rng), issue: null, noRecallLoop: true };
  }
  // חלקי: רק מהכפולות שנלמדו
  const learned = opts.multipliers?.length
    ? opts.multipliers
    : [...new Set(FACTS.filter((f) => ctx.pairs[f.key]!.masteryState !== 'unseen').flatMap((f) => [f.a, f.b]))];
  const pool = FACTS.filter((f) => learned.includes(f.a) && learned.includes(f.b)).map((f) => f.key);
  const pool2 = pool.length ? pool : FACTS.filter((f) => learned.includes(f.a) || learned.includes(f.b)).map((f) => f.key);
  if (!pool2.length) return { sessionId, mode, questions: [], issue: 'empty_pool', noRecallLoop: true };
  const n = Math.min(config.assessmentLength, pool2.length);
  const keys = ctx.rng.shuffle(pool2).slice(0, n);
  return { sessionId, mode, questions: arrangeQuestions(orientAll(keys, 'assessment', ctx), ctx.rng), issue: null, noRecallLoop: true };
}

/** אתגר מדורג – ״למי שכבר עבר את כל הלוח״: כל הזוגות הגיעו לפחות ל־independent */
export function gradedChallengeAvailable(pairs: Record<PairKey, PairRecord>): boolean {
  return FACTS.every((f) => {
    const st = pairs[f.key]?.masteryState;
    return st === 'independent' || st === 'stable';
  });
}

function buildGraded(ctx: BuildContext): BuiltSession {
  const sessionId = createId('s', ctx.rng);
  if (!gradedChallengeAvailable(ctx.pairs)) return { sessionId, mode: 'GRADED_CHALLENGE', questions: [], issue: 'empty_pool', noRecallLoop: true };
  const keys: PairKey[] = [];
  config.gradedChallengeMix.forEach((n, i) => keys.push(...ctx.rng.shuffle(FACTS.filter((f) => f.tier === i + 1).map((f) => f.key)).slice(0, n)));
  return { sessionId, mode: 'GRADED_CHALLENGE', questions: orientAll(keys, 'challenge', ctx, { responseKind: 'choice' }), issue: null, noRecallLoop: true };
}

function buildRetrieval(ctx: BuildContext, opts: BuildOptions): BuiltSession {
  const sessionId = createId('s', ctx.rng);
  const len = opts.length ?? 5;
  const knownKeys = allowedPairs(ctx, opts).filter((k) => known(ctx.pairs[k]!));
  if (knownKeys.length < len) {
    const suggested = [...config.retrievalChallengeLengths].reverse().find((l) => l <= knownKeys.length);
    return { sessionId, mode: 'RETRIEVAL_CHALLENGE', questions: [], issue: 'not_enough_known', suggestedLength: suggested, noRecallLoop: true };
  }
  const keys = ctx.rng.shuffle(knownKeys).slice(0, len);
  return { sessionId, mode: 'RETRIEVAL_CHALLENGE', questions: arrangeQuestions(orientAll(keys, 'retrieval', ctx), ctx.rng), issue: null, noRecallLoop: true };
}

export function buildSession(mode: SessionMode, ctx: BuildContext, opts: BuildOptions = {}): BuiltSession {
  switch (mode) {
    case 'NORMAL':
    case 'SHORT':
      return buildPersonal(mode, ctx, opts);
    case 'FREE':
      return buildFree(ctx, opts);
    case 'FOCUSED':
      return buildFocused(ctx, opts);
    case 'TARGETED':
      return buildTargeted(ctx, opts);
    case 'ASSESSMENT_FULL':
    case 'ASSESSMENT_PARTIAL':
      return buildAssessment(mode, ctx, opts);
    case 'GRADED_CHALLENGE':
      return buildGraded(ctx);
    case 'RETRIEVAL_CHALLENGE':
      return buildRetrieval(ctx, opts);
    case 'INTRO':
      return { sessionId: createId('s', ctx.rng), mode, questions: [nextIntroQuestion([], ctx.rng)], issue: null, noRecallLoop: true };
  }
}

/**
 * שליפה חוזרת אחרי טעות: הזוג חוזר לשליפה עצמאית אחרי 2–4 שאלות אחרות, בתוך מכסת הסבב
 * (מחליף שאלה מאוחרת). אם אין מקום – נשמר ל־pendingNextSessionRecalls.
 */
export function scheduleInSessionRecall(questions: SessionQuestion[], index: number, pair: PairRecord, rng: Rng): { questions: SessionQuestion[]; deferred: boolean } {
  const [minGap, maxGap] = config.recallAfterErrorGap;
  const gaps: number[] = [];
  for (let g = maxGap!; g >= minGap!; g--) gaps.push(g);
  const preferred = rng.int(minGap!, maxGap!);
  const ordered = [preferred, ...gaps.filter((g) => g !== preferred)];
  for (const gap of ordered) {
    const pos = index + 1 + gap;
    if (pos >= questions.length) continue;
    const target = questions[pos]!;
    if (target.isRecall || target.pairKey === pair.key) continue;
    if (questions[pos - 1]?.pairKey === pair.key || questions[pos + 1]?.pairKey === pair.key) continue;
    const prevShown = questions[index]!;
    const [x, y] = [prevShown.displayA, prevShown.displayB];
    const recall: SessionQuestion = {
      ...target,
      questionId: createId('q', rng),
      pairKey: pair.key,
      displayA: x,
      displayB: y,
      kind: 'multiply',
      answer: x * y,
      reason: 'in_session_recall',
      isRecall: true,
      showPreDemo: false,
      representation: 'standard',
      responseKind: 'open',
    };
    const out = [...questions];
    out[pos] = recall;
    return { questions: out, deferred: false };
  }
  return { questions, deferred: true };
}

/* ---------- היכרות (6 שאלות, מותאמת) ---------- */
const INTRO_LADDER: Array<{ a: number; b: number; rep: Representation; kind: ResponseKind }> = [
  { a: 2, b: 3, rep: 'groups', kind: 'choice' },
  { a: 2, b: 4, rep: 'standard', kind: 'open' },
  { a: 5, b: 3, rep: 'standard', kind: 'open' },
  { a: 10, b: 4, rep: 'standard', kind: 'open' },
  { a: 2, b: 7, rep: 'standard', kind: 'open' },
  { a: 5, b: 6, rep: 'standard', kind: 'open' },
  { a: 3, b: 4, rep: 'standard', kind: 'open' },
  { a: 4, b: 6, rep: 'standard', kind: 'open' },
  { a: 6, b: 7, rep: 'standard', kind: 'open' },
];

export interface IntroAnswer {
  level: number;
  correct: boolean;
  notLearned: boolean;
}

/** מתחיל בהמחשת קבוצות, עובר ל־2/5/10, ומעלה קושי לפי ההצלחה */
export function nextIntroQuestion(history: IntroAnswer[], rng: Rng): SessionQuestion {
  let level = 0;
  for (const h of history) level = h.correct ? Math.min(h.level + 1, INTRO_LADDER.length - 1) : Math.max(0, h.level - 1);
  const step = INTRO_LADDER[level]!;
  const key = pairKey(step.a, step.b);
  return {
    questionId: createId('q', rng),
    pairKey: key,
    displayA: step.a,
    displayB: step.b,
    kind: 'multiply',
    answer: step.a * step.b,
    reason: 'intro',
    showPreDemo: false,
    isRecall: false,
    dueReview: false,
    representation: step.rep,
    responseKind: step.kind,
  } satisfies SessionQuestion;
}

export function introLevelOf(q: SessionQuestion): number {
  return INTRO_LADDER.findIndex((s) => pairKey(s.a, s.b) === q.pairKey);
}

/** תוצאת ההיכרות משפיעה רק על האימון הראשון: כפולות פתיחה מוצעות */
export function introSuggestion(history: IntroAnswer[]): number[] {
  const maxOk = Math.max(-1, ...history.filter((h) => h.correct).map((h) => h.level));
  if (maxOk >= 6) return [1, 2, 3, 4, 5, 10];
  if (maxOk >= 3) return [1, 2, 5, 10];
  return [1, 2, 10];
}

export const INTRO_LENGTH = config.sessionLength.intro;

/** המלצת עצירה: אחרי dailySessionsSuggestion אימונים ביום */
export function shouldSuggestStop(sessionsToday: { date: LocalDate | null; count: number }, today: LocalDate): boolean {
  return sessionsToday.date === today && sessionsToday.count >= config.dailySessionsSuggestion;
}

/** ימים בין תאריכים – ייצוא לנוחות המסכים */
export const daysBetween = diffDays;
export const nextDay = (d: LocalDate) => addDays(d, 1);

/**
 * השוואת מבדקים: רק שאלות משותפות (אותו זוג), רק בין מבדקים מאותו סוג.
 * בלי שאלות משותפות – אין טענה לשיפור.
 */
export function compareAssessments(prev: AssessmentRecord | undefined, cur: AssessmentRecord): null | { shared: PairKey[]; improved: PairKey[]; declined: PairKey[]; prevCorrect: number; curCorrect: number } {
  if (!prev || prev.type !== cur.type || prev.assessmentId === cur.assessmentId) return null;
  const prevBy = new Map(prev.answers.map((a) => [a.pairKey, a]));
  const shared = cur.answers.filter((a) => prevBy.has(a.pairKey)).map((a) => a.pairKey);
  if (!shared.length) return null;
  const was = (k: PairKey) => prevBy.get(k)!.correct;
  const now = (k: PairKey) => cur.answers.find((a) => a.pairKey === k)!.correct;
  return {
    shared,
    improved: shared.filter((k) => !was(k) && now(k)),
    declined: shared.filter((k) => was(k) && !now(k)),
    prevCorrect: shared.filter(was).length,
    curCorrect: shared.filter(now).length,
  };
}
