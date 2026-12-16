/** חיבור רשימה בעברית: ״א, ב ו־ג״ */
export const joinHe = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} ו${xs[xs.length - 1]}`);

/** בידוד LTR לביטוי מתמטי בתוך משפט עברי (אחרת ״7 × 8״ מוצג הפוך). רווחים לא־שבירים – ביטוי לא נשבר בין שורות. */
export const ltr = (s: string | number) => `\u2066${String(s).replace(/ /g, '\u00a0')}\u2069`;
