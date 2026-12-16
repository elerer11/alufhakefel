import { config } from './config';
import { diagnoseAnswer, type Diagnosis } from './diagnosis';
import { FACTS, getFact } from './facts';
import { recordDivisionAttempt, recordMultiplicationAttempt, withinRetrievalTarget } from './pedagogicalEngine';
import { scheduleInSessionRecall, type BuiltSession } from './sessionService';
import { earnTicket, normalizeTickets, sessionEarnsTicket } from './breakTickets';
import { addXp, pointsForQuestion, type Milestone } from './scoring';
import { countPracticeDay, hasThreeDayStreak, isMultiplier8Master, isWeekMemory, completeFamilies, unlockAchievement, type AchievementId } from './achievements';
import type { Rng } from './rng';
import type { ActiveSession, AssessmentRecord, DailyHistoryEntry, HelpKind, InputType, LocalDate, PairKey, ProfileEnvelope, QuestionOutcome, SessionMode } from './types';

/**
 * ריצת סבב על מעטפת הפרופיל (משנה את המעטפה שהועברה – לקרוא מתוך repo.update).
 * כל אירוע מזוהה לפי sessionId + questionId, כך שהפעלה חוזרת (רענון) לא נרשמת פעמיים.
 */
export interface RuntimeCtx {
  now: number;
  today: LocalDate;
  rng: Rng;
  /** כותרות ההישגים מקובץ התוכן */
  achievementTitle: (id: AchievementId) => string;
}

export const isAssessment = (m: SessionMode) => m === 'ASSESSMENT_FULL' || m === 'ASSESSMENT_PARTIAL';
export const isTrainingMode = (m: SessionMode) => !isAssessment(m) && m !== 'INTRO';

export function startSession(env: ProfileEnvelope, built: BuiltSession, ctx: Pick<RuntimeCtx, 'now' | 'today'>): ActiveSession {
  const s: ActiveSession = {
    sessionId: built.sessionId,
    mode: built.mode,
    startedAt: ctx.now,
    date: ctx.today,
    questions: built.questions,
    index: 0,
    outcomes: [],
    xpEarned: 0,
    currentRevealed: false,
    currentSubmitted: false,
    consecutiveDifficulties: 0,
    meta: { noRecallLoop: built.noRecallLoop, targets: built.targets ?? null },
  };
  // השליפות שנדחו לסבב הזה מוסרות מהתור (הן כבר בסבב)
  const inSession = new Set(built.questions.filter((q) => q.reason === 'recall_after_difficulty').map((q) => q.pairKey));
  env.profile.pendingNextSessionRecalls = env.profile.pendingNextSessionRecalls.filter((k) => !inSession.has(k));
  env.profile.activeSession = s;
  return s;
}

export interface AnswerInput {
  questionId: string;
  firstAnswer: number | null;
  /** תשובות נוספות אחרי טעות (תיקון) */
  correctedAnswers: number[];
  help: HelpKind;
  helpBeforeAttempt: boolean;
  skipped: boolean;
  /** התשובה הוצגה לילד באותה שאלה */
  revealed: boolean;
  activeMs: number | null;
  timingValid: boolean;
  inputType: InputType;
}

export interface AnswerEvents {
  duplicate: boolean;
  /** במבדק: null – הנקודות והנכונות מוצגות רק בסיכום */
  points: number | null;
  firstCorrect: boolean | null;
  diagnosis: Diagnosis | null;
  celebrations: Milestone[];
  achievements: AchievementId[];
  promoted: 'independent' | 'stable' | null;
  recallScheduled: boolean;
  recallDeferred: boolean;
  /** אחרי שני קשיים רצופים – להציג דוגמה פתורה ותרגיל עוגן */
  needsConfidenceBoost: boolean;
  goldChain: boolean;
  /** אתגר שליפה: האם נענה נכון בתוך יעד הזמן (null כשהיעד כבוי או במצב אחר) */
  withinTarget: boolean | null;
}

function todayEntry(env: ProfileEnvelope, today: LocalDate): DailyHistoryEntry {
  const h = env.profile.dailyHistory;
  let e = h.find((x) => x.date === today);
  if (!e) {
    e = { date: today, stableCount: 0, totalXp: 0, masteryByMultiplier: {}, sessions: 0, questions: 0, firstTryCorrect: 0, accuracyByMode: {} };
    h.push(e);
    h.sort((x, y) => (x.date < y.date ? -1 : 1));
    if (h.length > config.dailyHistoryMax) h.splice(0, h.length - config.dailyHistoryMax);
  }
  return e;
}

export function refreshDailySnapshot(env: ProfileEnvelope, today: LocalDate) {
  const e = todayEntry(env, today);
  e.totalXp = env.profile.totalXp;
  e.stableCount = FACTS.filter((f) => env.pairs[f.key]!.masteryState === 'stable').length;
  for (let m = config.factorMin; m <= config.factorMax; m++) {
    e.masteryByMultiplier[m] = FACTS.filter((f) => (f.a === m || f.b === m) && env.pairs[f.key]!.masteryState === 'stable').length;
  }
}

export function answerQuestion(env: ProfileEnvelope, input: AnswerInput, ctx: RuntimeCtx): AnswerEvents {
  const s = env.profile.activeSession;
  const ev: AnswerEvents = { duplicate: false, points: 0, firstCorrect: false, diagnosis: null, celebrations: [], achievements: [], promoted: null, recallScheduled: false, recallDeferred: false, needsConfidenceBoost: false, goldChain: false, withinTarget: null };
  if (!s) throw new Error('no active session');
  if (s.outcomes.some((o) => o.questionId === input.questionId)) return { ...ev, duplicate: true };
  const qIndex = s.questions.findIndex((q) => q.questionId === input.questionId);
  if (qIndex < 0) throw new Error('unknown question');
  const q = s.questions[qIndex]!;
  const assessment = isAssessment(s.mode);
  const firstCorrect = !input.skipped && input.firstAnswer === q.answer;
  const finalCorrect = firstCorrect || input.correctedAnswers.includes(q.answer);
  const help: HelpKind = input.revealed ? 'reveal' : input.help;
  ev.firstCorrect = firstCorrect;
  if (!firstCorrect && !input.skipped && input.firstAnswer !== null && q.kind === 'multiply') ev.diagnosis = diagnoseAnswer(q.displayA, q.displayB, input.firstAnswer);

  const pair = env.pairs[q.pairKey]!;
  const prevPractice = pair.lastPracticedDate;
  const prevOpp = [...pair.observations].reverse().find((o) => o.independentOpportunity);
  const obsBase = {
    questionId: q.questionId,
    sessionId: s.sessionId,
    mode: s.mode,
    date: ctx.today,
    at: ctx.now,
    displayA: q.displayA,
    displayB: q.displayB,
    firstCorrect,
    firstAnswer: input.skipped ? null : input.firstAnswer,
    help,
    helpBeforeAttempt: input.helpBeforeAttempt,
    skipped: input.skipped,
    inputType: input.inputType,
    responseKind: q.responseKind,
    direct: q.kind === 'multiply' && q.representation === 'standard',
    activeMs: input.activeMs,
    timingValid: input.timingValid && !input.revealed,
  };
  let independentSuccess = false;
  // אתגר שליפה – בלי השפעה על שליטה: לא נרשמת תצפית לזוג
  const affectsMastery = s.mode !== 'RETRIEVAL_CHALLENGE';
  if (affectsMastery && q.kind === 'divide') {
    env.pairs[q.pairKey] = recordDivisionAttempt(pair, { ...obsBase, direct: false });
  } else if (affectsMastery) {
    const r = recordMultiplicationAttempt(pair, obsBase, { today: ctx.today, motorBaselineMs: env.profile.motorBaselineMs });
    env.pairs[q.pairKey] = r.pair;
    ev.promoted = r.promoted;
    independentSuccess = r.pair.observations[r.pair.observations.length - 1]?.independentSuccess ?? false;
  }

  // נקודות
  const points = pointsForQuestion({ firstCorrect, finalCorrect, help, helpBeforeAttempt: input.helpBeforeAttempt, skipped: input.skipped, revealed: input.revealed, mode: s.mode === 'INTRO' ? 'intro' : assessment ? 'assessment' : 'training' });
  ev.points = points;
  s.xpEarned += points;
  ev.celebrations = addXp(env.profile, points).celebrations;

  const outcome: QuestionOutcome = {
    questionId: q.questionId,
    firstAnswer: obsBase.firstAnswer,
    correctedAnswers: input.correctedAnswers,
    help,
    helpBeforeAttempt: input.helpBeforeAttempt,
    skipped: input.skipped,
    finalCorrect,
    independentCorrect: firstCorrect && help === 'none' && !input.helpBeforeAttempt,
    activeMs: input.activeMs,
    timingValid: obsBase.timingValid,
    inputType: input.inputType,
    pointsAwarded: points,
    submitted: true,
  };
  s.outcomes.push(outcome);
  const targetMs = env.profile.preferences.retrievalChallengeTargetMs;
  if (s.mode === 'RETRIEVAL_CHALLENGE' && targetMs !== null) {
    ev.withinTarget = outcome.independentCorrect && outcome.timingValid && input.activeMs !== null && withinRetrievalTarget(input.activeMs, input.inputType, env.profile.motorBaselineMs, targetMs);
  }

  // קשיים רצופים ושרשרת זהב
  const difficulty = !outcome.independentCorrect;
  if (difficulty) s.consecutiveDifficulties += 1;
  else {
    if (s.consecutiveDifficulties >= 2) {
      if (unlockAchievement(env.profile, 'comeback_after_difficulty', ctx.achievementTitle('comeback_after_difficulty'), ctx.now)) ev.achievements.push('comeback_after_difficulty');
    }
    s.consecutiveDifficulties = 0;
  }
  ev.needsConfidenceBoost = !assessment && s.consecutiveDifficulties === 2;
  const tail = s.outcomes.slice(-config.goldChainAfter);
  ev.goldChain = !assessment && tail.length === config.goldChainAfter && tail.every((o) => o.independentCorrect) && (s.outcomes.length === config.goldChainAfter || !s.outcomes[s.outcomes.length - config.goldChainAfter - 1]!.independentCorrect);

  // שליפה חוזרת אחרי טעות (לא במבדק, לא בזוג יחיד, לא בשאלת שליפה חוזרת עצמה)
  if (!assessment && (!firstCorrect || help === 'reveal') && q.kind === 'multiply' && !s.meta.noRecallLoop && !q.isRecall && s.mode !== 'INTRO') {
    const r = scheduleInSessionRecall(s.questions, qIndex, env.pairs[q.pairKey]!, ctx.rng);
    if (r.deferred) {
      if (!env.profile.pendingNextSessionRecalls.includes(q.pairKey)) env.profile.pendingNextSessionRecalls.push(q.pairKey);
      ev.recallDeferred = true;
    } else {
      s.questions = r.questions;
      ev.recallScheduled = true;
    }
  }

  // הישגים
  const add = (id: AchievementId) => {
    if (unlockAchievement(env.profile, id, ctx.achievementTitle(id), ctx.now)) ev.achievements.push(id);
  };
  if (independentSuccess && prevOpp && !prevOpp.independentSuccess) add('recovery');
  if (isWeekMemory(prevPractice, ctx.today, independentSuccess)) add('week_memory');
  if (isMultiplier8Master(env.pairs)) add('multiplier_8_master');
  if (completeFamilies(env.pairs) >= 5) add('family_builder');

  // היסטוריה יומית
  const e = todayEntry(env, ctx.today);
  e.questions += 1;
  if (outcome.independentCorrect) e.firstTryCorrect += 1;
  const acc = (e.accuracyByMode[s.mode] ??= { asked: 0, correct: 0 });
  acc.asked += 1;
  if (firstCorrect) acc.correct += 1;
  refreshDailySnapshot(env, ctx.today);

  s.index = Math.min(qIndex + 1, s.questions.length);
  s.currentRevealed = false;
  s.currentSubmitted = false;
  if (assessment) {
    // במבדק לא חושפים נכונות לפני הסוף
    ev.firstCorrect = null;
    ev.points = null;
    ev.diagnosis = null;
  }
  return ev;
}

export interface FinishEvents {
  completed: boolean;
  ticketEarned: boolean;
  achievements: AchievementId[];
  gift: ReturnType<typeof countPracticeDay>['gift'];
  personalBest: boolean;
  assessment: AssessmentRecord | null;
  xpEarned: number;
  outcomes: QuestionOutcome[];
  suggestStop: boolean;
  /** אתגר שליפה: כמה נענו נכון בתוך יעד הזמן (null כשהיעד כבוי או במצב אחר) */
  retrieval: { inTime: number; total: number; targetMs: number; best: boolean } | null;
}

/**
 * סיום סבב. completed=false ב״לסיים בלי להשלים״: התשובות שנרשמו נשמרות, אין בונוס סיום ואין כרטיס.
 */
export function finishSession(env: ProfileEnvelope, ctx: RuntimeCtx, opts: { completed: boolean }): FinishEvents {
  const s = env.profile.activeSession;
  if (!s) throw new Error('no active session');
  const p = env.profile;
  const ev: FinishEvents = { completed: opts.completed, ticketEarned: false, achievements: [], gift: null, personalBest: false, assessment: null, xpEarned: s.xpEarned, outcomes: s.outcomes, suggestStop: false, retrieval: null };
  const add = (id: AchievementId) => {
    if (unlockAchievement(p, id, ctx.achievementTitle(id), ctx.now)) ev.achievements.push(id);
  };
  // תשובות שנדחו כשליפה לסבב הבא נשמרות גם ביציאה מוקדמת
  if (opts.completed) {
    p.sessionsCompleted += 1;
    p.sessionsToday = p.sessionsToday.date === ctx.today ? { date: ctx.today, count: p.sessionsToday.count + 1 } : { date: ctx.today, count: 1 };
    ev.suggestStop = p.preferences.stopSuggestion && p.sessionsToday.count >= config.dailySessionsSuggestion;
    todayEntry(env, ctx.today).sessions += 1;
    if (sessionEarnsTicket(s.mode, s.questions.length)) {
      const r = earnTicket(p.breakTickets, ctx.today, p.preferences.maxBreakTicketsPerDay);
      p.breakTickets = r.tickets;
      ev.ticketEarned = r.earned;
    }
    if (isTrainingMode(s.mode)) add('first_training');
    const independent = s.outcomes.filter((o) => o.independentCorrect).length;
    if (isAssessment(s.mode)) {
      const type = s.mode === 'ASSESSMENT_FULL' ? 'full' : 'partial';
      const rec: AssessmentRecord = {
        assessmentId: s.sessionId,
        type,
        length: s.questions.length,
        date: ctx.today,
        at: ctx.now,
        correct: s.outcomes.filter((o) => !o.skipped && o.firstAnswer !== null && s.questions.find((q) => q.questionId === o.questionId)!.answer === o.firstAnswer).length,
        answers: s.questions.map((q) => {
          const o = s.outcomes.find((x) => x.questionId === q.questionId);
          const answer = o && !o.skipped ? o.firstAnswer : null;
          return { pairKey: q.pairKey, displayA: q.displayA, displayB: q.displayB, answer, correct: answer === q.answer, skipped: !o || o.skipped };
        }),
      };
      ev.assessment = rec;
      const others = p.assessmentHistory.filter((a) => a.type !== type);
      const same = [rec, ...p.assessmentHistory.filter((a) => a.type === type).sort((x, y) => y.at - x.at)].slice(0, config.assessmentHistoryPerType);
      p.assessmentHistory = [...others, ...same];
      p.previousTestErrors = rec.answers.filter((a) => !a.correct && !a.skipped).map((a) => a.pairKey);
      const key = `${type}:${rec.length}`;
      const prev = p.assessmentBests[key];
      if (prev !== undefined && rec.correct > prev) {
        ev.personalBest = true;
        add('personal_best');
      }
      if (prev === undefined || rec.correct > prev) p.assessmentBests[key] = rec.correct;
    } else {
      // שיא לפי סוג ואורך – סבב קצר לא דורס שיא של סבב מלא
      const key = `${s.mode}:${s.questions.length}`;
      const prev = p.bestTrainingScore[key];
      if (prev !== undefined && independent > prev) {
        ev.personalBest = true;
        add('personal_best');
      }
      if (prev === undefined || independent > prev) p.bestTrainingScore[key] = independent;
      const targetMs = p.preferences.retrievalChallengeTargetMs;
      if (s.mode === 'RETRIEVAL_CHALLENGE' && targetMs !== null) {
        const inTime = s.outcomes.filter((o) => o.independentCorrect && o.timingValid && o.activeMs !== null && withinRetrievalTarget(o.activeMs, o.inputType, p.motorBaselineMs, targetMs)).length;
        // שיא זמן נפרד, לפי אורך ויעד
        const tKey = `RETRIEVAL_TIME:${s.questions.length}:${targetMs}`;
        const prevT = p.bestTrainingScore[tKey];
        const best = prevT !== undefined && inTime > prevT;
        if (prevT === undefined || inTime > prevT) p.bestTrainingScore[tKey] = inTime;
        ev.retrieval = { inTime, total: s.questions.length, targetMs, best };
      }
    }
    const day = countPracticeDay(p, ctx.today, ctx.rng);
    ev.gift = day.gift;
    if (hasThreeDayStreak(p.practiceDates)) add('streak_3');
  }
  p.breakTickets = normalizeTickets(p.breakTickets, ctx.today);
  p.activeSession = null;
  refreshDailySnapshot(env, ctx.today);
  return ev;
}

/** אחרי רענון: שאלה שכבר נחשפה מאבדת את תקפות הזמן שלה */
export function markRevealedAfterReload(env: ProfileEnvelope): void {
  const s = env.profile.activeSession;
  if (s) s.currentRevealed = true;
}

export function factorOfPair(k: PairKey): [number, number] {
  const f = getFact(k);
  return [f.a, f.b];
}

/**
 * אחרי שני קשיים רצופים: מחליפים את השאלה הבאה (אם אינה חזרה שהגיע זמנה או שליפה חוזרת)
 * בתרגיל עוגן מוכר מרמה א׳, כדי להחזיר ביטחון. מחזיר את הזוג שנבחר, או null.
 */
export function insertAnchorQuestion(env: ProfileEnvelope, rng: Rng): PairKey | null {
  const s = env.profile.activeSession;
  if (!s || s.index >= s.questions.length) return null;
  const next = s.questions[s.index]!;
  if (next.isRecall || next.reason === 'due_review' || next.reason === 'recall_after_difficulty') return null;
  const used = new Set(s.questions.map((q) => q.pairKey));
  const tier1 = FACTS.filter((f) => f.tier === 1 && !used.has(f.key));
  const knownFirst = tier1.filter((f) => ['independent', 'stable'].includes(env.pairs[f.key]!.masteryState));
  const pick = (knownFirst.length ? knownFirst : tier1).filter((f) => f.a !== 10 || f.b <= 5);
  if (!pick.length) return null;
  const f = rng.pick(pick);
  const [x, y] = rng.next() < 0.5 ? [f.a, f.b] : [f.b, f.a];
  s.questions[s.index] = { ...next, pairKey: f.key, displayA: x, displayB: y, kind: 'multiply', answer: x * y, reason: 'confidence', showPreDemo: false, representation: 'standard', responseKind: 'open', isRecall: false, dueReview: false };
  return f.key;
}
