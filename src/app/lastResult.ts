import type { AchievementId } from '../domain/achievements';
import type { Diagnosis } from '../domain/diagnosis';
import type { Milestone } from '../domain/scoring';
import type { FinishEvents } from '../domain/sessionRuntime';
import type { PairKey, SessionMode, SessionQuestion } from '../domain/types';

/**
 * תוצאת הסבב האחרון – למסך הסיכום ולמשוב המבדק. נשמרת ב־sessionStorage של הלשונית,
 * כך שרענון של מסך הסיכום לא מאבד אותה. הנתונים עצמם כבר נשמרו בפרופיל.
 */
export interface SessionResult {
  profileId: string;
  sessionId: string;
  mode: SessionMode;
  finish: FinishEvents;
  questions: SessionQuestion[];
  celebrations: Milestone[];
  achievements: AchievementId[];
  diagnoses: Array<{ questionId: string; diagnosis: Diagnosis }>;
  introSuggestion: number[] | null;
  /** זוגות שדרשו חיזוק – ל״נתרגל יחד״ */
  reinforce: PairKey[];
}

const KEY = 'aluf_hakefel_last_result';
let memory: SessionResult | null = null;

export function saveResult(r: SessionResult) {
  memory = r;
  try {
    sessionStorage.setItem(KEY, JSON.stringify(r));
  } catch {
    /* sessionStorage חסום – נשאר בזיכרון */
  }
}

export function loadResult(profileId: string): SessionResult | null {
  let r = memory;
  if (!r) {
    try {
      const raw = sessionStorage.getItem(KEY);
      r = raw ? (JSON.parse(raw) as SessionResult) : null;
    } catch {
      r = null;
    }
  }
  return r && r.profileId === profileId ? r : null;
}
