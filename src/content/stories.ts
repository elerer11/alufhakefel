import { generateMathDistractors } from '../domain/distractors';
import { formatHebrewCount, numberToGenderedWords, type Gender, type Noun } from '../domain/hebrew';
import type { Rng } from '../domain/rng';

/**
 * 14 תבניות סיפור (סעיף 9.2.3), לכל אחת נוסח רגיל ונוסח חלופי.
 * מוסכמה: a × b = a קבוצות של b. בחילוק מגרילים את הגורמים קודם (n = a × b), כך שהתשובה שלמה.
 * הטקסט לתצוגה משתמש בספרות; טקסט ההקראה בונה את המספרים במילים, בהתאמת מין.
 */
const N = {
  car: { singular: 'מכונית', plural: 'מכוניות', gender: 'f' },
  wheel: { singular: 'גלגל', plural: 'גלגלים', gender: 'm' },
  box: { singular: 'קופסה', plural: 'קופסאות', gender: 'f' },
  apple: { singular: 'תפוח', plural: 'תפוחים', gender: 'm' },
  spider: { singular: 'עכביש', plural: 'עכבישים', gender: 'm' },
  leg: { singular: 'רגל', plural: 'רגליים', gender: 'f' },
  shirt: { singular: 'חולצה', plural: 'חולצות', gender: 'f' },
  button: { singular: 'כפתור', plural: 'כפתורים', gender: 'm' },
  row: { singular: 'שורה', plural: 'שורות', gender: 'f' },
  seat: { singular: 'מושב', plural: 'מושבים', gender: 'm' },
  chair: { singular: 'כיסא', plural: 'כיסאות', gender: 'm' },
  notebook: { singular: 'מחברת', plural: 'מחברות', gender: 'f' },
  shekel: { singular: 'שקל', plural: 'שקלים', gender: 'm' },
  shelf: { singular: 'מדף', plural: 'מדפים', gender: 'm' },
  book: { singular: 'ספר', plural: 'ספרים', gender: 'm' },
  bed: { singular: 'ערוגה', plural: 'ערוגות', gender: 'f' },
  flower: { singular: 'פרח', plural: 'פרחים', gender: 'm' },
  sticker: { singular: 'מדבקה', plural: 'מדבקות', gender: 'f' },
  cube: { singular: 'קובייה', plural: 'קוביות', gender: 'f' },
  card: { singular: 'קלף', plural: 'קלפים', gender: 'm' },
  kid: { singular: 'ילד', plural: 'ילדים', gender: 'm' },
  cookie: { singular: 'עוגייה', plural: 'עוגיות', gender: 'f' },
  bag: { singular: 'שקית', plural: 'שקיות', gender: 'f' },
  tile: { singular: 'אריח', plural: 'אריחים', gender: 'm' },
  tray: { singular: 'מגש', plural: 'מגשים', gender: 'm' },
  cake: { singular: 'עוגה', plural: 'עוגות', gender: 'f' },
} satisfies Record<string, Noun>;
export const STORY_NOUNS = N;

export type StoryKind = 'multiply' | 'times_more' | 'how_many_times' | 'partition' | 'quotition' | 'missing_b' | 'missing_a';

export interface StoryExpression {
  /** a × b = n, או n ÷ x = y. ערך null הוא המשבצת החסרה */
  left: number | null;
  op: '×' | '÷';
  right: number | null;
  result: number | null;
}

export interface Story {
  templateId: number;
  kind: StoryKind;
  a: number;
  b: number;
  n: number;
  text: string;
  altText: string;
  speech: string;
  altSpeech: string;
  question: string;
  expression: StoryExpression;
  answer: number;
  /** יחידת התשובה (null בשאלת ״פי כמה״) */
  answerNoun: Noun | null;
  answerText: string;
  explanation: string;
  /** ציור: groups קבוצות של perGroup. hidden – מה מוסתר עד העזרה, כדי שהציור לא יגלה את התשובה */
  visual: { groups: number; perGroup: number; item: Noun; hidden: 'none' | 'groups' | 'perGroup' };
  distractors: number[];
}

type Style = 'digits' | 'words';
const agree = (n: number, sg: string, pl: string) => (n === 1 ? sg : pl);

interface Tpl {
  id: number;
  kind: StoryKind;
  /** אילוצים על a, b */
  fixedB?: number;
  minA?: number;
  /** num – מספר בלי שם עצם (מין לפי ההקשר); pre – מספר עם תחילית (״ב־3״ / ״בשלוש״) */
  build(a: number, b: number, n: number, c: (k: number, noun: Noun) => string, num: (k: number, g: Gender) => string, pre: (p: string, k: number, g: Gender) => string): { text: string; alt: string };
  answerNoun: Noun | null;
  visualItem: Noun;
  expr(a: number, b: number, n: number): StoryExpression;
  answer(a: number, b: number, n: number): number;
  hidden: 'none' | 'groups' | 'perGroup';
  explain(a: number, b: number, n: number): string;
}

export const TEMPLATES: Tpl[] = [
  {
    id: 1, kind: 'multiply', fixedB: 4, answerNoun: N.wheel, visualItem: N.wheel, hidden: 'none',
    build: (a, b, _n, c) => ({
      text: `על הכביש ${c(a, N.car)}, ולכל מכונית ${c(b, N.wheel)} על הכביש. כמה גלגלים נוגעים בכביש?`,
      alt: `בחניון ${agree(a, 'עומדת', 'עומדות')} ${c(a, N.car)}. לכל מכונית ${c(b, N.wheel)}. כמה גלגלים יש בסך הכול?`,
    }),
    expr: (a, b) => ({ left: a, op: '×', right: b, result: null }),
    answer: (a, b) => a * b,
    explain: (a, b) => `${a} קבוצות של ${b} גלגלים: ${a} × ${b} = ${a * b}`,
  },
  {
    id: 2, kind: 'multiply', answerNoun: N.apple, visualItem: N.apple, hidden: 'none',
    build: (a, b, _n, c) => ({
      text: `יש ${c(a, N.box)}, ובכל קופסה ${c(b, N.apple)}. כמה תפוחים יש בסך הכול?`,
      alt: `סבתא סידרה ${c(b, N.apple)} בכל קופסה, ומילאה ${c(a, N.box)}. כמה תפוחים סידרה סבתא?`,
    }),
    expr: (a, b) => ({ left: a, op: '×', right: b, result: null }),
    answer: (a, b) => a * b,
    explain: (a, b) => `${a} קופסאות, ובכל אחת ${b}: ${a} × ${b} = ${a * b}`,
  },
  {
    id: 3, kind: 'multiply', fixedB: 8, answerNoun: N.leg, visualItem: N.leg, hidden: 'none',
    build: (a, b, _n, c) => ({
      text: `בגינה ${c(a, N.spider)}, ולכל עכביש ${c(b, N.leg)}. כמה רגליים יש בסך הכול?`,
      alt: `על הקיר ${agree(a, 'טייל', 'טיילו')} ${c(a, N.spider)}. לכל עכביש ${c(b, N.leg)}. כמה רגליים טיילו על הקיר?`,
    }),
    expr: (a, b) => ({ left: a, op: '×', right: b, result: null }),
    answer: (a, b) => a * b,
    explain: (a, b) => `${a} עכבישים, לכל אחד ${b} רגליים: ${a} × ${b} = ${a * b}`,
  },
  {
    id: 4, kind: 'multiply', answerNoun: N.button, visualItem: N.button, hidden: 'none',
    build: (a, b, _n, c) => ({
      text: `יש ${c(a, N.shirt)}, ועל כל חולצה ${c(b, N.button)}. כמה כפתורים יש בסך הכול?`,
      alt: `אמא תפרה ${c(b, N.button)} על כל חולצה, ובסוף ${agree(a, 'הייתה', 'היו')} ${c(a, N.shirt)} ${agree(a, 'מוכנה', 'מוכנות')}. כמה כפתורים תפרה?`,
    }),
    expr: (a, b) => ({ left: a, op: '×', right: b, result: null }),
    answer: (a, b) => a * b,
    explain: (a, b) => `${a} חולצות, על כל אחת ${b} כפתורים: ${a} × ${b} = ${a * b}`,
  },
  {
    id: 5, kind: 'multiply', answerNoun: N.seat, visualItem: N.seat, hidden: 'none',
    build: (a, b, _n, c) => ({
      text: `באולם ${c(a, N.row)}, ובכל שורה ${c(b, N.seat)}. כמה מושבים יש באולם?`,
      alt: `המורה סידרה את הכיתה כך: ${c(a, N.row)}, ובכל שורה ${c(b, N.chair)}. כמה כיסאות יש בכיתה?`,
    }),
    expr: (a, b) => ({ left: a, op: '×', right: b, result: null }),
    answer: (a, b) => a * b,
    explain: (a, b) => `${a} שורות של ${b}: ${a} × ${b} = ${a * b}`,
  },
  {
    id: 6, kind: 'multiply', answerNoun: N.shekel, visualItem: N.shekel, hidden: 'none',
    build: (a, b, _n, c) => ({
      text: `קנינו ${c(a, N.notebook)}. כל מחברת עולה ${c(b, N.shekel)}. כמה שקלים שילמנו בסך הכול?`,
      alt: `מחברת עולה ${c(b, N.shekel)}. בחנות קנו ${c(a, N.notebook)}. כמה שקלים עלה הכול?`,
    }),
    expr: (a, b) => ({ left: a, op: '×', right: b, result: null }),
    answer: (a, b) => a * b,
    explain: (a, b) => `${a} מחברות, כל אחת ${b} שקלים: ${a} × ${b} = ${a * b} שקלים`,
  },
  {
    id: 7, kind: 'multiply', answerNoun: N.book, visualItem: N.book, hidden: 'none',
    build: (a, b, _n, c) => ({
      text: `בספרייה ${c(a, N.shelf)} ${agree(a, 'מלא', 'מלאים')}, ועל כל מדף ${c(b, N.book)}. כמה ספרים יש יחד?`,
      alt: `על כל מדף בארון ${agree(b, 'עומד', 'עומדים')} ${c(b, N.book)}. בארון ${c(a, N.shelf)}. כמה ספרים יש בארון?`,
    }),
    expr: (a, b) => ({ left: a, op: '×', right: b, result: null }),
    answer: (a, b) => a * b,
    explain: (a, b) => `${a} מדפים, על כל אחד ${b} ספרים: ${a} × ${b} = ${a * b}`,
  },
  {
    id: 8, kind: 'multiply', answerNoun: N.flower, visualItem: N.flower, hidden: 'none',
    build: (a, b, _n, c) => ({
      text: `בגינה ${c(a, N.bed)}, ובכל ערוגה ${c(b, N.flower)}. כמה פרחים יש בגינה?`,
      alt: `נועה שתלה ${c(b, N.flower)} בכל ערוגה, ומילאה כך ${c(a, N.bed)}. כמה פרחים שתלה?`,
    }),
    expr: (a, b) => ({ left: a, op: '×', right: b, result: null }),
    answer: (a, b) => a * b,
    explain: (a, b) => `${a} ערוגות, בכל אחת ${b} פרחים: ${a} × ${b} = ${a * b}`,
  },
  {
    id: 9, kind: 'times_more', minA: 2, answerNoun: N.sticker, visualItem: N.sticker, hidden: 'none',
    build: (a, b, _n, c, num) => ({
      text: `לדנה ${c(b, N.sticker)}, ולרוני פי ${num(a, 'm')} ממנה. כמה מדבקות יש לרוני?`,
      alt: `לרוני פי ${num(a, 'm')} מדבקות מאשר לדנה. לדנה ${c(b, N.sticker)}. כמה מדבקות יש לרוני?`,
    }),
    expr: (a, b) => ({ left: a, op: '×', right: b, result: null }),
    answer: (a, b) => a * b,
    explain: (a, b) => `פי ${a} מ־${b} זה ${a} קבוצות של ${b}: ${a} × ${b} = ${a * b}`,
  },
  {
    id: 10, kind: 'how_many_times', minA: 2, answerNoun: null, visualItem: N.cube, hidden: 'groups',
    build: (_a, b, n, c) => ({
      text: `בקופסה הגדולה ${c(n, N.cube)}, ובקטנה ${c(b, N.cube)}. פי כמה יותר קוביות יש בקופסה הגדולה?`,
      alt: `במגדל של יואב ${c(n, N.cube)}, ובמגדל של מיה ${c(b, N.cube)}. פי כמה יותר קוביות יש במגדל של יואב?`,
    }),
    expr: (_a, b, n) => ({ left: n, op: '÷', right: b, result: null }),
    answer: (a) => a,
    explain: (a, b, n) => `כמה קבוצות של ${b} יש ב־${n}? ${n} ÷ ${b} = ${a}, כי ${a} × ${b} = ${n}`,
  },
  {
    id: 11, kind: 'partition', minA: 2, answerNoun: N.card, visualItem: N.card, hidden: 'perGroup',
    build: (a, _b, n, c) => ({
      text: `מחלקים ${c(n, N.card)} שווה בשווה בין ${c(a, N.kid)}. כמה קלפים מקבל כל ילד?`,
      alt: `${c(a, N.kid)} קיבלו יחד ${c(n, N.card)}, וחילקו אותם שווה בשווה. כמה קלפים קיבל כל ילד?`,
    }),
    expr: (a, _b, n) => ({ left: n, op: '÷', right: a, result: null }),
    answer: (_a, b) => b,
    explain: (a, b, n) => `${n} קלפים ל־${a} ילדים: ${n} ÷ ${a} = ${b}, כי ${a} × ${b} = ${n}`,
  },
  {
    id: 12, kind: 'quotition', answerNoun: N.bag, visualItem: N.cookie, hidden: 'groups',
    build: (_a, b, n, c) => ({
      text: `אורזים ${c(n, N.cookie)} בשקיות, ${c(b, N.cookie)} בכל שקית. כמה שקיות מלאות יהיו?`,
      alt: `יש לנו ${c(n, N.cookie)}. בכל שקית ${agree(b, 'נכנסת', 'נכנסות')} ${c(b, N.cookie)}. כמה שקיות נמלא?`,
    }),
    expr: (_a, b, n) => ({ left: n, op: '÷', right: b, result: null }),
    answer: (a) => a,
    explain: (a, b, n) => `כמה פעמים ${b} נכנס ב־${n}? ${n} ÷ ${b} = ${a}, כי ${a} × ${b} = ${n}`,
  },
  {
    id: 13, kind: 'missing_b', minA: 2, answerNoun: N.tile, visualItem: N.tile, hidden: 'perGroup',
    build: (a, _b, n, c, _num, pre) => ({
      text: `במלבן יש ${c(n, N.tile)}, מסודרים ${pre('ב', a, 'f')} שורות שוות. כמה אריחים יש בכל שורה?`,
      alt: `${c(n, N.tile)} סודרו ${pre('ב', a, 'f')} שורות שוות ויצרו מלבן. כמה אריחים בכל שורה?`,
    }),
    expr: (a, _b, n) => ({ left: a, op: '×', right: null, result: n }),
    answer: (_a, b) => b,
    explain: (a, b, n) => `${a} שורות של כמה נותנות ${n}? ${a} × ${b} = ${n}`,
  },
  {
    id: 14, kind: 'missing_a', answerNoun: N.tray, visualItem: N.cake, hidden: 'groups',
    build: (_a, b, n, c) => ({
      text: `על כל מגש ${c(b, N.cake)}, ויש ${c(n, N.cake)}. כמה מגשים מלאים יש?`,
      alt: `האופה סידר ${c(n, N.cake)} על מגשים, ${c(b, N.cake)} בכל מגש. כמה מגשים מילא?`,
    }),
    expr: (_a, b, n) => ({ left: null, op: '×', right: b, result: n }),
    answer: (a) => a,
    explain: (a, b, n) => `כמה מגשים של ${b} נותנים ${n}? ${a} × ${b} = ${n}`,
  },
];

/** בונה סיפור מתבנית ומגורמים נתונים (לבדיקות) */
export function buildStory(templateId: number, a: number, b: number): Story {
  const t = TEMPLATES.find((x) => x.id === templateId);
  if (!t) throw new Error(`no template ${templateId}`);
  if (t.fixedB !== undefined && b !== t.fixedB) throw new Error(`template ${templateId} requires b=${t.fixedB}`);
  if (t.minA !== undefined && a < t.minA) throw new Error(`template ${templateId} requires a ≥ ${t.minA}`);
  const n = a * b;
  const render = (style: Style) =>
    t.build(
      a,
      b,
      n,
      (k, noun) => formatHebrewCount(k, noun, { style }),
      (k, g) => (style === 'words' ? numberToGenderedWords(k, g) : String(k)),
      (p, k, g) => (style === 'words' ? `${p}${numberToGenderedWords(k, g)}` : `${p}־${k}`),
    );
  const shown = render('digits');
  const spoken = render('words');
  const answer = t.answer(a, b, n);
  const visual = { groups: a, perGroup: b, item: t.visualItem, hidden: t.hidden };
  const answerText = t.answerNoun ? formatHebrewCount(answer, t.answerNoun) : `פי ${answer}`;
  // מסיחים בהקשר הסיפור: a+b, a×(b±1), (a±1)×b למכפלה; סביב התשובה בחילוק/גורם חסר
  const { distractors } = generateMathDistractors({ a, b, answer });
  return {
    templateId,
    kind: t.kind,
    a,
    b,
    n,
    text: shown.text,
    altText: shown.alt,
    speech: spoken.text,
    altSpeech: spoken.alt,
    question: shown.text.slice(shown.text.lastIndexOf('.') + 1).trim(),
    expression: t.expr(a, b, n),
    answer,
    answerNoun: t.answerNoun,
    answerText,
    explanation: t.explain(a, b, n),
    visual,
    distractors,
  };
}

/** הגרלת סיפור: בחילוק מגרילים את הגורמים קודם, כך שהתשובה תמיד שלמה */
export function randomStory(rng: Rng, templateId?: number, factors?: number[]): Story {
  const t = templateId !== undefined ? TEMPLATES.find((x) => x.id === templateId)! : rng.pick(TEMPLATES);
  const pool = factors?.length ? factors : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  const aPool = pool.filter((x) => x >= (t.minA ?? 1));
  const a = aPool.length ? rng.pick(aPool) : Math.max(t.minA ?? 1, rng.int(2, 10));
  const b = t.fixedB ?? rng.int(1, 10);
  return buildStory(t.id, a, b);
}

/** ערך הביטוי – לבדיקת עקביות */
export function solveExpression(e: StoryExpression): number {
  if (e.op === '×') {
    if (e.result === null) return e.left! * e.right!;
    if (e.left === null) return e.result / e.right!;
    return e.result / e.left;
  }
  if (e.result === null) return e.left! / e.right!;
  throw new Error('unsupported');
}
