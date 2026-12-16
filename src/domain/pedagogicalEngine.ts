import { addDays, diffDays } from './clock';
import { config } from './config';
import type { InputType, LocalDate, PairObservation, PairRecord } from './types';

/**
 * מנוע השליטה והחזרה המרווחת (סעיפים 5.7–5.9).
 * הכול פונקציות טהורות על עותק של רשומת הזוג.
 */

/** האם התצפית היא הזדמנות עצמאית: כפל ישיר, התוצאה חסרה, מענה פתוח, בלי עזרה לפני ניסיון ובלי דילוג. */
export function isIndependentOpportunity(o: Pick<PairObservation, 'direct' | 'responseKind' | 'helpBeforeAttempt' | 'skipped'>): boolean {
  return o.direct && o.responseKind === 'open' && !o.helpBeforeAttempt && !o.skipped;
}

/** הצלחה עצמאית: הזדמנות עצמאית + נכון בניסיון הראשון + בלי רמז/ציור/חשיפה בשאלה. */
export function isIndependentSuccess(o: Pick<PairObservation, 'direct' | 'responseKind' | 'helpBeforeAttempt' | 'skipped' | 'firstCorrect' | 'help'>): boolean {
  return isIndependentOpportunity(o) && o.firstCorrect && o.help === 'none';
}

export function isDue(pair: Pick<PairRecord, 'nextReviewLocalDate'>, today: LocalDate): boolean {
  return pair.nextReviewLocalDate !== null && diffDays(pair.nextReviewLocalDate, today) >= 0;
}

export function overdueDays(pair: Pick<PairRecord, 'nextReviewLocalDate'>, today: LocalDate): number {
  return pair.nextReviewLocalDate === null ? -Infinity : diffDays(pair.nextReviewLocalDate, today);
}

const minDate = (a: LocalDate | null, b: LocalDate): LocalDate => (a === null || diffDays(b, a) > 0 ? b : a);

function windowObs(p: PairRecord): PairObservation[] {
  return p.observations.slice(p.evaluationWindowStart).filter((o) => o.independentOpportunity);
}

/** learning → independent: לפחות 2 הצלחות עצמאיות בסבבים שונים (בחלון ההערכה). */
function meetsIndependent(obs: PairObservation[]): boolean {
  const sessions = new Set(obs.filter((o) => o.independentSuccess).map((o) => o.sessionId));
  return sessions.size >= config.mastery.independentMinSuccesses;
}

/** independent → stable (סעיף 5.7). */
export function meetsStable(p: PairRecord): boolean {
  const opp = windowObs(p);
  const m = config.mastery;
  const last = opp.slice(-m.stableWindow);
  if (last.length < m.stableMinOpportunities) return false;
  const successes = last.filter((o) => o.independentSuccess);
  if (last.length === m.stableMinOpportunities ? successes.length < m.stableMinOpportunities : successes.length < m.stableMinSuccessesInWindow) return false;
  const days = new Set(successes.map((o) => o.date));
  if (days.size < m.stableMinLocalDays) return false;
  const lastOpp = last[last.length - 1]!;
  if (!lastOpp.independentSuccess || !lastOpp.dueReview) return false;
  // ההצלחה האחרונה לפחות יום אחרי ההצלחה הקודמת
  const prev = successes[successes.length - 2];
  if (!prev || diffDays(prev.date, lastOpp.date) < 1) return false;
  // זוג לא ריבועי: שני סדרי הגורמים נפתרו (במצטבר)
  if (p.a !== p.b) {
    const all = p.observations.filter((o) => o.independentSuccess);
    const orders = new Set(all.map((o) => `${o.displayA}x${o.displayB}`));
    if (!orders.has(`${p.a}x${p.b}`) || !orders.has(`${p.b}x${p.a}`)) return false;
  }
  return true;
}

/** כמה טעויות עצמאיות רצופות בסוף החלון */
function trailingErrors(p: PairRecord): number {
  const opp = windowObs(p);
  let n = 0;
  for (let i = opp.length - 1; i >= 0 && !opp[i]!.independentSuccess; i--) n++;
  return n;
}

export interface RecordContext {
  today: LocalDate;
  motorBaselineMs: Record<InputType, number | null>;
}

export interface RecordResult {
  pair: PairRecord;
  promoted: 'independent' | 'stable' | null;
  demoted: boolean;
  newRefresh: boolean;
  /** האם הייתה חזרה שהגיע זמנה (החוב טופל) */
  handledDue: boolean;
}

/** חישוב זמן שליפה: משך פעיל פחות זמן ההקלדה המוטורי (לא פחות מאפס). */
export function retrievalMs(activeMs: number, inputType: InputType, baseline: Record<InputType, number | null>): number {
  return Math.max(0, activeMs - (baseline[inputType] ?? 0));
}

function median(xs: number[]): number {
  const s = [...xs].sort((x, y) => x - y);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

/** שליפה מהירה (להורים בלבד): חציון זמן השליפה של 3 ההצלחות האחרונות בעלות מדידה תקפה < quickRecallMs. */
export function computeQuickRecall(p: PairRecord, baseline: Record<InputType, number | null>): boolean {
  const succ = p.observations.filter((o) => o.independentSuccess && o.timingValid && o.activeMs !== null).slice(-config.quickRecallSamples);
  if (succ.length < config.quickRecallSamples) return false;
  return median(succ.map((o) => retrievalMs(o.activeMs!, o.inputType, baseline))) < config.quickRecallMs;
}

/**
 * רישום ניסיון כפל בזוג. מחזיר רשומה חדשה (לא משנה את הקלט).
 * observation.independentOpportunity / independentSuccess / dueReview מחושבים כאן.
 */
export function recordMultiplicationAttempt(pairIn: PairRecord, obsIn: Omit<PairObservation, 'independentOpportunity' | 'independentSuccess' | 'dueReview'>, ctx: RecordContext): RecordResult {
  const p: PairRecord = structuredClone(pairIn);
  const today = ctx.today;
  const due = isDue(p, today);
  const obs: PairObservation = { ...obsIn, dueReview: due, independentOpportunity: isIndependentOpportunity(obsIn), independentSuccess: isIndependentSuccess(obsIn) };
  if (p.observations.some((o) => o.questionId === obs.questionId)) return { pair: pairIn, promoted: null, demoted: false, newRefresh: false, handledDue: false };
  p.observations.push(obs);
  p.lastPracticedDate = today;
  if (p.masteryState === 'unseen') p.masteryState = 'learning';
  const tomorrow = addDays(today, 1);
  let promoted: RecordResult['promoted'] = null;
  let demoted = false;
  let newRefresh = false;

  // זמנים: רק הצלחה עצמאית עם מדידה תקפה
  if (obs.independentSuccess && obs.timingValid && obs.activeMs !== null) {
    const list = p.recentValidTimesMs[obs.inputType];
    list.push(obs.activeMs);
    if (list.length > config.recentTimesPerInput) list.splice(0, list.length - config.recentTimesPerInput);
  }

  /* ---------- חזרה מרווחת (5.8) ---------- */
  const helped = obs.help !== 'none' || obs.helpBeforeAttempt;
  if (obs.independentSuccess) {
    p.lastIndependentSuccess = today;
    if (p.legacyVerifiedPending) p.legacyVerifiedPending = false;
    if (p.nextReviewLocalDate === null) {
      p.nextReviewLocalDate = tomorrow; // הצלחה ראשונה מתזמנת למחר
      p.reviewStep = 0;
    } else if (due && p.lastReviewAdvanceDate !== today) {
      // שלב מתקדם רק בהצלחה עצמאית בחזרה שהגיע זמנה, לכל היותר פעם ביום
      p.reviewStep = Math.min(p.reviewStep + 1, config.reviewIntervalsDays.length - 1);
      p.nextReviewLocalDate = addDays(today, config.reviewIntervalsDays[p.reviewStep]!);
      p.lastReviewAdvanceDate = today;
    }
    // תרגול מוקדם (לא due) לעולם לא דוחה חזרה עתידית – לא משנים
  } else if (obs.skipped || helped || !obs.firstCorrect) {
    // טעות, עזרה או דילוג: חזרה מחר, בלי לדחות חוב שכבר קיים
    if (due) {
      p.reviewStep = 0; // חזרה שהגיע זמנה ונכשלה – מתחילים שוב במרווח של יום
      p.nextReviewLocalDate = tomorrow;
    } else {
      p.nextReviewLocalDate = minDate(p.nextReviewLocalDate, tomorrow);
      if (!obs.firstCorrect && obs.independentOpportunity) p.reviewStep = 0;
    }
  }

  /* ---------- מצבי שליטה (5.7) ---------- */
  if (obs.independentOpportunity) {
    if (obs.independentSuccess) {
      if (p.needsRefresh && due) p.needsRefresh = false;
      if (p.masteryState === 'learning' && meetsIndependent(windowObs(p))) {
        p.masteryState = 'independent';
        p.lastPromotionDate = today;
        promoted = 'independent';
      }
      if (p.masteryState === 'independent' && meetsStable(p)) {
        p.masteryState = 'stable';
        p.lastPromotionDate = today;
        p.needsRefresh = false;
        promoted = 'stable';
      }
    } else {
      const errs = trailingErrors(p);
      if ((p.masteryState === 'independent' || p.masteryState === 'stable') && errs >= config.mastery.demoteAfterConsecutiveErrors) {
        // 2 טעויות עצמאיות רצופות: חזרה ללמידה וחלון הערכה חדש, בלי למחוק היסטוריה
        p.masteryState = 'learning';
        p.evaluationWindowStart = p.observations.length;
        p.needsRefresh = false;
        demoted = true;
      } else if (p.masteryState === 'stable') {
        // טעות אחת ב־stable: נשאר stable, מסומן לרענון, החזרה מוקדמת למחר
        p.needsRefresh = true;
        p.nextReviewLocalDate = minDate(p.nextReviewLocalDate, tomorrow);
        newRefresh = true;
      }
    }
  }
  p.quickRecall = computeQuickRecall(p, ctx.motorBaselineMs);
  return { pair: p, promoted, demoted, newRefresh, handledDue: due };
}

/** מסלול חילוק נפרד: אותם כללי learning → independent, בלי השפעה על מצב הכפל. */
export function recordDivisionAttempt(pairIn: PairRecord, obsIn: Omit<PairObservation, 'independentOpportunity' | 'independentSuccess' | 'dueReview'>): PairRecord {
  const p: PairRecord = structuredClone(pairIn);
  if (p.divisionObservations.some((o) => o.questionId === obsIn.questionId)) return pairIn;
  const opp = obsIn.responseKind === 'open' && !obsIn.helpBeforeAttempt && !obsIn.skipped;
  const obs: PairObservation = { ...obsIn, dueReview: false, independentOpportunity: opp, independentSuccess: opp && obsIn.firstCorrect && obsIn.help === 'none' };
  p.divisionObservations.push(obs);
  if (p.divisionState === 'unseen') p.divisionState = 'learning';
  if (p.divisionState === 'learning') {
    const sessions = new Set(p.divisionObservations.filter((o) => o.independentSuccess).map((o) => o.sessionId));
    if (sessions.size >= config.mastery.independentMinSuccesses) p.divisionState = 'independent';
  }
  return p;
}

/** חציון זמני תגובה למבוגר: עד 5 הצלחות עצמאיות תקפות לכל סוג קלט, מוצג רק כשיש לפחות 3. */
export function responseMedian(pairs: PairRecord[], inputType: InputType): number | null {
  const times = pairs
    .flatMap((p) => p.observations)
    .filter((o) => o.independentSuccess && o.timingValid && o.activeMs !== null && o.inputType === inputType)
    .sort((x, y) => x.at - y.at)
    .slice(-config.timingSamples.max)
    .map((o) => o.activeMs!);
  return times.length >= config.timingSamples.min ? median(times) : null;
}

/** קבוצות זמן קבועות: t≤3, 3<t≤10, 10<t≤20, t>20 שניות */
export function timeBucket(ms: number): 0 | 1 | 2 | 3 {
  const [b1, b2, b3] = config.timeBucketsSec;
  const s = ms / 1000;
  if (s <= b1!) return 0;
  if (s <= b2!) return 1;
  if (s <= b3!) return 2;
  return 3;
}

/** כיול הקלדה: חציון של הדגימות */
export function motorBaselineFrom(samplesMs: number[]): number {
  if (samplesMs.length === 0) throw new Error('no samples');
  return median(samplesMs);
}

export function needsMotorCalibration(lastDate: LocalDate | null, today: LocalDate): boolean {
  return lastDate === null || diffDays(lastDate, today) >= config.motorCalibration.everyDays;
}

/** אתגר שליפה: האם נענה בזמן (אחרי הפחתת זמן ההקלדה). יעד בדיוק – בזמן. */
export function withinRetrievalTarget(activeMs: number, inputType: InputType, baseline: Record<InputType, number | null>, targetMs: number): boolean {
  return retrievalMs(activeMs, inputType, baseline) <= targetMs;
}

export { median };
