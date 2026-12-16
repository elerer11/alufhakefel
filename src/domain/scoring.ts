import { config } from './config';
import type { AccessoryId, HelpKind, KifliStage, ThemeId, UserProfile } from './types';

/** נקודות לשאלה (סעיף 8.1). פעם אחת לשאלה. */
export function pointsForQuestion(o: { firstCorrect: boolean; finalCorrect: boolean; help: HelpKind; helpBeforeAttempt: boolean; skipped: boolean; revealed: boolean; isDemo?: boolean; mode: 'training' | 'assessment' | 'intro' }): number {
  if (o.mode === 'intro' || o.isDemo || o.skipped || o.revealed || o.help === 'reveal' || o.help === 'demo') return config.points.revealOrSkip;
  if (o.firstCorrect && o.help === 'none' && !o.helpBeforeAttempt) return config.points.independentFirstTry;
  // פתרון פעיל אחרי עזרה או תיקון – באימון בלבד
  if (o.mode === 'training' && o.finalCorrect) return config.points.afterHelp;
  return 0;
}

export type Milestone =
  | { id: string; kind: 'theme'; theme: ThemeId; at: number }
  | { id: string; kind: 'game'; game: 'starCatcher' | 'breakout' | 'snake' | 'pong'; at: number }
  | { id: string; kind: 'kifli_stage'; stage: KifliStage; at: number };

/** כל אבני הדרך לפי XP מצטבר */
export function allMilestones(): Milestone[] {
  const u = config.unlocks;
  const out: Milestone[] = [
    { id: 'game_starCatcher', kind: 'game', game: 'starCatcher', at: u.starCatcher },
    { id: 'theme_sci_fi', kind: 'theme', theme: 'sci_fi', at: u.sci_fi },
    { id: 'game_breakout', kind: 'game', game: 'breakout', at: u.breakout },
    { id: 'theme_fantasy', kind: 'theme', theme: 'fantasy', at: u.fantasy },
    { id: 'game_snake', kind: 'game', game: 'snake', at: u.snake },
    { id: 'theme_sports', kind: 'theme', theme: 'sports', at: u.sports },
    { id: 'game_pong', kind: 'game', game: 'pong', at: u.pong },
  ];
  config.kifliStages.forEach((at, i) => {
    if (i > 0) out.push({ id: `kifli_stage_${i + 1}`, kind: 'kifli_stage', stage: (i + 1) as KifliStage, at });
  });
  return out;
}

export function kifliStageForXp(xp: number): KifliStage {
  let stage = 1;
  config.kifliStages.forEach((t, i) => {
    if (xp >= t) stage = i + 1;
  });
  return stage as KifliStage;
}

/** התקדמות לשלב הבא של קיפלי; בשלב האחרון – null (אין סף מדומה) */
export function kifliProgress(xp: number): { stage: KifliStage; next: number | null; remaining: number | null; percent: number } {
  const stage = kifliStageForXp(xp);
  const cur = config.kifliStages[stage - 1]!;
  const next = (config.kifliStages as readonly number[])[stage] ?? null;
  if (next === null) return { stage, next: null, remaining: null, percent: 100 };
  return { stage, next, remaining: next - xp, percent: Math.floor(((xp - cur) / (next - cur)) * 100) };
}

export function isThemeUnlocked(theme: ThemeId, xp: number): boolean {
  return theme === 'default_bootcamp' || xp >= config.unlocks[theme];
}

/**
 * הוספת XP לפרופיל ולקיפלי (אותה תוספת בדיוק), פתיחת עולמות ושלבים,
 * והחזרת חגיגות חדשות בלבד – כל סף נרשם ב־celebratedMilestones כדי שלא יחזור.
 */
export function addXp(profile: UserProfile, points: number): { celebrations: Milestone[] } {
  if (points <= 0) return { celebrations: [] };
  profile.totalXp += points;
  profile.kifli.evolutionPoints += points;
  profile.kifli.stage = kifliStageForXp(profile.kifli.evolutionPoints);
  const celebrations: Milestone[] = [];
  for (const m of allMilestones()) {
    if (profile.totalXp < m.at) continue;
    if (m.kind === 'theme' && !profile.unlockedThemes.includes(m.theme)) profile.unlockedThemes.push(m.theme);
    if (!profile.celebratedMilestones.includes(m.id)) {
      profile.celebratedMilestones.push(m.id);
      celebrations.push(m);
    }
  }
  return { celebrations };
}

export const ACCESSORIES: readonly AccessoryId[] = ['birthday_hat', 'wisdom_glasses', 'sword_badge', 'gold_crown', 'magic_wings'];
export const HATS: readonly AccessoryId[] = ['birthday_hat', 'gold_crown'];

/** הלבשת אביזר: אין שני כובעים בו־זמנית */
export function equipAccessory(equipped: AccessoryId[], id: AccessoryId): AccessoryId[] {
  const base = HATS.includes(id) ? equipped.filter((x) => !HATS.includes(x)) : equipped;
  return base.includes(id) ? base : [...base, id];
}
