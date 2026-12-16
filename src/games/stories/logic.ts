import { buildStory, STORY_NOUNS as N, TEMPLATES, type Story, type StoryExpression } from '../../content/stories';
import type { Rng } from '../../domain/rng';

/** סיפורי כפל (סעיף 9.2.3) – שלבי המצב המודרך: מה מחפשים → ביטוי → פתרון → יחידה */

export type Sought = 'total' | 'perGroup' | 'groups' | 'times';

/** מה מחפשים בסיפור, לפי סוג התבנית */
export function soughtOf(kind: Story['kind']): Sought {
  switch (kind) {
    case 'multiply':
    case 'times_more':
      return 'total';
    case 'partition':
    case 'missing_b':
      return 'perGroup';
    case 'quotition':
    case 'missing_a':
      return 'groups';
    case 'how_many_times':
      return 'times';
  }
}

export const SOUGHT_OPTIONS: readonly Sought[] = ['total', 'perGroup', 'groups'];

const box = (v: number | null) => (v === null ? '□' : String(v));
export const exprText = (e: StoryExpression) => `${box(e.left)} ${e.op} ${box(e.right)} = ${box(e.result)}`;

/** שלושה ביטויים: הנכון, חיבור במקום כפל/חילוק, ופעולה הפוכה (כפל במקום חילוק או חיסור) */
export function expressionOptions(s: Story, rng: Rng): { id: string; text: string; correct: boolean }[] {
  const e = s.expression;
  const correct = exprText(e);
  let wrong: string[];
  if (e.op === '×' && e.result === null) {
    const [x, y] = [e.left!, e.right!];
    wrong = [`${x} + ${y} = □`, `${Math.max(x, y)} − ${Math.min(x, y)} = □`];
  } else if (e.op === '÷') {
    wrong = [`${e.left} × ${e.right} = □`, `${e.left} − ${e.right} = □`];
  } else {
    const known = (e.left ?? e.right)!;
    wrong = [`${known} × ${e.result} = □`, `${e.result} − ${known} = □`];
  }
  const all = [{ id: 'right', text: correct, correct: true }, ...wrong.filter((w) => w !== correct).map((w, i) => ({ id: `w${i}`, text: w, correct: false }))];
  return rng.shuffle(all);
}

/** ארבע תשובות (2×2): לתוצאה של כפל – a+b, a×(b±1), (a±1)×b; אחרת – מסיחים סביב התשובה */
export function answerChoices(s: Story, rng: Rng): number[] {
  const { a, b, answer } = s;
  const pref = s.expression.op === '×' && s.expression.result === null ? rng.shuffle([a + b, a * (b + 1), a * (b - 1), (a + 1) * b, (a - 1) * b]) : [];
  const out: number[] = [];
  for (const v of [...pref, ...s.distractors]) if (v > 0 && v !== answer && !out.includes(v) && out.length < 3) out.push(v);
  for (let d = 1; out.length < 3; d++) {
    if (!out.includes(answer + d)) out.push(answer + d);
    else if (answer - d > 0 && !out.includes(answer - d) && out.length < 3) out.push(answer - d);
  }
  return rng.shuffle([answer, ...out]);
}

/** שם העצם של הקבוצות בכל תבנית – ליחידות המסיחות */
const GROUP_NOUN: Record<number, (typeof N)[keyof typeof N]> = {
  1: N.car, 2: N.box, 3: N.spider, 4: N.shirt, 5: N.row, 6: N.notebook, 7: N.shelf, 8: N.bed, 9: N.kid, 10: N.cube, 11: N.kid, 12: N.cookie, 13: N.row, 14: N.cake,
};

/** יחידת המידה: הנכונה ועוד אחת או שתיים מהסיפור. ״פעמים״ לשאלת ״פי כמה״ */
export function unitOptions(s: Story, rng: Rng): { id: string; label: string; correct: boolean }[] {
  const correct = s.answerNoun ? s.answerNoun.plural : 'פעמים';
  const others = [s.visual.item.plural, GROUP_NOUN[s.templateId]!.plural].filter((x, i, arr) => x !== correct && arr.indexOf(x) === i);
  return rng.shuffle([{ id: 'right', label: correct, correct: true }, ...others.map((label, i) => ({ id: `u${i}`, label, correct: false }))]);
}

/** הניקוד לסיפור: 10 בלי עזרה ובלי טעות, 5 אחרי עזרה או טעות, 0 אחרי ״להראות את הפתרון״ */
export function storyScore(s: { errors: number; help: boolean; viewed: boolean }): number {
  if (s.viewed) return 0;
  return s.errors === 0 && !s.help ? 10 : 5;
}

/**
 * סיפור למשחק (סעיף 9.2.3): a ו־b בין 1 ל־10, ו־a ≥ 2 בתבניות שדורשות זאת. a מהכפולות שנבחרו כשיש.
 * בחילוק מגרילים את הגורמים קודם, כך שהתשובה תמיד שלמה.
 */
export function gameStory(rng: Rng, templateId: number, factors: readonly number[]): Story {
  const t = TEMPLATES.find((x) => x.id === templateId)!;
  const min = t.minA ?? 1;
  const pool = factors.filter((f) => f >= min);
  const a = pool.length ? rng.pick(pool) : rng.int(min, 10);
  const b = t.fixedB ?? rng.int(1, 10);
  return buildStory(t.id, a, b);
}
