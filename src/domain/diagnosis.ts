import { reverseDigits } from './distractors';
import { FACTS } from './facts';

/**
 * אבחון תשובה (סעיף 6.2). המוסכמה: a × b = a שורות של b (לפי הסדר שהוצג).
 * תמיד בודקים נכונות קודם. הסבר ספציפי רק כשהוא מתאים בדיוק לתשובה שניתנה.
 */
export type DiagnosisKind =
  | 'correct'
  | 'addition'
  | 'missing_group'
  | 'extra_group'
  | 'missing_in_group'
  | 'extra_in_group'
  | 'digit_reversal'
  | 'table_confusion'
  | 'ambiguous'
  | 'general';

export interface Diagnosis {
  kind: DiagnosisKind;
  a: number;
  b: number;
  answer: number;
  product: number;
  /** כל ההסברים הספציפיים שהתאימו (ב־ambiguous – יותר מאחד) */
  matches: Exclude<DiagnosisKind, 'correct' | 'table_confusion' | 'ambiguous' | 'general'>[];
  /** ב־missing_group: מספר השורות שהתשובה מייצגת, והצעד להשלמה (48 + 8 = □) */
  rowsShown?: number;
  completionStep?: { from: number; add: number; to: number };
  /** ב־table_confusion: הזוג שהתשובה היא המכפלה שלו (שורות × עמודות) */
  confusedWith?: { rows: number; cols: number };
}

type Specific = Diagnosis['matches'][number];

export function diagnoseAnswer(a: number, b: number, answer: number): Diagnosis {
  const product = a * b;
  const base = { a, b, answer, product };
  if (answer === product) return { ...base, kind: 'correct', matches: [] };

  const matches: Specific[] = [];
  if (answer === a + b) matches.push('addition');
  if (a >= 1 && answer === (a - 1) * b) matches.push('missing_group');
  if (answer === (a + 1) * b) matches.push('extra_group');
  if (b >= 1 && answer === a * (b - 1)) matches.push('missing_in_group');
  if (answer === a * (b + 1)) matches.push('extra_in_group');
  if (reverseDigits(product) === answer) matches.push('digit_reversal');

  if (matches.length > 1) return { ...base, kind: 'ambiguous', matches };
  if (matches.length === 1) {
    const kind = matches[0]!;
    const d: Diagnosis = { ...base, kind, matches };
    if (kind === 'missing_group') {
      d.rowsShown = a - 1;
      d.completionStep = { from: answer, add: b, to: product };
    }
    if (kind === 'extra_group') d.rowsShown = a + 1;
    return d;
  }
  const confusion = findTableConfusion(a, b, answer);
  if (confusion) return { ...base, kind: 'table_confusion', matches: [], confusedWith: confusion };
  return { ...base, kind: 'general', matches: [] };
}

/** מכפלה של זוג אחר בלוח. מעדיפים זוג ששונה מהמקורי בגורם אחד בלבד, ואחר כך הקרוב ביותר. */
function findTableConfusion(a: number, b: number, answer: number): { rows: number; cols: number } | null {
  const options = FACTS.filter((f) => f.product === answer && !(f.a === Math.min(a, b) && f.b === Math.max(a, b)));
  if (options.length === 0) return null;
  const score = (x: number, y: number) => Math.abs(x - a) + Math.abs(y - b);
  let best: { rows: number; cols: number } | null = null;
  for (const f of options) {
    for (const [r, c] of [[f.a, f.b], [f.b, f.a]] as const) {
      if (!best || score(r, c) < score(best.rows, best.cols)) best = { rows: r, cols: c };
    }
  }
  return best;
}

/**
 * דפוס טעות להורה – רק השערה, ורק כשחזר ב־>= minQuestions שאלות שונות.
 */
export function errorPatterns(diagnoses: Array<{ questionId: string; diagnosis: Diagnosis }>, minQuestions: number): Array<{ kind: Specific | 'table_confusion'; examples: Diagnosis[] }> {
  const by = new Map<Specific | 'table_confusion', Map<string, Diagnosis>>();
  for (const { questionId, diagnosis } of diagnoses) {
    const kinds: Array<Specific | 'table_confusion'> = diagnosis.kind === 'table_confusion' ? ['table_confusion'] : diagnosis.kind === 'ambiguous' || diagnosis.kind === 'correct' || diagnosis.kind === 'general' ? [] : [diagnosis.kind];
    for (const k of kinds) {
      if (!by.has(k)) by.set(k, new Map());
      by.get(k)!.set(questionId, diagnosis);
    }
  }
  return [...by.entries()].filter(([, m]) => m.size >= minQuestions).map(([kind, m]) => ({ kind, examples: [...m.values()].slice(0, 3) }));
}
