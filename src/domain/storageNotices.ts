import { diffDays } from './clock';
import { config } from './config';
import type { LocalDate, UserProfile } from './types';

/**
 * הודעות להורה על שמירת הנתונים (סעיף 10.2) – מוצגות באזור ההורים בלבד, לא לילד.
 * - install: באנר חד־פעמי כשהאחסון לא קבוע והאפליקציה לא פועלת כאפליקציה מותקנת.
 * - backup: תזכורת לגבות לקובץ, כל backupReminderDays ימים (מאז הגיבוי האחרון ומאז התזכורת האחרונה).
 */
export function storageNotices(p: UserProfile, today: LocalDate, installed: boolean): { install: boolean; backup: boolean } {
  const every = config.backupReminderDays;
  const install = !installed && p.storage.persisted !== true && !p.storage.installBannerShown;
  const sinceBackup = p.storage.lastBackupDate === null ? null : diffDays(p.storage.lastBackupDate, today);
  const sinceReminder = p.storage.lastBackupReminder === null ? null : diffDays(p.storage.lastBackupReminder, today);
  // בלי גיבוי בכלל – מזכירים רק אחרי שיש מה לגבות (יום תרגול אחד לפחות)
  const due = sinceBackup === null ? p.practiceDates.length > 0 : sinceBackup >= every;
  const backup = due && (sinceReminder === null || sinceReminder >= every);
  return { install, backup };
}
