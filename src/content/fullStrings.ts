import { he } from './he';
import { labStrings } from './he-lab';
import { gameStrings } from './he-games';
import { breakStrings } from './he-break';
import { parentStrings } from './he-parent';

export { txt } from './strings';

/**
 * הטקסט המלא: הליבה (he.ts), המעבדה ומשחקי החשיבה (he-lab.ts), לוח התרגול ומשחקי הלמידה (he-games.ts), מרכז ההפסקות ומשחקי ההפסקה (he-break.ts), ואזור ההורים ודפי ההדפסה (he-parent.ts).
 * רק המסכים שנטענים בנפרד (המעבדה, המשחקים ואזור ההורים) מייבאים את הקובץ הזה, ולכן הטקסט שלהם לא נכנס לחבילה הראשית.
 */
export const strings = { ...he, ...labStrings, ...gameStrings, ...breakStrings, ...parentStrings };
