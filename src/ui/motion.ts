/** תנועה מופחתת: מצב רגוע, העדפה בהגדרות, או הגדרת המערכת */
export const reducedMotion = (calm: boolean, pref: boolean) => calm || pref || (typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
