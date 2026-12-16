import { config } from '../domain/config';
import { isValidLocalDate } from '../domain/clock';
import { isPairKey, pairKey } from '../domain/facts';
import type { PairKey, ProfileEnvelope, ThemeId } from '../domain/types';
import {
  BACKUP_BEFORE_MIGRATION_KEY,
  DEFAULT_AVATAR,
  LEGACY_STORE_V2_KEY,
  OLD_KEYS,
  SCHEMA_VERSION,
} from './defaults';
import type { KeyValueStorage } from './storageAdapter';
import { THEMES, validateEnvelope } from './validate';

export interface MigrationReport {
  migratedFromV2: number;
  importedLegacyProfile: boolean;
  warnings: string[];
  backupWritten: boolean;
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

function safeParse(text: string | null): { ok: true; value: unknown } | { ok: false } {
  if (text === null) return { ok: false };
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch {
    return { ok: false };
  }
}

/** גיבוי לפני כל המרה – כל המפתחות הרלוונטיים כמו שהם, תחת aluf_hakefel_backup_v2. */
function writeBackup(storage: KeyValueStorage, now: number): boolean {
  const snapshot: Record<string, string | null> = {};
  for (const k of [LEGACY_STORE_V2_KEY, ...OLD_KEYS]) snapshot[k] = storage.getItem(k);
  if (Object.values(snapshot).every((v) => v === null)) return false;
  // לא דורסים גיבוי קודם שכבר קיים
  if (storage.getItem(BACKUP_BEFORE_MIGRATION_KEY) !== null) return true;
  storage.setItem(BACKUP_BEFORE_MIGRATION_KEY, JSON.stringify({ createdAt: now, keys: snapshot }));
  return true;
}

/**
 * v2 → v3. מבנה v2 (לפי האפיון): אותה רשומת פרופיל וזוגות, בלי divisionState,
 * בלי motorBaselineMs, עם מונה ישן של משחקי הפסקה (מכסה של 8 סבבים).
 * כל השדות נשמרים; שדות חדשים מקבלים ברירת מחדל; המונה הישן מתאפס.
 */
export function migrateV2Envelope(raw: unknown, opts: { fallbackProfileId: string; now: number }): { envelope: ProfileEnvelope; warnings: string[] } {
  const r = isObj(raw) ? { ...raw } : {};
  const profile = isObj(r.profile) ? { ...r.profile } : {};
  // המונה הישן של משחקי ההפסקה מתאפס, אבל נשמר לתיעוד
  const legacyCounterKeys = ['breakGamesPlayed', 'breakGamesToday', 'breakRoundsPlayed', 'breakSessionsCount'];
  const legacy: Record<string, unknown> = isObj(profile.legacy) ? { ...profile.legacy } : {};
  for (const k of legacyCounterKeys) {
    if (k in profile) {
      legacy.breakGamesPlayed = 0;
      legacy[`v2_${k}`] = profile[k];
      delete profile[k];
    }
  }
  // שדות לא מוכרים נשמרים תחת legacy.extra, כדי שלא יאבדו
  const known = new Set([
    'profileId', 'nickname', 'avatar', 'isGuest', 'createdAt', 'totalXp', 'bestTrainingScore', 'assessmentBests', 'currentTheme',
    'unlockedThemes', 'celebratedMilestones', 'achievements', 'cumulativePracticeDays', 'practiceDates', 'lastActiveDate',
    'sessionsCompleted', 'sessionsToday', 'kifli', 'gameHighScores', 'breakTickets', 'motorBaselineMs', 'motorCalibratedAt',
    'preferences', 'dailyHistory', 'pendingNextSessionRecalls', 'activeSession', 'assessmentHistory', 'previousTestErrors',
    'storage', 'processedEventIds', 'teachKifliCount', 'teachKifliStrategies', 'verifiedDecompositions', 'labProgress', 'legacy', 'lastInputType', 'onboardingDone',
  ]);
  const extra: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(profile)) if (!known.has(k)) extra[k] = v;
  if (Object.keys(extra).length) legacy.extra = extra;
  profile.legacy = legacy;
  profile.motorBaselineMs = { numpad: null, keyboard: null };
  // בגרסה 2 לא היו כרטיסי הפסקה – מתחילים מאפס
  profile.breakTickets = { available: 0, earnedToday: 0, date: null };
  if (isObj(r.pairs)) {
    const pairs: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(r.pairs)) pairs[k] = isObj(v) ? { ...v, divisionState: 'unseen' } : v;
    r.pairs = pairs;
  }
  r.profile = profile;
  r.schemaVersion = SCHEMA_VERSION;
  const res = validateEnvelope(r, 'lenient', opts);
  return { envelope: res.envelope, warnings: res.errors };
}

/** מפתח עובדה במפתחות הישנים: "7x8", "7_8", "7×8", "7*8" */
function legacyFactKey(k: string): PairKey | null {
  const m = /^(\d{1,2})\s*[x×*_X-]\s*(\d{1,2})$/.exec(k.trim());
  if (!m) return null;
  const key = pairKey(Number(m[1]), Number(m[2]));
  return isPairKey(key) ? key : null;
}

/** מוצא סימוני is_fluent ישנים בכל מבנה (אובייקט לפי מפתח, או רשימה עם a/b). */
export function findLegacyFluent(value: unknown, depth = 0): Set<PairKey> {
  const out = new Set<PairKey>();
  if (depth > 6) return out;
  if (Array.isArray(value)) {
    for (const item of value) {
      if (isObj(item) && (item.is_fluent === true || item.isFluent === true)) {
        const a = Number(item.a ?? item.x ?? item.factorA);
        const b = Number(item.b ?? item.y ?? item.factorB);
        const fromKey = typeof item.key === 'string' ? legacyFactKey(item.key) : typeof item.fact === 'string' ? legacyFactKey(item.fact) : null;
        const key = fromKey ?? (Number.isInteger(a) && Number.isInteger(b) ? pairKey(a, b) : null);
        if (key && isPairKey(key)) out.add(key);
      }
      for (const k of findLegacyFluent(item, depth + 1)) out.add(k);
    }
    return out;
  }
  if (isObj(value)) {
    for (const [k, v] of Object.entries(value)) {
      const key = legacyFactKey(k);
      if (key && (v === true || (isObj(v) && (v.is_fluent === true || v.isFluent === true)))) out.add(key);
      else if (isObj(v) || Array.isArray(v)) for (const kk of findLegacyFluent(v, depth + 1)) out.add(kk);
    }
  }
  return out;
}

/**
 * מפתחות ישנים (מוצר קודם): multiplication_master_profile, multiplication_master_logs,
 * hasSeen50PointsUnlock, snake_high_score, raceway_mute.
 * הם משויכים לפרופיל מיובא חדש – לא דורסים פרופיל קיים, לא ממציאים ניסיונות,
 * ולא מוחקים נקודות, עולמות, שיאים, השתקה או הישגים.
 */
export function importLegacyKeys(storage: KeyValueStorage, opts: { profileId: string; now: number }): { envelope: ProfileEnvelope; warnings: string[]; mute: boolean | null } | null {
  const present = OLD_KEYS.filter((k) => storage.getItem(k) !== null);
  if (present.length === 0) return null;
  const warnings: string[] = [];
  const parsed = (k: string) => {
    const p = safeParse(storage.getItem(k));
    if (!p.ok && storage.getItem(k) !== null) {
      // ערכים פשוטים (למשל "true" או "120") – JSON.parse מטפל בהם; אחרת נשמר כטקסט
      warnings.push(`${k}: לא JSON – נשמר כטקסט`);
      return storage.getItem(k);
    }
    return p.ok ? p.value : null;
  };
  const oldProfile = parsed('multiplication_master_profile');
  const logs = parsed('multiplication_master_logs');
  const seen50 = parsed('hasSeen50PointsUnlock');
  const snake = parsed('snake_high_score');
  const mute = parsed('raceway_mute');

  const p = isObj(oldProfile) ? oldProfile : {};
  const rawNick = [p.nickname, p.name, p.username].find((v) => typeof v === 'string' && v.trim().length > 0) as string | undefined;
  const nickname = (rawNick ?? 'שחקן קודם').trim().slice(0, config.nicknameLength.max);
  const xpCandidate = [p.totalXp, p.xp, p.points, p.totalPoints].find((v) => typeof v === 'number' && Number.isFinite(v) && v >= 0) as number | undefined;
  const themes = Array.isArray(p.unlockedThemes) ? (p.unlockedThemes.filter((t) => THEMES.includes(t as ThemeId)) as ThemeId[]) : [];
  const theme = THEMES.includes(p.currentTheme as ThemeId) ? (p.currentTheme as ThemeId) : 'default_bootcamp';
  const gameHighScores: Record<string, number> = {};
  if (isObj(p.gameHighScores)) for (const [k, v] of Object.entries(p.gameHighScores)) if (typeof v === 'number' && Number.isFinite(v)) gameHighScores[k] = v;
  const snakeScore = typeof snake === 'number' ? snake : typeof snake === 'string' && /^\d+$/.test(snake) ? Number(snake) : null;
  if (snakeScore !== null) gameHighScores['snake:legacy'] = Math.max(gameHighScores['snake:legacy'] ?? 0, snakeScore);
  const celebrated: string[] = [];
  if (seen50 === true || seen50 === 'true') celebrated.push('xp_50');

  const draft = {
    schemaVersion: SCHEMA_VERSION,
    revision: 0,
    profile: {
      profileId: opts.profileId,
      nickname: nickname || 'שחקן קודם',
      avatar: typeof p.avatar === 'string' && p.avatar.length <= 16 && p.avatar.length > 0 ? p.avatar : DEFAULT_AVATAR,
      createdAt: opts.now,
      totalXp: xpCandidate !== undefined ? Math.floor(xpCandidate) : 0,
      currentTheme: theme,
      unlockedThemes: ['default_bootcamp', ...themes.filter((t) => t !== 'default_bootcamp')],
      celebratedMilestones: celebrated,
      achievements: Array.isArray(p.achievements) ? p.achievements : [],
      gameHighScores,
      lastActiveDate: isValidLocalDate(p.lastActiveDate) ? p.lastActiveDate : null,
      legacy: {
        hasSeen50PointsUnlock: seen50 === true || seen50 === 'true',
        breakGamesPlayed: 0,
        extra: { importedFrom: present, rawLogsCount: Array.isArray(logs) ? logs.length : null },
      },
    },
  };
  const res = validateEnvelope(draft, 'lenient', { fallbackProfileId: opts.profileId, now: opts.now });
  // הישגים לא תקינים נזרקים ע״י האימות – מתעדים
  warnings.push(...res.errors);
  const fluent = new Set<PairKey>([...findLegacyFluent(oldProfile), ...findLegacyFluent(logs)]);
  for (const key of fluent) {
    const rec = res.envelope.pairs[key];
    if (rec) rec.legacyVerifiedPending = true;
  }
  // השתקה: נשמרת כהעדפת אפקטים
  const muted = mute === true || mute === 'true' ? true : mute === false || mute === 'false' ? false : null;
  if (muted !== null) res.envelope.profile.preferences.effects = !muted;
  return { envelope: res.envelope, warnings, mute: muted };
}

export { writeBackup, safeParse };
