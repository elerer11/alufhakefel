import type { SessionQuestion } from '../domain/types';

/** המכפלה שבתרגיל (בחילוק – המחולק) */
export const productOf = (q: SessionQuestion) => q.displayA * q.displayB;

/** ביטוי התרגיל כטקסט (בלי התשובה) – להקראה ולתיאורים */
export function expressionText(q: SessionQuestion, answer: number | null): string {
  const box = answer === null ? '□' : String(answer);
  switch (q.kind) {
    case 'divide':
      return `${productOf(q)} ÷ ${q.displayA} = ${box}`;
    case 'missing_a':
      return `${box} × ${q.displayB} = ${productOf(q)}`;
    case 'missing_b':
      return `${q.displayA} × ${box} = ${productOf(q)}`;
    default:
      return `${q.displayA} × ${q.displayB} = ${box}`;
  }
}

