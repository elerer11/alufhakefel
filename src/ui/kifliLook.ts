import { kifliStageForXp } from '../domain/scoring';
import type { UserProfile } from '../domain/types';

/** המראה של קיפלי לפרופיל: שלב לפי נקודות הגדילה, אביזרים לבושים והעולם הפעיל */
export function kifliLook(p: UserProfile) {
  return { stage: kifliStageForXp(p.kifli.evolutionPoints), equipped: p.kifli.equippedAccessories, world: p.currentTheme };
}
