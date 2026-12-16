import { config } from './config';
import { addXp, type Milestone } from './scoring';
import type { ProfileEnvelope } from './types';

/** ניקוד מקומי למשימה במשחקי החשיבה ובקיפלי מתייעץ (סעיף 9.3) */
export type TaskHelp = 'independent' | 'hint' | 'viewed';

export function taskScore(help: TaskHelp): number {
  const t = config.thinkingGames;
  return help === 'independent' ? t.independent : help === 'hint' ? t.afterHint : t.viewed;
}

export const maxRoundScore = (tasks: number) => tasks * config.thinkingGames.independent;

export interface RoundInput {
  /** מזהה המשחק (משמש גם למפתח השיא) */
  game: string;
  /** כמה משימות מתמטיות הושלמו בפועל */
  mathTasks: number;
  score: number;
  /** משחק בזוג על מכשיר אחד: אין שיא, ואין נקודות לפרופיל של ילד יחיד */
  pair: boolean;
  /** מצב וקושי לשיא האישי (סעיף 9.1: ״שיא אישי לפי מצב וקושי״). ברירת מחדל: solo */
  mode?: string;
}

export interface RoundResult {
  xp: number;
  celebrations: Milestone[];
  best: number | null;
  newBest: boolean;
}

export const bestKey = (game: string, mode = 'solo') => `${game}:${mode}`;

/**
 * סיום סבב של משחק לימודי מובנה (סעיף 8.1): 5 נקודות לסבב שהושלם עם לפחות 3 משימות מתמטיות,
 * פעם אחת לסבב (הכפילות נמנעת במזהה האירוע של השמירה). קיפלי מקבל בדיוק אותה תוספת (addXp).
 * השיא האישי נשמר בנפרד ולא משנה XP. במשחק בזוג לא נרשמים נקודות ושיא.
 */
export function finishStructuredRound(env: ProfileEnvelope, r: RoundInput): RoundResult {
  if (r.pair) return { xp: 0, celebrations: [], best: null, newBest: false };
  const xp = r.mathTasks >= config.structuredRound.minMathTasks ? config.points.structuredGameRound : 0;
  const { celebrations } = addXp(env.profile, xp);
  const key = bestKey(r.game, r.mode);
  const prev = env.profile.gameHighScores[key];
  const newBest = prev === undefined || r.score > prev;
  if (newBest) env.profile.gameHighScores[key] = r.score;
  return { xp, celebrations, best: Math.max(prev ?? 0, r.score), newBest: newBest && prev !== undefined };
}
