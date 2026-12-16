import { config } from '../domain/config';
import type { Clock } from '../domain/clock';
import { createId } from '../domain/rng';
import type { ProfileEnvelope, StoreIndex } from '../domain/types';
import {
  CORRUPT_PREFIX,
  createDefaultProfile,
  createEnvelope,
  emptyStoreIndex,
  LEGACY_STORE_V2_KEY,
  OLD_KEYS,
  PROFILE_KEY_PREFIX,
  profileStorageKey,
  SCHEMA_VERSION,
  SESSION_LOCK_PREFIX,
  STORE_KEY,
} from './defaults';
import { importLegacyKeys, migrateV2Envelope, safeParse, writeBackup, type MigrationReport } from './migrations';
import { StorageWriteError, type KeyValueStorage, type StorageFailure } from './storageAdapter';
import { validateEnvelope } from './validate';

export interface ProfileSummary {
  profileId: string;
  nickname: string;
  avatar: string;
  isGuest: boolean;
  totalXp: number;
  hasActiveSession: boolean;
  lastActiveDate: string | null;
}

export type WriteResult = { ok: true; envelope: ProfileEnvelope; duplicate?: boolean } | { ok: false; reason: StorageFailure | 'not_found' | 'corrupt' };

export interface LoadIssue {
  kind: 'corrupt_index' | 'corrupt_profile' | 'migration_warning';
  key: string;
  detail: string;
}

/**
 * ממשק המאגר. בגרסה הזאת יש מימוש מקומי בלבד (localStorage / זיכרון).
 * מימוש ענן עתידי ידרוש הזדהות, הרשאות והסכמת הורים – ראו DECISIONS.md.
 */
export interface ProfileRepository {
  readonly persistent: boolean;
  init(): { issues: LoadIssue[]; migration: MigrationReport };
  getIndex(): StoreIndex;
  listProfiles(): ProfileSummary[];
  load(profileId: string): ProfileEnvelope | null;
  create(input: { nickname: string; avatar?: string; isGuest?: boolean }): WriteResult;
  /** קורא את הגרסה העדכנית מהאחסון, מפעיל את השינוי ושומר כגרסה חדשה. */
  update(profileId: string, mutate: (env: ProfileEnvelope) => void, opts?: { eventId?: string }): WriteResult;
  /** שמירה של מעטפה שלמה (ייבוא). */
  put(envelope: ProfileEnvelope): WriteResult;
  remove(profileId: string): WriteResult | { ok: true };
  setActive(profileId: string | null): void;
  subscribe(listener: (change: { profileId: string | null }) => void): () => void;
  acquireSessionLock(profileId: string, tabId: string): { ok: true } | { ok: false; heldBy: string };
  releaseSessionLock(profileId: string, tabId: string): void;
  /** מחזיר false אם לשונית אחרת לקחה את הסבב */
  heartbeatSessionLock(profileId: string, tabId: string): boolean;
  takeOverSessionLock(profileId: string, tabId: string): void;
}

const MAX_EVENT_IDS = 600;

export function createProfileRepository(storage: KeyValueStorage, clock: Clock, opts: { persistent: boolean; win?: Pick<Window, 'addEventListener' | 'removeEventListener'> } = { persistent: true }): ProfileRepository {
  const issues: LoadIssue[] = [];

  function write(key: string, value: unknown): { ok: true } | { ok: false; reason: StorageFailure } {
    try {
      storage.setItem(key, JSON.stringify(value));
      return { ok: true };
    } catch (e) {
      return { ok: false, reason: e instanceof StorageWriteError ? e.reason : 'unknown' };
    }
  }

  function quarantine(key: string, raw: string) {
    // לא מוחקים בשקט: עותק של התוכן הפגום נשמר לצד המקור
    try {
      storage.setItem(`${CORRUPT_PREFIX}${key}:${clock.now()}`, raw);
    } catch {
      /* אין מקום – המקור עדיין שם */
    }
  }

  function readIndex(): StoreIndex {
    const raw = storage.getItem(STORE_KEY);
    if (raw === null) return emptyStoreIndex();
    const p = safeParse(raw);
    const v = p.ok ? (p.value as Partial<StoreIndex>) : null;
    if (!v || !Array.isArray(v.profileIds) || !v.profileIds.every((x) => typeof x === 'string')) {
      if (!issues.some((i) => i.kind === 'corrupt_index')) {
        issues.push({ kind: 'corrupt_index', key: STORE_KEY, detail: 'אינדקס הפרופילים פגום – נבנה מחדש מרשומות הפרופילים' });
        quarantine(STORE_KEY, raw);
      }
      // בנייה מחדש מהמפתחות הקיימים
      const ids = storage.keys().filter((k) => k.startsWith(PROFILE_KEY_PREFIX)).map((k) => k.slice(PROFILE_KEY_PREFIX.length));
      return { schemaVersion: SCHEMA_VERSION, profileIds: ids, activeProfileId: ids[0] ?? null };
    }
    return {
      schemaVersion: SCHEMA_VERSION,
      profileIds: [...new Set(v.profileIds)],
      activeProfileId: typeof v.activeProfileId === 'string' && v.profileIds.includes(v.activeProfileId) ? v.activeProfileId : null,
    };
  }

  function readEnvelope(profileId: string): ProfileEnvelope | null | 'corrupt' {
    const key = profileStorageKey(profileId);
    const raw = storage.getItem(key);
    if (raw === null) return null;
    const p = safeParse(raw);
    if (!p.ok) {
      if (!issues.some((i) => i.key === key)) {
        issues.push({ kind: 'corrupt_profile', key, detail: 'רשומת פרופיל פגומה (JSON לא תקין) – נשמר עותק, הרשומה לא נמחקה' });
        quarantine(key, raw);
      }
      return 'corrupt';
    }
    const res = validateEnvelope(p.value, 'lenient', { fallbackProfileId: profileId, now: clock.now() });
    res.envelope.profile.profileId = profileId;
    return res.envelope;
  }

  function writeIndex(index: StoreIndex) {
    return write(STORE_KEY, index);
  }

  function runMigrations(): MigrationReport {
    const report: MigrationReport = { migratedFromV2: 0, importedLegacyProfile: false, warnings: [], backupWritten: false };
    if (storage.getItem(STORE_KEY) !== null) return report; // כבר הומר / קיים
    const hasV2 = storage.getItem(LEGACY_STORE_V2_KEY) !== null;
    const hasOld = OLD_KEYS.some((k) => storage.getItem(k) !== null);
    if (!hasV2 && !hasOld) return report; // התחלה חדשה, בלי שגיאה
    try {
      report.backupWritten = writeBackup(storage, clock.now());
    } catch (e) {
      // אם אי אפשר לגבות – לא ממירים (כדי לא לסכן נתונים)
      report.warnings.push(`גיבוי לפני המרה נכשל: ${e instanceof StorageWriteError ? e.reason : 'unknown'}`);
      return report;
    }
    const index = emptyStoreIndex();
    if (hasV2) {
      const p = safeParse(storage.getItem(LEGACY_STORE_V2_KEY));
      if (!p.ok) {
        report.warnings.push('aluf_hakefel_store_v2 פגום – נשמר בגיבוי ולא הומר');
      } else {
        const v2 = p.value as Record<string, unknown>;
        // תמיכה בשני מבנים: { profiles: {id: env}, profileIds, activeProfileId } או מעטפה בודדת
        const envs: Array<[string, unknown]> =
          v2 && typeof v2 === 'object' && v2.profiles && typeof v2.profiles === 'object'
            ? Object.entries(v2.profiles as Record<string, unknown>)
            : [[typeof (v2?.profile as Record<string, unknown> | undefined)?.profileId === 'string' ? ((v2.profile as Record<string, unknown>).profileId as string) : createId('p'), v2]];
        for (const [id, raw] of envs) {
          const { envelope, warnings } = migrateV2Envelope(raw, { fallbackProfileId: id, now: clock.now() });
          report.warnings.push(...warnings.map((w) => `${id}: ${w}`));
          const w = write(profileStorageKey(envelope.profile.profileId), envelope);
          if (!w.ok) {
            report.warnings.push(`שמירת ${id} נכשלה: ${w.reason}`);
            continue;
          }
          index.profileIds.push(envelope.profile.profileId);
          report.migratedFromV2++;
        }
        const active = typeof v2?.activeProfileId === 'string' ? v2.activeProfileId : null;
        index.activeProfileId = active && index.profileIds.includes(active) ? active : (index.profileIds[0] ?? null);
      }
    }
    if (hasOld) {
      const legacy = importLegacyKeys(storage, { profileId: createId('p'), now: clock.now() });
      if (legacy) {
        const w = write(profileStorageKey(legacy.envelope.profile.profileId), legacy.envelope);
        if (w.ok) {
          index.profileIds.push(legacy.envelope.profile.profileId);
          index.activeProfileId ??= legacy.envelope.profile.profileId;
          report.importedLegacyProfile = true;
        } else report.warnings.push(`שמירת פרופיל ישן נכשלה: ${w.reason}`);
        report.warnings.push(...legacy.warnings);
      }
    }
    const w = writeIndex(index);
    if (!w.ok) report.warnings.push(`שמירת אינדקס נכשלה: ${w.reason}`);
    return report;
  }

  const listeners = new Set<(c: { profileId: string | null }) => void>();
  const onStorage = (e: StorageEvent) => {
    if (!e.key) {
      listeners.forEach((l) => l({ profileId: null }));
      return;
    }
    if (e.key === STORE_KEY) listeners.forEach((l) => l({ profileId: null }));
    else if (e.key.startsWith(PROFILE_KEY_PREFIX)) listeners.forEach((l) => l({ profileId: e.key!.slice(PROFILE_KEY_PREFIX.length) }));
  };
  const win = opts.win ?? (typeof window !== 'undefined' ? window : undefined);

  const repo: ProfileRepository = {
    persistent: opts.persistent,
    init() {
      const migration = runMigrations();
      readIndex();
      for (const w of migration.warnings) issues.push({ kind: 'migration_warning', key: 'migration', detail: w });
      return { issues: [...issues], migration };
    },
    getIndex: readIndex,
    listProfiles() {
      const out: ProfileSummary[] = [];
      for (const id of readIndex().profileIds) {
        const env = readEnvelope(id);
        if (!env || env === 'corrupt') continue;
        const p = env.profile;
        out.push({ profileId: id, nickname: p.nickname, avatar: p.avatar, isGuest: p.isGuest, totalXp: p.totalXp, hasActiveSession: p.activeSession !== null, lastActiveDate: p.lastActiveDate });
      }
      return out;
    },
    load(profileId) {
      const env = readEnvelope(profileId);
      return env === 'corrupt' ? null : env;
    },
    create(input) {
      const nickname = input.nickname.trim();
      if (nickname.length < config.nicknameLength.min || nickname.length > config.nicknameLength.max) return { ok: false, reason: 'corrupt' };
      const profileId = createId('p');
      const env = createEnvelope(createDefaultProfile({ profileId, nickname, avatar: input.avatar, isGuest: input.isGuest, now: clock.now() }));
      env.revision = 1;
      const w = write(profileStorageKey(profileId), env);
      if (!w.ok) return w;
      const index = readIndex();
      index.profileIds.push(profileId);
      index.activeProfileId = profileId;
      const wi = writeIndex(index);
      if (!wi.ok) {
        storage.removeItem(profileStorageKey(profileId));
        return wi;
      }
      return { ok: true, envelope: env };
    },
    update(profileId, mutate, o) {
      const current = readEnvelope(profileId);
      if (current === null) return { ok: false, reason: 'not_found' };
      if (current === 'corrupt') return { ok: false, reason: 'corrupt' };
      if (o?.eventId && current.profile.processedEventIds.includes(o.eventId)) return { ok: true, envelope: current, duplicate: true };
      const next = structuredClone(current);
      mutate(next);
      next.revision = current.revision + 1;
      next.schemaVersion = SCHEMA_VERSION;
      if (o?.eventId) {
        next.profile.processedEventIds.push(o.eventId);
        if (next.profile.processedEventIds.length > MAX_EVENT_IDS) next.profile.processedEventIds.splice(0, next.profile.processedEventIds.length - MAX_EVENT_IDS);
      }
      const w = write(profileStorageKey(profileId), next);
      return w.ok ? { ok: true, envelope: next } : w;
    },
    put(envelope) {
      const w = write(profileStorageKey(envelope.profile.profileId), envelope);
      if (!w.ok) return w;
      const index = readIndex();
      if (!index.profileIds.includes(envelope.profile.profileId)) index.profileIds.push(envelope.profile.profileId);
      const wi = writeIndex(index);
      return wi.ok ? { ok: true, envelope } : wi;
    },
    remove(profileId) {
      const index = readIndex();
      index.profileIds = index.profileIds.filter((x) => x !== profileId);
      if (index.activeProfileId === profileId) index.activeProfileId = null;
      const wi = writeIndex(index);
      if (!wi.ok) return wi;
      storage.removeItem(profileStorageKey(profileId));
      storage.removeItem(`${SESSION_LOCK_PREFIX}${profileId}`);
      return { ok: true };
    },
    setActive(profileId) {
      const index = readIndex();
      index.activeProfileId = profileId && index.profileIds.includes(profileId) ? profileId : null;
      writeIndex(index);
    },
    subscribe(listener) {
      listeners.add(listener);
      if (listeners.size === 1) win?.addEventListener('storage', onStorage as EventListener);
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) win?.removeEventListener('storage', onStorage as EventListener);
      };
    },
    acquireSessionLock(profileId, tabId) {
      const key = `${SESSION_LOCK_PREFIX}${profileId}`;
      const p = safeParse(storage.getItem(key));
      const lock = p.ok ? (p.value as { tabId?: string; heartbeat?: number }) : null;
      if (lock && lock.tabId && lock.tabId !== tabId && typeof lock.heartbeat === 'number' && clock.now() - lock.heartbeat < config.tabLockStaleMs) {
        return { ok: false, heldBy: lock.tabId };
      }
      write(key, { tabId, heartbeat: clock.now() });
      return { ok: true };
    },
    releaseSessionLock(profileId, tabId) {
      const key = `${SESSION_LOCK_PREFIX}${profileId}`;
      const p = safeParse(storage.getItem(key));
      if (p.ok && (p.value as { tabId?: string })?.tabId === tabId) storage.removeItem(key);
    },
    heartbeatSessionLock(profileId, tabId) {
      const key = `${SESSION_LOCK_PREFIX}${profileId}`;
      const p = safeParse(storage.getItem(key));
      const owner = p.ok ? (p.value as { tabId?: string } | null)?.tabId : undefined;
      if (owner && owner !== tabId) return false;
      write(key, { tabId, heartbeat: clock.now() });
      return true;
    },
    takeOverSessionLock(profileId, tabId) {
      write(`${SESSION_LOCK_PREFIX}${profileId}`, { tabId, heartbeat: clock.now() });
    },
  };
  return repo;
}
