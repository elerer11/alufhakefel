/** דקדוק עברי: מספרים במילים והתאמת שם עצם למספר (סעיף 5.4). */

export type Gender = 'm' | 'f';

export interface Noun {
  singular: string;
  plural: string;
  gender: Gender;
  /** צורה זוגית למספר 2 (למשל ״שבועיים״), אם קיימת */
  dual?: string;
}

// צורת הספירה (נקבה, בלי שם עצם): 1–19
const F_UNITS = ['אפס', 'אחת', 'שתיים', 'שלוש', 'ארבע', 'חמש', 'שש', 'שבע', 'שמונה', 'תשע', 'עשר'];
const F_TEENS = ['', 'אחת עשרה', 'שתים עשרה', 'שלוש עשרה', 'ארבע עשרה', 'חמש עשרה', 'שש עשרה', 'שבע עשרה', 'שמונה עשרה', 'תשע עשרה'];
const M_UNITS = ['אפס', 'אחד', 'שניים', 'שלושה', 'ארבעה', 'חמישה', 'שישה', 'שבעה', 'שמונה', 'תשעה', 'עשרה'];
const M_TEENS = ['', 'אחד עשר', 'שנים עשר', 'שלושה עשר', 'ארבעה עשר', 'חמישה עשר', 'שישה עשר', 'שבעה עשר', 'שמונה עשר', 'תשעה עשר'];
const TENS = ['', '', 'עשרים', 'שלושים', 'ארבעים', 'חמישים', 'שישים', 'שבעים', 'שמונים', 'תשעים'];
const HUNDREDS = ['', 'מאה', 'מאתיים', 'שלוש מאות', 'ארבע מאות', 'חמש מאות', 'שש מאות', 'שבע מאות', 'שמונה מאות', 'תשע מאות'];

/** החלק שמתחת ל־100 כרשימת מילים (בלי ו׳ החיבור) */
function below100(n: number, g: Gender): string[] {
  const units = g === 'f' ? F_UNITS : M_UNITS;
  const teens = g === 'f' ? F_TEENS : M_TEENS;
  if (n === 0) return [];
  if (n <= 10) return [units[n]!];
  if (n < 20) return [teens[n - 10]!];
  const t = Math.floor(n / 10);
  const u = n % 10;
  return u === 0 ? [TENS[t]!] : [TENS[t]!, units[u]!];
}

/** מצרף רשימת חלקים: ו׳ החיבור לפני החלק האחרון. ״שבע מאות ארבעים ושתיים״, ״מאה ואחת״. */
function join(parts: string[]): string {
  if (parts.length <= 1) return parts.join('');
  const last = parts[parts.length - 1]!;
  return [...parts.slice(0, -1), `ו${last}`].join(' ');
}

function words(n: number, g: Gender): string {
  if (!Number.isInteger(n) || n < 0 || n > 999) throw new RangeError(`out of range: ${n}`);
  if (n === 0) return 'אפס';
  const h = Math.floor(n / 100);
  const rest = n % 100;
  const parts: string[] = [];
  if (h) parts.push(HUNDREDS[h]!);
  parts.push(...below100(rest, g));
  return join(parts);
}

/**
 * מספר במילים בצורת הספירה (נקבה): 12 → ״שתים עשרה״, 56 → ״חמישים ושש״, 100 → ״מאה״.
 * 0–999 (להקראה עד 100, ולשער ההורים עד 999).
 */
export function numberToHebrewWords(n: number): string {
  return words(n, 'f');
}

/** מספר במילים לפי מין שם העצם (בלי צורת סמיכות) */
export function numberToGenderedWords(n: number, gender: Gender): string {
  return words(n, gender);
}

/**
 * מספר + שם עצם בהתאמה מלאה:
 * 1 → ״ספר אחד״ / ״צלחת אחת״ (המספר אחרי שם העצם),
 * 2 → ״שני ספרים״ / ״שתי צלחות״ (סמיכות) או צורה זוגית אם קיימת,
 * אחרת – ״3 ספרים״ (style: 'digits') או ״שלושה ספרים״ (style: 'words').
 */
export function formatHebrewCount(n: number, noun: Noun, opts: { style?: 'digits' | 'words' } = {}): string {
  if (!Number.isInteger(n) || n < 0) throw new RangeError(`bad count ${n}`);
  if (n === 1) return `${noun.singular} ${noun.gender === 'f' ? 'אחת' : 'אחד'}`;
  if (n === 2) return noun.dual ?? `${noun.gender === 'f' ? 'שתי' : 'שני'} ${noun.plural}`;
  if (opts.style === 'words') return `${words(n, noun.gender)} ${noun.plural}`;
  return `${n} ${noun.plural}`;
}

/** הקראה: ממיר ביטוי חשבוני לטקסט קריא. משבצת חסרה מנוסחת כשאלה, בלי לחשוף תשובה. */
export function expressionToSpeech(left: number | null, op: '×' | '÷', right: number | null, result: number | null): string {
  const w = (v: number) => numberToHebrewWords(v);
  const opWord = op === '×' ? 'כפול' : 'חלקי';
  if (left === null && right !== null && result !== null) return `איזה מספר ${opWord} ${w(right)} שווה ${w(result)}?`;
  if (right === null && left !== null && result !== null) return `${w(left)} ${opWord} איזה מספר שווה ${w(result)}?`;
  if (result === null && left !== null && right !== null) return `כמה זה ${w(left)} ${opWord} ${w(right)}?`;
  throw new Error('expression must have exactly one missing value');
}
