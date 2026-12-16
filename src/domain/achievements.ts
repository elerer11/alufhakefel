import { diffDays } from './clock';
import { config } from './config';
import { FACTS, factsWithMultiplier } from './facts';
import type { Rng } from './rng';
import { ACCESSORIES } from './scoring';
import type { AccessoryId, LocalDate, PairKey, PairRecord, UserProfile } from './types';

export type AchievementId =
  | 'first_training'
  | 'personal_best'
  | 'recovery'
  | 'comeback_after_difficulty'
  | 'multiplier_8_master'
  | 'two_ways_solver'
  | 'week_memory'
  | 'streak_3'
  | 'family_builder'
  | 'taught_kifli';

export const ACHIEVEMENT_ICONS: Record<AchievementId, string> = {
  first_training: '⭐',
  personal_best: '🏆',
  recovery: '💪',
  comeback_after_difficulty: '🌱',
  multiplier_8_master: '⚔️',
  two_ways_solver: '🧩',
  week_memory: '🧠',
  streak_3: '🔥',
  family_builder: '👪',
  taught_kifli: '🎓',
};

/** פותח הישג אם עוד לא נפתח (אירוע פתיחה אחד לכל הישג) */
export function unlockAchievement(profile: UserProfile, id: AchievementId, title: string, now: number): boolean {
  if (profile.achievements.some((a) => a.id === id)) return false;
  profile.achievements.push({ id, title, icon: ACHIEVEMENT_ICONS[id], unlockedAt: now });
  return true;
}

export function isMultiplier8Master(pairs: Record<PairKey, PairRecord>): boolean {
  return factsWithMultiplier(8).every((f) => pairs[f.key]?.masteryState === 'stable');
}

export function completeFamilies(pairs: Record<PairKey, PairRecord>): number {
  return FACTS.filter((f) => pairs[f.key]?.masteryState === 'stable' && pairs[f.key]?.divisionState === 'independent').length;
}

export function hasThreeDayStreak(dates: LocalDate[]): boolean {
  const s = [...new Set(dates)].sort();
  let run = 1;
  for (let i = 1; i < s.length; i++) {
    run = diffDays(s[i - 1]!, s[i]!) === 1 ? run + 1 : 1;
    if (run >= 3) return true;
  }
  return false;
}

/** הצלחה חוזרת אחרי לפחות 7 ימים מהתרגול האחרון של הזוג */
export function isWeekMemory(previousPractice: LocalDate | null, today: LocalDate, independentSuccess: boolean): boolean {
  return independentSuccess && previousPractice !== null && diffDays(previousPractice, today) >= 7;
}

/**
 * יום לימוד נספר פעם אחת, בסיום פעילות לימודית מלאה. כל 3 ימי לימוד מצטברים – ״יום הולדת לקיפלי״:
 * אביזר שעוד לא התקבל (מוגרל רק מהחסרים); אחרי שכל האביזרים התקבלו – מדבקה. לכל אבן דרך מזהה הענקה.
 */
export function countPracticeDay(profile: UserProfile, today: LocalDate, rng: Rng): { counted: boolean; gift: null | { kind: 'accessory'; id: AccessoryId } | { kind: 'sticker'; id: string } } {
  if (profile.practiceDates.includes(today)) return { counted: false, gift: null };
  profile.practiceDates.push(today);
  profile.cumulativePracticeDays += 1;
  profile.lastActiveDate = today;
  const n = profile.cumulativePracticeDays;
  if (n % config.accessoryEveryPracticeDays !== 0) return { counted: true, gift: null };
  const milestoneId = `birthday_${n}`;
  if (profile.kifli.earnedMilestoneIds.includes(milestoneId)) return { counted: true, gift: null };
  profile.kifli.earnedMilestoneIds.push(milestoneId);
  profile.kifli.lastBirthdayDate = today;
  const missing = ACCESSORIES.filter((a) => !profile.kifli.accessories.includes(a));
  if (missing.length) {
    const id = rng.pick(missing);
    profile.kifli.accessories.push(id);
    return { counted: true, gift: { kind: 'accessory', id } };
  }
  const sticker = `sticker_${n}`;
  profile.kifli.stickers.push(sticker);
  return { counted: true, gift: { kind: 'sticker', id: sticker } };
}
