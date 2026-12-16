import { useState } from 'react';
import type { TaskHelp } from '../domain/structuredRound';

/** מצב העזרה במשימה: רמז → 5, צפייה בפתרון → 0, אחרת 10 */
export function useTaskHelp() {
  const [hint, setHint] = useState(false);
  const [viewed, setViewed] = useState(false);
  const help: TaskHelp = viewed ? 'viewed' : hint ? 'hint' : 'independent';
  return { hint, viewed, help, showHint: () => setHint(true), view: () => setViewed(true) };
}

