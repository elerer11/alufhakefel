import { config } from '../domain/config';
import { FACTS } from '../domain/facts';
import type { PairKey, PairRecord, Preferences, ProfileEnvelope, StoreIndex, UserProfile } from '../domain/types';

export const SCHEMA_VERSION = 3;
export const STORE_KEY = 'aluf_hakefel_store_v3';
export const PROFILE_KEY_PREFIX = 'aluf_hakefel_store_v3:profile:';
export const LEGACY_STORE_V2_KEY = 'aluf_hakefel_store_v2';
export const BACKUP_BEFORE_MIGRATION_KEY = 'aluf_hakefel_backup_v2';
export const SESSION_LOCK_PREFIX = 'aluf_hakefel_session_lock:';
export const CORRUPT_PREFIX = 'aluf_hakefel_corrupt:';
export const OLD_KEYS = [
  'multiplication_master_profile',
  'multiplication_master_logs',
  'hasSeen50PointsUnlock',
  'snake_high_score',
  'raceway_mute',
] as const;
export const DEFAULT_AVATAR = '🦁';

export function defaultPreferences(): Preferences {
  return {
    displayMode: 'dark',
    calm: false,
    reducedMotion: false,
    niqqud: false,
    effects: true,
    errorSound: false,
    music: false,
    speech: true,
    vibration: false,
    selectedMultipliers: [],
    track: 'learn_together',
    divisionTrack: true,
    retrievalChallengeEnabled: false,
    retrievalChallengeTargetMs: config.retrievalChallengeTargetMs,
    maxBreakTicketsPerDay: config.maxBreakTicketsPerDay,
    stopSuggestion: true,
  };
}

export function createPairRecord(key: PairKey): PairRecord {
  const f = FACTS.find((x) => x.key === key);
  if (!f) throw new Error(`unknown pair ${key}`);
  return {
    key,
    a: f.a,
    b: f.b,
    tier: f.tier,
    masteryState: 'unseen',
    needsRefresh: false,
    observations: [],
    evaluationWindowStart: 0,
    recentValidTimesMs: { numpad: [], keyboard: [] },
    reviewStep: 0,
    nextReviewLocalDate: null,
    lastReviewAdvanceDate: null,
    lastPromotionDate: null,
    lastIndependentSuccess: null,
    lastPracticedDate: null,
    inSessionRecallStatus: 'none',
    divisionState: 'unseen',
    divisionObservations: [],
    quickRecall: false,
    legacyVerifiedPending: false,
    strategyUses: {},
  };
}

export function createPairRecords(): Record<PairKey, PairRecord> {
  const out = {} as Record<PairKey, PairRecord>;
  for (const f of FACTS) out[f.key] = createPairRecord(f.key);
  return out;
}

export function createDefaultProfile(input: { profileId: string; nickname: string; avatar?: string; isGuest?: boolean; now: number }): UserProfile {
  return {
    profileId: input.profileId,
    nickname: input.nickname,
    avatar: input.avatar ?? DEFAULT_AVATAR,
    isGuest: input.isGuest ?? false,
    createdAt: input.now,
    totalXp: 0,
    bestTrainingScore: {},
    assessmentBests: {},
    currentTheme: 'default_bootcamp',
    unlockedThemes: ['default_bootcamp'],
    celebratedMilestones: [],
    achievements: [],
    cumulativePracticeDays: 0,
    practiceDates: [],
    lastActiveDate: null,
    sessionsCompleted: 0,
    sessionsToday: { date: null, count: 0 },
    kifli: {
      evolutionPoints: 0,
      stage: 1,
      accessories: [],
      equippedAccessories: [],
      stickers: [],
      earnedMilestoneIds: [],
      lastBirthdayDate: null,
    },
    gameHighScores: {},
    breakTickets: { available: 0, earnedToday: 0, date: null },
    motorBaselineMs: { numpad: null, keyboard: null },
    motorCalibratedAt: { numpad: null, keyboard: null },
    preferences: defaultPreferences(),
    dailyHistory: [],
    pendingNextSessionRecalls: [],
    activeSession: null,
    assessmentHistory: [],
    previousTestErrors: [],
    storage: { persisted: null, lastBackupDate: null, installBannerShown: false, lastBackupReminder: null },
    processedEventIds: [],
    teachKifliCount: 0,
    teachKifliStrategies: [],
    verifiedDecompositions: {},
    labProgress: {},
    lastInputType: null,
    onboardingDone: false,
    legacy: null,
  };
}

export function createEnvelope(profile: UserProfile): ProfileEnvelope {
  return { schemaVersion: SCHEMA_VERSION, revision: 0, profile, pairs: createPairRecords() };
}

export function emptyStoreIndex(): StoreIndex {
  return { schemaVersion: SCHEMA_VERSION, profileIds: [], activeProfileId: null };
}

export const profileStorageKey = (profileId: string) => `${PROFILE_KEY_PREFIX}${profileId}`;
