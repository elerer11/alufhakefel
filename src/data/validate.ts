import { config } from '../domain/config';
import { isValidLocalDate } from '../domain/clock';
import { FACTS, isPairKey } from '../domain/facts';
import type {
  AccessoryId,
  Achievement,
  AssessmentRecord,
  DailyHistoryEntry,
  InputType,
  KifliStage,
  LabEntry,
  PairKey,
  PairObservation,
  PairRecord,
  Preferences,
  ProfileEnvelope,
  ThemeId,
  UserProfile,
} from '../domain/types';
import { createDefaultProfile, createPairRecord, defaultPreferences, SCHEMA_VERSION } from './defaults';

/**
 * אימות ונרמול נתונים שמגיעים מבחוץ (ייבוא, מיגרציה, טעינה).
 * strict – כל שדה קיים ולא תקין הוא שגיאה (ייבוא נדחה).
 * lenient – שדה חסר או לא תקין מקבל ברירת מחדל, והשגיאה נרשמת (מיגרציה).
 */
export type Mode = 'strict' | 'lenient';

export const THEMES: readonly ThemeId[] = ['default_bootcamp', 'sci_fi', 'fantasy', 'sports'];
export const ACCESSORIES: readonly AccessoryId[] = ['birthday_hat', 'wisdom_glasses', 'sword_badge', 'gold_crown', 'magic_wings'];
const MASTERY = ['unseen', 'learning', 'independent', 'stable'] as const;
const DIVISION = ['unseen', 'learning', 'independent'] as const;
const INPUTS: readonly InputType[] = ['numpad', 'keyboard'];
const MAX_XP = 10_000_000;
const MAX_STR = 200;
const MAX_LIST = 5000;

class Ctx {
  errors: string[] = [];
  constructor(public mode: Mode) {}
  fail(path: string, msg: string) {
    this.errors.push(`${path}: ${msg}`);
  }
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isInt = (v: unknown, min: number, max: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;
const isNum = (v: unknown, min: number, max: number): v is number => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;
const isStr = (v: unknown, max = MAX_STR): v is string => typeof v === 'string' && v.length <= max;

function field<T>(ctx: Ctx, raw: Record<string, unknown>, key: string, path: string, ok: (v: unknown) => v is T, fallback: T): T {
  if (!(key in raw) || raw[key] === undefined) return fallback;
  const v = raw[key];
  if (ok(v)) return v;
  ctx.fail(`${path}.${key}`, 'ערך לא תקין');
  return fallback;
}

function arrayOf<T>(ctx: Ctx, raw: unknown, path: string, item: (v: unknown, p: string) => T | null, max = MAX_LIST): T[] {
  if (raw === undefined) return [];
  if (!Array.isArray(raw) || raw.length > max) {
    ctx.fail(path, 'רשימה לא תקינה');
    return [];
  }
  const out: T[] = [];
  raw.forEach((v, i) => {
    const r = item(v, `${path}[${i}]`);
    if (r !== null) out.push(r);
  });
  return out;
}

const nullableDate = (v: unknown): v is string | null => v === null || isValidLocalDate(v);
const isBool = (v: unknown): v is boolean => typeof v === 'boolean';
const isNullableBool = (v: unknown): v is boolean | null => v === null || typeof v === 'boolean';

function decompositionsRecord(ctx: Ctx, raw: unknown, path: string): Record<string, string[]> {
  if (raw === undefined || raw === null) return {};
  if (!isObj(raw)) {
    ctx.fail(path, 'אובייקט לא תקין');
    return {};
  }
  const out: Record<string, string[]> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (!isStr(k, 40) || !Array.isArray(v) || !v.every((x) => isStr(x, 60))) {
      ctx.fail(`${path}.${k}`, 'ערך לא תקין');
      continue;
    }
    out[k] = [...new Set(v as string[])].slice(0, 50);
  }
  return out;
}

function labProgressRecord(ctx: Ctx, raw: unknown, path: string): Record<string, LabEntry> {
  if (raw === undefined || raw === null) return {};
  if (!isObj(raw)) {
    ctx.fail(path, 'אובייקט לא תקין');
    return {};
  }
  const out: Record<string, LabEntry> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (!isStr(k, 40) || !isObj(v) || !isInt(v.completions, 0, 1e5) || !isValidLocalDate(v.lastDate) || !nullableDate(v.nextReview ?? null) || !isInt(v.reviewStep ?? 0, 0, config.reviewIntervalsDays.length)) {
      ctx.fail(`${path}.${k}`, 'ערך לא תקין');
      continue;
    }
    out[k] = {
      completions: v.completions,
      lastDate: v.lastDate,
      nextReview: (v.nextReview as string | null | undefined) ?? null,
      reviewStep: (v.reviewStep as number | undefined) ?? 0,
      choice: isStr(v.choice, 40) ? v.choice : null,
    };
  }
  return out;
}

function numberRecord(ctx: Ctx, raw: unknown, path: string, max: number): Record<string, number> {
  if (raw === undefined) return {};
  if (!isObj(raw)) {
    ctx.fail(path, 'אובייקט לא תקין');
    return {};
  }
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (!isStr(k, 100)) continue;
    if (isNum(v, -max, max)) out[k] = v;
    else ctx.fail(`${path}.${k}`, 'מספר לא תקין');
  }
  return out;
}

function validateObservation(ctx: Ctx, v: unknown, p: string): PairObservation | null {
  if (!isObj(v)) {
    ctx.fail(p, 'תצפית לא תקינה');
    return null;
  }
  const req = (cond: boolean, name: string) => {
    if (!cond) ctx.fail(`${p}.${name}`, 'ערך לא תקין');
    return cond;
  };
  const ok =
    req(isStr(v.questionId), 'questionId') &&
    req(isStr(v.sessionId), 'sessionId') &&
    req(isStr(v.mode, 40), 'mode') &&
    req(isValidLocalDate(v.date), 'date') &&
    req(isNum(v.at, 0, 1e15), 'at') &&
    req(isInt(v.displayA, 0, 10), 'displayA') &&
    req(isInt(v.displayB, 0, 10), 'displayB') &&
    req(isBool(v.firstCorrect), 'firstCorrect') &&
    req(v.firstAnswer === null || isInt(v.firstAnswer, 0, 999), 'firstAnswer') &&
    req(['none', 'hint', 'drawing', 'reveal', 'demo'].includes(v.help as string), 'help') &&
    req(isBool(v.helpBeforeAttempt), 'helpBeforeAttempt') &&
    req(isBool(v.skipped), 'skipped') &&
    req(INPUTS.includes(v.inputType as InputType), 'inputType') &&
    req(['open', 'choice', 'build', 'identify_multiples', 'motor'].includes(v.responseKind as string), 'responseKind') &&
    req(isBool(v.direct), 'direct') &&
    req(isBool(v.dueReview), 'dueReview') &&
    req(isBool(v.independentOpportunity), 'independentOpportunity') &&
    req(isBool(v.independentSuccess), 'independentSuccess') &&
    req(v.activeMs === null || isNum(v.activeMs, 0, 1e9), 'activeMs') &&
    req(isBool(v.timingValid), 'timingValid');
  return ok ? (v as unknown as PairObservation) : null;
}

function validatePair(ctx: Ctx, key: PairKey, raw: unknown, path: string): PairRecord {
  const base = createPairRecord(key);
  if (raw === undefined) return base;
  if (!isObj(raw)) {
    ctx.fail(path, 'רשומת זוג לא תקינה');
    return base;
  }
  const times = isObj(raw.recentValidTimesMs) ? raw.recentValidTimesMs : {};
  const recentValidTimesMs = { numpad: [] as number[], keyboard: [] as number[] };
  for (const it of INPUTS) {
    recentValidTimesMs[it] = arrayOf(ctx, times[it], `${path}.recentValidTimesMs.${it}`, (v, p) => (isNum(v, 0, 1e7) ? v : (ctx.fail(p, 'זמן לא תקין'), null)), config.recentTimesPerInput * 4).slice(-config.recentTimesPerInput);
  }
  const observations = arrayOf(ctx, raw.observations, `${path}.observations`, (v, p) => validateObservation(ctx, v, p));
  const strategyUses = numberRecord(ctx, raw.strategyUses, `${path}.strategyUses`, 1e6);
  return {
    ...base,
    masteryState: field(ctx, raw, 'masteryState', path, (v): v is PairRecord['masteryState'] => MASTERY.includes(v as never), base.masteryState),
    needsRefresh: field(ctx, raw, 'needsRefresh', path, isBool, false),
    observations,
    evaluationWindowStart: Math.min(field(ctx, raw, 'evaluationWindowStart', path, (v): v is number => isInt(v, 0, MAX_LIST), 0), observations.length),
    recentValidTimesMs,
    reviewStep: field(ctx, raw, 'reviewStep', path, (v): v is number => isInt(v, 0, config.reviewIntervalsDays.length), 0),
    nextReviewLocalDate: field(ctx, raw, 'nextReviewLocalDate', path, nullableDate, null),
    lastReviewAdvanceDate: field(ctx, raw, 'lastReviewAdvanceDate', path, nullableDate, null),
    lastPromotionDate: field(ctx, raw, 'lastPromotionDate', path, nullableDate, null),
    lastIndependentSuccess: field(ctx, raw, 'lastIndependentSuccess', path, nullableDate, null),
    lastPracticedDate: field(ctx, raw, 'lastPracticedDate', path, nullableDate, null),
    inSessionRecallStatus: field(ctx, raw, 'inSessionRecallStatus', path, (v): v is PairRecord['inSessionRecallStatus'] => ['none', 'pending', 'done'].includes(v as string), 'none'),
    divisionState: field(ctx, raw, 'divisionState', path, (v): v is PairRecord['divisionState'] => DIVISION.includes(v as never), 'unseen'),
    divisionObservations: arrayOf(ctx, raw.divisionObservations, `${path}.divisionObservations`, (v, p) => validateObservation(ctx, v, p)),
    quickRecall: field(ctx, raw, 'quickRecall', path, isBool, false),
    legacyVerifiedPending: field(ctx, raw, 'legacyVerifiedPending', path, isBool, false),
    strategyUses,
  };
}

function validatePreferences(ctx: Ctx, raw: unknown, path: string): Preferences {
  const d = defaultPreferences();
  if (raw === undefined) return d;
  if (!isObj(raw)) {
    ctx.fail(path, 'העדפות לא תקינות');
    return d;
  }
  const [minT, maxT] = config.maxBreakTicketsPerDayRange;
  return {
    displayMode: field(ctx, raw, 'displayMode', path, (v): v is 'dark' | 'light' => v === 'dark' || v === 'light', d.displayMode),
    calm: field(ctx, raw, 'calm', path, isBool, d.calm),
    reducedMotion: field(ctx, raw, 'reducedMotion', path, isBool, d.reducedMotion),
    niqqud: field(ctx, raw, 'niqqud', path, isBool, d.niqqud),
    effects: field(ctx, raw, 'effects', path, isBool, d.effects),
    errorSound: field(ctx, raw, 'errorSound', path, isBool, d.errorSound),
    music: field(ctx, raw, 'music', path, isBool, d.music),
    speech: field(ctx, raw, 'speech', path, isBool, d.speech),
    vibration: field(ctx, raw, 'vibration', path, isBool, d.vibration),
    selectedMultipliers: arrayOf(ctx, raw.selectedMultipliers, `${path}.selectedMultipliers`, (v, p) => (isInt(v, config.factorMin, config.factorMax) ? v : (ctx.fail(p, 'כפולה לא תקינה'), null)), 10),
    track: field(ctx, raw, 'track', path, (v): v is Preferences['track'] => ['learn_together', 'know_some', 'choose', 'intro'].includes(v as string), d.track),
    divisionTrack: field(ctx, raw, 'divisionTrack', path, isBool, d.divisionTrack),
    retrievalChallengeEnabled: field(ctx, raw, 'retrievalChallengeEnabled', path, isBool, d.retrievalChallengeEnabled),
    retrievalChallengeTargetMs: field(ctx, raw, 'retrievalChallengeTargetMs', path, (v): v is number | null => v === null || isInt(v, 500, 60_000), d.retrievalChallengeTargetMs),
    maxBreakTicketsPerDay: field(ctx, raw, 'maxBreakTicketsPerDay', path, (v): v is number => isInt(v, minT, maxT), d.maxBreakTicketsPerDay),
    stopSuggestion: field(ctx, raw, 'stopSuggestion', path, isBool, d.stopSuggestion),
  };
}

function validateAchievement(ctx: Ctx, v: unknown, p: string): Achievement | null {
  if (isObj(v) && isStr(v.id, 60) && isStr(v.title) && isStr(v.icon, 20) && isNum(v.unlockedAt, 0, 1e15)) {
    return { id: v.id, title: v.title, icon: v.icon, unlockedAt: v.unlockedAt };
  }
  ctx.fail(p, 'הישג לא תקין');
  return null;
}

function validateDaily(ctx: Ctx, v: unknown, p: string): DailyHistoryEntry | null {
  if (!isObj(v) || !isValidLocalDate(v.date)) {
    ctx.fail(p, 'רשומה יומית לא תקינה');
    return null;
  }
  const mbm = numberRecord(ctx, v.masteryByMultiplier, `${p}.masteryByMultiplier`, 10);
  return {
    date: v.date,
    stableCount: isInt(v.stableCount, 0, 55) ? v.stableCount : 0,
    totalXp: isInt(v.totalXp, 0, MAX_XP) ? v.totalXp : 0,
    masteryByMultiplier: Object.fromEntries(Object.entries(mbm).map(([k, n]) => [Number(k), n])),
    sessions: isInt(v.sessions, 0, 1e5) ? v.sessions : 0,
    questions: isInt(v.questions, 0, 1e6) ? v.questions : 0,
    firstTryCorrect: isInt(v.firstTryCorrect, 0, 1e6) ? v.firstTryCorrect : 0,
    accuracyByMode: isObj(v.accuracyByMode) ? (v.accuracyByMode as DailyHistoryEntry['accuracyByMode']) : {},
  };
}

function validateAssessment(ctx: Ctx, v: unknown, p: string): AssessmentRecord | null {
  if (!isObj(v) || !isStr(v.assessmentId) || !(v.type === 'full' || v.type === 'partial') || !isInt(v.length, 1, 20) || !isValidLocalDate(v.date) || !isNum(v.at, 0, 1e15) || !isInt(v.correct, 0, 20)) {
    ctx.fail(p, 'מבדק לא תקין');
    return null;
  }
  const answers = arrayOf(ctx, v.answers, `${p}.answers`, (a, ap) => {
    if (isObj(a) && isPairKey(a.pairKey) && isInt(a.displayA, 1, 10) && isInt(a.displayB, 1, 10) && (a.answer === null || isInt(a.answer, 0, 999)) && isBool(a.correct) && isBool(a.skipped)) {
      return a as unknown as AssessmentRecord['answers'][number];
    }
    ctx.fail(ap, 'תשובה לא תקינה');
    return null;
  }, 20);
  return { assessmentId: v.assessmentId, type: v.type, length: v.length, date: v.date, at: v.at, answers, correct: v.correct };
}

export function validateProfile(ctx: Ctx, raw: unknown, fallbackId: string, now: number): UserProfile {
  const path = 'profile';
  if (!isObj(raw)) {
    ctx.fail(path, 'פרופיל חסר');
    return createDefaultProfile({ profileId: fallbackId, nickname: 'שחקן', now });
  }
  const nickname = typeof raw.nickname === 'string' ? raw.nickname.trim() : '';
  if (nickname.length < config.nicknameLength.min || nickname.length > config.nicknameLength.max) ctx.fail(`${path}.nickname`, 'כינוי לא תקין');
  const profileId = isStr(raw.profileId, 100) && raw.profileId.length > 0 ? raw.profileId : fallbackId;
  const d = createDefaultProfile({ profileId, nickname: nickname.slice(0, config.nicknameLength.max) || 'שחקן', now });

  const kRaw = isObj(raw.kifli) ? raw.kifli : {};
  if (raw.kifli !== undefined && !isObj(raw.kifli)) ctx.fail(`${path}.kifli`, 'לא תקין');
  const isAccessory = (v: unknown, p: string) => (ACCESSORIES.includes(v as AccessoryId) ? (v as AccessoryId) : (ctx.fail(p, 'אביזר לא תקין'), null));
  const bt = isObj(raw.breakTickets) ? raw.breakTickets : {};
  const st = isObj(raw.storage) ? raw.storage : {};
  const mb = isObj(raw.motorBaselineMs) ? raw.motorBaselineMs : {};
  const mc = isObj(raw.motorCalibratedAt) ? raw.motorCalibratedAt : {};
  const sToday = isObj(raw.sessionsToday) ? raw.sessionsToday : {};
  const unlockedThemes = arrayOf(ctx, raw.unlockedThemes, `${path}.unlockedThemes`, (v, p) => (THEMES.includes(v as ThemeId) ? (v as ThemeId) : (ctx.fail(p, 'עולם לא תקין'), null)), 4);
  if (!unlockedThemes.includes('default_bootcamp')) unlockedThemes.unshift('default_bootcamp');
  const strList = (v: unknown, p: string, max = 500) => arrayOf(ctx, v, p, (x, xp) => (isStr(x, 100) ? x : (ctx.fail(xp, 'טקסט לא תקין'), null)), max);
  const dateList = (v: unknown, p: string) => arrayOf(ctx, v, p, (x, xp) => (isValidLocalDate(x) ? x : (ctx.fail(xp, 'תאריך לא תקין'), null)), 4000);
  const pairList = (v: unknown, p: string) => arrayOf(ctx, v, p, (x, xp) => (isPairKey(x) ? x : (ctx.fail(xp, 'זוג לא תקין'), null)), 200);

  const profile: UserProfile = {
    ...d,
    profileId,
    isGuest: field(ctx, raw, 'isGuest', path, isBool, false),
    avatar: field(ctx, raw, 'avatar', path, (v): v is string => isStr(v, 16) && v.length > 0, d.avatar),
    createdAt: field(ctx, raw, 'createdAt', path, (v): v is number => isNum(v, 0, 1e15), now),
    totalXp: field(ctx, raw, 'totalXp', path, (v): v is number => isInt(v, 0, MAX_XP), 0),
    bestTrainingScore: numberRecord(ctx, raw.bestTrainingScore, `${path}.bestTrainingScore`, MAX_XP),
    assessmentBests: numberRecord(ctx, raw.assessmentBests, `${path}.assessmentBests`, 20),
    currentTheme: field(ctx, raw, 'currentTheme', path, (v): v is ThemeId => THEMES.includes(v as ThemeId), 'default_bootcamp'),
    unlockedThemes,
    celebratedMilestones: strList(raw.celebratedMilestones, `${path}.celebratedMilestones`),
    achievements: arrayOf(ctx, raw.achievements, `${path}.achievements`, (v, p) => validateAchievement(ctx, v, p), 100),
    cumulativePracticeDays: field(ctx, raw, 'cumulativePracticeDays', path, (v): v is number => isInt(v, 0, 100_000), 0),
    practiceDates: dateList(raw.practiceDates, `${path}.practiceDates`),
    lastActiveDate: field(ctx, raw, 'lastActiveDate', path, nullableDate, null),
    sessionsCompleted: field(ctx, raw, 'sessionsCompleted', path, (v): v is number => isInt(v, 0, 1e6), 0),
    sessionsToday: { date: nullableDate(sToday.date) ? sToday.date : null, count: isInt(sToday.count, 0, 1000) ? sToday.count : 0 },
    kifli: {
      evolutionPoints: field(ctx, kRaw, 'evolutionPoints', `${path}.kifli`, (v): v is number => isInt(v, 0, MAX_XP), 0),
      stage: field(ctx, kRaw, 'stage', `${path}.kifli`, (v): v is KifliStage => isInt(v, 1, 6), 1),
      accessories: arrayOf(ctx, kRaw.accessories, `${path}.kifli.accessories`, isAccessory, 5),
      equippedAccessories: arrayOf(ctx, kRaw.equippedAccessories, `${path}.kifli.equippedAccessories`, isAccessory, 5),
      stickers: strList(kRaw.stickers, `${path}.kifli.stickers`),
      earnedMilestoneIds: strList(kRaw.earnedMilestoneIds, `${path}.kifli.earnedMilestoneIds`),
      lastBirthdayDate: field(ctx, kRaw, 'lastBirthdayDate', `${path}.kifli`, nullableDate, null),
    },
    gameHighScores: numberRecord(ctx, raw.gameHighScores, `${path}.gameHighScores`, MAX_XP),
    breakTickets: {
      available: isInt(bt.available, 0, 6) ? bt.available : 0,
      earnedToday: isInt(bt.earnedToday, 0, 6) ? bt.earnedToday : 0,
      date: nullableDate(bt.date) ? bt.date : null,
    },
    motorBaselineMs: {
      numpad: mb.numpad === null || isNum(mb.numpad, 0, 60_000) ? (mb.numpad as number | null) : null,
      keyboard: mb.keyboard === null || isNum(mb.keyboard, 0, 60_000) ? (mb.keyboard as number | null) : null,
    },
    motorCalibratedAt: {
      numpad: nullableDate(mc.numpad) ? mc.numpad : null,
      keyboard: nullableDate(mc.keyboard) ? mc.keyboard : null,
    },
    preferences: validatePreferences(ctx, raw.preferences, `${path}.preferences`),
    dailyHistory: arrayOf(ctx, raw.dailyHistory, `${path}.dailyHistory`, (v, p) => validateDaily(ctx, v, p), 400).slice(-config.dailyHistoryMax),
    pendingNextSessionRecalls: pairList(raw.pendingNextSessionRecalls, `${path}.pendingNextSessionRecalls`),
    activeSession: isObj(raw.activeSession) ? (raw.activeSession as unknown as UserProfile['activeSession']) : null,
    assessmentHistory: arrayOf(ctx, raw.assessmentHistory, `${path}.assessmentHistory`, (v, p) => validateAssessment(ctx, v, p), 20),
    previousTestErrors: pairList(raw.previousTestErrors, `${path}.previousTestErrors`),
    storage: {
      persisted: isNullableBool(st.persisted) ? st.persisted : null,
      lastBackupDate: nullableDate(st.lastBackupDate) ? st.lastBackupDate : null,
      installBannerShown: isBool(st.installBannerShown) ? st.installBannerShown : false,
      lastBackupReminder: nullableDate(st.lastBackupReminder) ? st.lastBackupReminder : null,
    },
    processedEventIds: strList(raw.processedEventIds, `${path}.processedEventIds`, 1000),
    teachKifliCount: field(ctx, raw, 'teachKifliCount', path, (v): v is number => isInt(v, 0, 1e5), 0),
    teachKifliStrategies: strList(raw.teachKifliStrategies, `${path}.teachKifliStrategies`),
    verifiedDecompositions: decompositionsRecord(ctx, raw.verifiedDecompositions, `${path}.verifiedDecompositions`),
    labProgress: labProgressRecord(ctx, raw.labProgress, `${path}.labProgress`),
    lastInputType: raw.lastInputType === 'numpad' || raw.lastInputType === 'keyboard' ? raw.lastInputType : null,
    onboardingDone: field(ctx, raw, 'onboardingDone', path, isBool, raw.onboardingDone === undefined && typeof raw.totalXp === 'number' && raw.totalXp > 0),
    legacy: isObj(raw.legacy) ? (raw.legacy as UserProfile['legacy']) : null,
  };
  if (raw.activeSession !== undefined && raw.activeSession !== null && !isObj(raw.activeSession)) ctx.fail(`${path}.activeSession`, 'לא תקין');
  return profile;
}

export interface ValidationResult {
  ok: boolean;
  errors: string[];
  envelope: ProfileEnvelope;
}

export function validateEnvelope(raw: unknown, mode: Mode, opts: { fallbackProfileId: string; now: number }): ValidationResult {
  const ctx = new Ctx(mode);
  const r = isObj(raw) ? raw : {};
  if (!isObj(raw)) ctx.fail('envelope', 'מבנה לא תקין');
  const sv = r.schemaVersion;
  if (sv !== undefined && !(isInt(sv, 1, SCHEMA_VERSION))) ctx.fail('schemaVersion', `גרסה לא נתמכת (${String(sv)})`);
  const profile = validateProfile(ctx, r.profile, opts.fallbackProfileId, opts.now);
  const pairsRaw = isObj(r.pairs) ? r.pairs : {};
  if (r.pairs !== undefined && !isObj(r.pairs)) ctx.fail('pairs', 'לא תקין');
  for (const k of Object.keys(pairsRaw)) if (!isPairKey(k)) ctx.fail(`pairs.${k}`, 'מפתח זוג לא מוכר');
  const pairs = {} as Record<PairKey, PairRecord>;
  for (const f of FACTS) pairs[f.key] = validatePair(ctx, f.key, pairsRaw[f.key], `pairs.${f.key}`);
  const revision = isInt(r.revision, 0, Number.MAX_SAFE_INTEGER) ? r.revision : 0;
  const envelope: ProfileEnvelope = { schemaVersion: SCHEMA_VERSION, revision, profile, pairs };
  return { ok: ctx.errors.length === 0, errors: ctx.errors, envelope };
}
