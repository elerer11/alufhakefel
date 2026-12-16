import { strings } from '../../content/fullStrings';
import { gameLockState, type BreakGameId } from '../../domain/breakTickets';
import type { UserProfile } from '../../domain/types';

/** הסיבה שאי אפשר להתחיל משחק הפסקה (חסרות נקודות או אין כרטיס), או null כשאפשר */
export function breakLockReason(game: BreakGameId, p: UserProfile, today: string): string | null {
  const st = gameLockState(game, p, today);
  if (!st.locked) return null;
  return st.reason === 'xp' ? strings.breaks.lockedXp(st.remaining) : strings.breaks.lockedTicket;
}
