import { config } from '../domain/config';
import { toLocalDate } from '../domain/clock';
import { createId } from '../domain/rng';
import type { ProfileEnvelope } from '../domain/types';
import { SCHEMA_VERSION } from './defaults';
import { safeParse } from './migrations';
import { validateEnvelope } from './validate';

export const BACKUP_FORMAT = 'aluf-hakefel-backup';

export interface BackupFile {
  format: typeof BACKUP_FORMAT;
  schemaVersion: number;
  exportedAt: number;
  envelope: ProfileEnvelope;
}

export function exportProfile(envelope: ProfileEnvelope, now: number): { fileName: string; json: string } {
  const file: BackupFile = { format: BACKUP_FORMAT, schemaVersion: SCHEMA_VERSION, exportedAt: now, envelope };
  // שם קובץ בלי הכינוי (פרטיות) – רק תאריך
  return { fileName: `aluf-hakefel-backup-${toLocalDate(now)}.json`, json: JSON.stringify(file, null, 2) };
}

export interface ImportPreview {
  nickname: string;
  avatar: string;
  totalXp: number;
  stableCount: number;
  practicedPairs: number;
  exportedAt: number;
}

export type ImportResult =
  | { ok: true; envelope: ProfileEnvelope; preview: ImportPreview }
  | { ok: false; error: 'too_large' | 'not_json' | 'wrong_format' | 'unsupported_version' | 'invalid'; details: string[] };

/**
 * ייבוא: אימות גודל, JSON, פורמט, גרסה, טיפוסים וטווחים. כל הפרה – דחייה מלאה, בלי לגעת בנתונים קיימים.
 * ברירת מחדל: ייבוא כפרופיל נפרד (מזהה חדש), כך שאין דריסה.
 */
export function parseBackup(text: string, opts: { now: number; asNewProfile?: boolean }): ImportResult {
  if (text.length > config.importMaxBytes) return { ok: false, error: 'too_large', details: [] };
  const p = safeParse(text);
  if (!p.ok) return { ok: false, error: 'not_json', details: [] };
  const v = p.value as Partial<BackupFile> | null;
  if (!v || typeof v !== 'object' || v.format !== BACKUP_FORMAT || typeof v.envelope !== 'object') return { ok: false, error: 'wrong_format', details: [] };
  if (typeof v.schemaVersion !== 'number' || !Number.isInteger(v.schemaVersion) || v.schemaVersion < 1 || v.schemaVersion > SCHEMA_VERSION) {
    return { ok: false, error: 'unsupported_version', details: [String(v.schemaVersion)] };
  }
  const newId = createId('p');
  const res = validateEnvelope(v.envelope, 'strict', { fallbackProfileId: newId, now: opts.now });
  if (!res.ok) return { ok: false, error: 'invalid', details: res.errors.slice(0, 20) };
  const env = res.envelope;
  if (opts.asNewProfile !== false) {
    env.profile.profileId = newId;
    env.profile.activeSession = null; // סבב פתוח לא עובר בין מכשירים
    env.revision = 1;
  }
  const pairs = Object.values(env.pairs);
  return {
    ok: true,
    envelope: env,
    preview: {
      nickname: env.profile.nickname,
      avatar: env.profile.avatar,
      totalXp: env.profile.totalXp,
      stableCount: pairs.filter((x) => x.masteryState === 'stable').length,
      practicedPairs: pairs.filter((x) => x.observations.length > 0).length,
      exportedAt: typeof v.exportedAt === 'number' ? v.exportedAt : 0,
    },
  };
}
