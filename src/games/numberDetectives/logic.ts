import type { Rng } from '../../domain/rng';

/** בלשי המספרים (סעיף 9.3.8): כל הפתרונות מחושבים לפני ההצגה; פתרון יחיד בלבד. */
export interface MissingFactorPuzzle {
  level: 1;
  known: number;
  product: number;
  /** המשבצת: 'left' → □ × known = product */
  slot: 'left' | 'right';
  solutions: number[];
}

export interface TwoClueClue {
  kind: 'multiple_of' | 'between' | 'even' | 'odd' | 'ends_with';
  value: number;
  value2?: number;
}

export interface TwoCluePuzzle {
  level: 3;
  clues: TwoClueClue[];
  solutions: number[];
  answer: number;
}

export function clueHolds(c: TwoClueClue, x: number): boolean {
  switch (c.kind) {
    case 'multiple_of':
      return x % c.value === 0;
    case 'between':
      return x >= c.value && x <= (c.value2 ?? c.value);
    case 'even':
      return x % 2 === 0;
    case 'odd':
      return x % 2 === 1;
    case 'ends_with':
      return x % 10 === c.value;
  }
}

export function solveClues(clues: TwoClueClue[], lo = 1, hi = 100): number[] {
  const out: number[] = [];
  for (let x = lo; x <= hi; x++) if (clues.every((c) => clueHolds(c, x))) out.push(x);
  return out;
}

export function missingFactorPuzzle(rng: Rng): MissingFactorPuzzle {
  const a = rng.int(1, 10);
  const b = rng.int(1, 10);
  const slot = rng.next() < 0.5 ? 'left' : 'right';
  const solutions: number[] = [];
  for (let x = 0; x <= 10; x++) if (x * b === a * b) solutions.push(x);
  return { level: 1, known: b, product: a * b, slot, solutions };
}

/** בנק חידות מאומת (שימוש כשההגרלה לא נותנת פתרון יחיד) */
export const VERIFIED_BANK: TwoClueClue[][] = [
  [{ kind: 'multiple_of', value: 6 }, { kind: 'multiple_of', value: 8 }, { kind: 'between', value: 20, value2: 30 }],
  [{ kind: 'multiple_of', value: 7 }, { kind: 'between', value: 30, value2: 40 }],
  [{ kind: 'multiple_of', value: 9 }, { kind: 'even', value: 2 }, { kind: 'between', value: 40, value2: 60 }],
  [{ kind: 'multiple_of', value: 4 }, { kind: 'multiple_of', value: 5 }, { kind: 'between', value: 30, value2: 50 }],
  [{ kind: 'multiple_of', value: 3 }, { kind: 'ends_with', value: 7 }, { kind: 'between', value: 20, value2: 40 }],
];

export function twoCluePuzzle(rng: Rng): TwoCluePuzzle {
  for (let i = 0; i < 40; i++) {
    const m1 = rng.int(2, 9);
    let m2 = rng.int(2, 9);
    if (m2 === m1) m2 = m1 === 9 ? 2 : m1 + 1;
    const lo = rng.int(1, 8) * 10;
    const clues: TwoClueClue[] = [{ kind: 'multiple_of', value: m1 }, { kind: 'multiple_of', value: m2 }, { kind: 'between', value: lo, value2: lo + 10 }];
    const sol = solveClues(clues);
    if (sol.length === 1) return { level: 3, clues, solutions: sol, answer: sol[0]! };
  }
  const clues = rng.pick(VERIFIED_BANK);
  const sol = solveClues(clues);
  return { level: 3, clues, solutions: sol, answer: sol[0]! };
}

/** שלב 2: התאמת סיפור לתרגיל – שלושה ביטויים, אחד נכון, כולם בערכים שונים */
export interface StoryMatchOption {
  id: 'times' | 'plus' | 'extra';
  expr: string;
  value: number;
}

export function storyMatchOptions(a: number, b: number, rng: Rng): StoryMatchOption[] {
  const opts: StoryMatchOption[] = [
    { id: 'times', expr: `${a} × ${b}`, value: a * b },
    { id: 'plus', expr: `${a} + ${b}`, value: a + b },
    { id: 'extra', expr: `${a + 1} × ${b}`, value: (a + 1) * b },
  ];
  return rng.shuffle(opts);
}
