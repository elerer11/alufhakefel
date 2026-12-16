import { config } from './config';
import type { BreakTickets, LocalDate, SessionMode, UserProfile } from './types';

export type GameId =
  | 'raceway' | 'balloons' | 'wordProblems' | 'familyMemory' | 'hundredChart'
  | 'arrayArchitects' | 'bridgeBuilder' | 'numberDetectives'
  | 'movementBreak' | 'kifliConsults' | 'teachKifli'
  | 'starCatcher' | 'breakout' | 'snake' | 'pong';

export const LEARNING_GAMES: GameId[] = ['raceway', 'balloons', 'wordProblems', 'familyMemory', 'hundredChart'];
export const THINKING_GAMES: GameId[] = ['arrayArchitects', 'bridgeBuilder', 'numberDetectives'];
export const BREAK_GAMES = ['starCatcher', 'breakout', 'snake', 'pong'] as const;
export type BreakGameId = (typeof BREAK_GAMES)[number];

/** כרטיסים פגים בחצות המקומית */
export function normalizeTickets(t: BreakTickets, today: LocalDate): BreakTickets {
  return t.date === today ? { ...t } : { available: 0, earnedToday: 0, date: today };
}

/** אילו אימונים נותנים כרטיס (בכל ציון) */
export function sessionEarnsTicket(mode: SessionMode, length: number): boolean {
  if (mode === 'FREE') return length >= config.freePracticeTicketMinLength;
  return ['NORMAL', 'SHORT', 'FOCUSED', 'TARGETED', 'ASSESSMENT_FULL', 'ASSESSMENT_PARTIAL'].includes(mode);
}

export function earnTicket(t: BreakTickets, today: LocalDate, maxPerDay: number): { tickets: BreakTickets; earned: boolean } {
  const n = normalizeTickets(t, today);
  if (n.earnedToday >= maxPerDay) return { tickets: n, earned: false };
  return { tickets: { ...n, available: n.available + 1, earnedToday: n.earnedToday + 1 }, earned: true };
}

/** כרטיס נשרף רק כשהסבב הסתיים. כניסה, יציאה מוקדמת או רענון – לא. */
export function consumeTicketOnFinishedRound(t: BreakTickets, today: LocalDate): { tickets: BreakTickets; ok: boolean } {
  const n = normalizeTickets(t, today);
  if (n.available <= 0) return { tickets: n, ok: false };
  return { tickets: { ...n, available: n.available - 1 }, ok: true };
}

export type LockState = { locked: false } | { locked: true; reason: 'xp'; remaining: number } | { locked: true; reason: 'no_ticket' };

/** לימוד, משחקי למידה, משחקי חשיבה, המעבדה והפסקת תנועה לעולם לא ננעלים. */
export function gameLockState(game: GameId, profile: Pick<UserProfile, 'totalXp' | 'breakTickets'>, today: LocalDate): LockState {
  if (!(BREAK_GAMES as readonly string[]).includes(game)) return { locked: false };
  const need = config.unlocks[game as BreakGameId];
  if (profile.totalXp < need) return { locked: true, reason: 'xp', remaining: need - profile.totalXp };
  if (normalizeTickets(profile.breakTickets, today).available <= 0) return { locked: true, reason: 'no_ticket' };
  return { locked: false };
}
