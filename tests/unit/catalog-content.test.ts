/** בדיקות 1–5: קטלוג, מסיחים, תוכן (סיפורים, מלבנים, בלשים), מספרים במילים, אבחון. */
import { describe, expect, it } from 'vitest';
import { allOrderedFacts, FACTS, getFactFamily, pairKey, tierOf } from '../../src/domain/facts';
import { generateMathDistractors } from '../../src/domain/distractors';
import { createRng } from '../../src/domain/rng';
import { buildStory, solveExpression, TEMPLATES, STORY_NOUNS } from '../../src/content/stories';
import { formatHebrewCount, numberToHebrewWords, expressionToSpeech } from '../../src/domain/hebrew';
import { diagnoseAnswer } from '../../src/domain/diagnosis';
import { DIAGNOSIS_SCENARIOS, KIFLI_LINES } from '../../src/content/feedback';
import { strings } from '../../src/content/fullStrings';
import { checkRectangle, distinctRectangles, allRectangles } from '../../src/games/arrayArchitects/logic';
import { twoCluePuzzle, missingFactorPuzzle, solveClues, VERIFIED_BANK } from '../../src/games/numberDetectives/logic';
import { getTailoredStrategies } from '../../src/domain/strategies';

describe('1. catalog', () => {
  it('has 55 min_max keys, 100 orders and tiers 19/15/11/10', () => {
    expect(FACTS).toHaveLength(55);
    expect(new Set(FACTS.map((f) => f.key)).size).toBe(55);
    expect(FACTS.every((f) => f.key === `${Math.min(f.a, f.b)}_${Math.max(f.a, f.b)}`)).toBe(true);
    const ordered = allOrderedFacts();
    expect(ordered).toHaveLength(100);
    expect(new Set(ordered.map((o) => o.key)).size).toBe(55);
    expect(pairKey(8, 7)).toBe('7_8');
    const count = (t: number) => FACTS.filter((f) => f.tier === t).length;
    expect([count(1), count(2), count(3), count(4)]).toEqual([19, 15, 11, 10]);
    expect(tierOf(6, 6)).toBe(4);
    expect(tierOf(9, 10)).toBe(1);
    expect(tierOf(5, 9)).toBe(2);
    expect(tierOf(4, 8)).toBe(3);
  });
  it('fact families have 4 members (3 for squares) and no division by zero', () => {
    expect(getFactFamily('4_6').map((m) => m.text)).toEqual(['4 × 6 = 24', '6 × 4 = 24', '24 ÷ 4 = 6', '24 ÷ 6 = 4']);
    // האפיון אומר ״שלוש אם a=b״, אבל בריבוע יש רק שתי עובדות שונות: 7×7=49 ו־49÷7=7 (ראו DECISIONS.md)
    expect(getFactFamily('7_7').map((m) => m.text)).toEqual(['7 × 7 = 49', '49 ÷ 7 = 7']);
    for (const f of FACTS) for (const m of getFactFamily(f.key)) if (m.kind === 'divide') expect(m.y).toBeGreaterThan(0);
  });
});

describe('2. distractors', () => {
  const check = (a: number, b: number, answer: number, rngSeed?: number) => {
    const r = generateMathDistractors({ a, b, answer }, rngSeed === undefined ? undefined : createRng(rngSeed));
    expect(r.distractors).toHaveLength(3);
    expect(new Set(r.options).size).toBe(4);
    expect(r.options).toContain(answer);
    for (const d of r.distractors) {
      expect(Number.isInteger(d)).toBe(true);
      expect(d).toBeGreaterThan(0);
      expect(d).not.toBe(answer);
    }
    return r;
  };
  it('is valid for all 100 facts', () => {
    for (const { a, b } of allOrderedFacts()) check(a, b, a * b, a * 10 + b);
  });
  it('handles edge cases: 1, 2, 9, 10, squares, base 1, answer 100, exact division, zero enrichment', () => {
    check(1, 1, 1);
    check(1, 2, 2);
    check(2, 2, 4);
    check(9, 9, 81);
    check(10, 10, 100);
    check(9, 10, 90);
    // חילוק מדויק: 56 ÷ 7 = 8
    check(7, 8, 8);
    check(10, 10, 10);
    // העשרת אפס: 0 × 7 = 0 – המסיחים חיוביים בלבד
    const z = generateMathDistractors({ a: 0, b: 7, answer: 0 });
    expect(z.distractors.every((d) => d > 0)).toBe(true);
    expect(z.distractors).toHaveLength(3);
  });
  it('is deterministic without rng and shuffles position with rng', () => {
    expect(generateMathDistractors({ a: 7, b: 8, answer: 56 })).toEqual(generateMathDistractors({ a: 7, b: 8, answer: 56 }));
    const positions = new Set<number>();
    for (let s = 0; s < 40; s++) positions.add(generateMathDistractors({ a: 7, b: 8, answer: 56 }, createRng(s)).options.indexOf(56));
    expect(positions.size).toBeGreaterThan(2);
  });
  it('uses mathematical context (7×8)', () => {
    const d = generateMathDistractors({ a: 7, b: 8, answer: 56 }).distractors;
    expect(d).toEqual([49, 63, 48]);
  });
});

describe('3. stories, rectangles, detectives', () => {
  it('has 14 templates, each with a natural alternate wording', () => {
    expect(TEMPLATES).toHaveLength(14);
    for (const t of TEMPLATES) {
      const a = Math.max(t.minA ?? 1, 3);
      const s = buildStory(t.id, a, t.fixedB ?? 6);
      expect(s.altText).not.toBe(s.text);
    }
  });
  it('every template, every valid (a,b): integer answers, consistent expression, picture and speech', () => {
    for (const t of TEMPLATES) {
      for (let a = t.minA ?? 1; a <= 10; a++) {
        for (const b of t.fixedB ? [t.fixedB] : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]) {
          const s = buildStory(t.id, a, b);
          expect(Number.isInteger(s.answer)).toBe(true);
          expect(solveExpression(s.expression)).toBe(s.answer);
          expect(s.visual.groups * s.visual.perGroup).toBe(s.n);
          expect(s.n).toBe(a * b);
          // a × b = a קבוצות של b
          expect(s.visual.groups).toBe(a);
          expect(s.speech).not.toMatch(/\d/);
          expect(s.altSpeech).not.toMatch(/\d/);
          // בגורם חסר / חילוק, הציור לא מגלה את התשובה
          if (['partition', 'missing_b'].includes(s.kind)) expect(s.visual.hidden).toBe('perGroup');
          if (['quotition', 'missing_a', 'how_many_times'].includes(s.kind)) expect(s.visual.hidden).toBe('groups');
          expect(s.distractors).not.toContain(s.answer);
          expect(s.text).not.toMatch(/(?<![\dפי־] ?)\b[12] [א-ת]/); // אין ״1 מכוניות״ או ״2 ספרים״
        }
      }
    }
  });
  it('uses correct grammar for 1 and 2 (number, gender)', () => {
    expect(buildStory(1, 1, 4).text).toContain('מכונית אחת');
    expect(buildStory(1, 2, 4).text).toContain('שתי מכוניות');
    expect(buildStory(1, 2, 4).speech).toContain('ארבעה גלגלים');
    expect(buildStory(1, 3, 4).speech).toContain('שלוש מכוניות');
    expect(buildStory(2, 3, 1).text).toContain('תפוח אחד');
    expect(buildStory(2, 3, 2).text).toContain('שני תפוחים');
    expect(buildStory(4, 1, 3).altText).toContain('הייתה חולצה אחת מוכנה');
    expect(buildStory(7, 1, 5).text).toContain('מדף אחד מלא');
    expect(buildStory(7, 3, 1).altText).toContain('עומד ספר אחד');
    expect(buildStory(9, 3, 5).speech).toContain('פי שלושה');
    expect(buildStory(13, 3, 4).speech).toContain('בשלוש שורות');
    expect(buildStory(12, 4, 1).altText).toContain('נכנסת עוגייה אחת');
    expect(formatHebrewCount(1, STORY_NOUNS.cookie)).toBe('עוגייה אחת');
    expect(formatHebrewCount(2, STORY_NOUNS.cookie)).toBe('שתי עוגיות');
    expect(formatHebrewCount(2, STORY_NOUNS.book)).toBe('שני ספרים');
    expect(formatHebrewCount(1, STORY_NOUNS.book)).toBe('ספר אחד');
    expect(formatHebrewCount(5, STORY_NOUNS.book, { style: 'words' })).toBe('חמישה ספרים');
    expect(formatHebrewCount(12, STORY_NOUNS.cookie, { style: 'words' })).toBe('שתים עשרה עוגיות');
    expect(formatHebrewCount(12, STORY_NOUNS.book, { style: 'words' })).toBe('שנים עשר ספרים');
    expect(formatHebrewCount(2, { singular: 'שבוע', plural: 'שבועות', gender: 'm', dual: 'שבועיים' })).toBe('שבועיים');
  });
  it('decomposes 24 tiles into rectangles and never rejects a valid one', () => {
    expect(allRectangles(24).map((r) => `${r.rows}x${r.cols}`)).toEqual(['3x8', '4x6', '6x4', '8x3']);
    expect(distinctRectangles(24).map((r) => `${r.rows}x${r.cols}`)).toEqual(['3x8', '4x6']);
    const found = [{ rows: 3, cols: 8 }];
    expect(checkRectangle({ rows: 8, cols: 3 }, 24, found)).toEqual({ valid: true, rotatedOf: { rows: 3, cols: 8 }, isNew: false });
    expect(checkRectangle({ rows: 4, cols: 6 }, 24, found)).toMatchObject({ valid: true, isNew: true });
    expect(checkRectangle({ rows: 5, cols: 5 }, 24, found)).toEqual({ valid: false, reason: 'wrong_count' });
    expect(checkRectangle({ rows: 2, cols: 12 }, 24, found)).toEqual({ valid: false, reason: 'side_out_of_range' });
  });
  it('1,000 detective puzzles (fixed seed) all have exactly one solution', () => {
    const rng = createRng(12345);
    for (let i = 0; i < 1000; i++) {
      const p = twoCluePuzzle(rng);
      expect(p.solutions).toEqual([p.answer]);
      expect(solveClues(p.clues)).toEqual([p.answer]);
      const m = missingFactorPuzzle(rng);
      expect(m.solutions).toHaveLength(1);
    }
    for (const bank of VERIFIED_BANK) expect(solveClues(bank)).toHaveLength(1);
    expect(solveClues(VERIFIED_BANK[0]!)).toEqual([24]);
  });
});

describe('4. numbers in words', () => {
  const expected: Record<number, string> = {
    0: 'אפס', 1: 'אחת', 2: 'שתיים', 3: 'שלוש', 4: 'ארבע', 5: 'חמש', 6: 'שש', 7: 'שבע', 8: 'שמונה', 9: 'תשע', 10: 'עשר',
    11: 'אחת עשרה', 12: 'שתים עשרה', 13: 'שלוש עשרה', 14: 'ארבע עשרה', 15: 'חמש עשרה', 16: 'שש עשרה', 17: 'שבע עשרה', 18: 'שמונה עשרה', 19: 'תשע עשרה',
    20: 'עשרים', 21: 'עשרים ואחת', 22: 'עשרים ושתיים', 30: 'שלושים', 40: 'ארבעים', 42: 'ארבעים ושתיים', 50: 'חמישים', 56: 'חמישים ושש', 60: 'שישים', 63: 'שישים ושלוש',
    70: 'שבעים', 72: 'שבעים ושתיים', 80: 'שמונים', 81: 'שמונים ואחת', 90: 'תשעים', 99: 'תשעים ותשע', 100: 'מאה',
  };
  it('matches the counting form for every value 0–100', () => {
    const tens = ['', '', 'עשרים', 'שלושים', 'ארבעים', 'חמישים', 'שישים', 'שבעים', 'שמונים', 'תשעים'];
    const units = ['', 'אחת', 'שתיים', 'שלוש', 'ארבע', 'חמש', 'שש', 'שבע', 'שמונה', 'תשע'];
    for (let n = 0; n <= 100; n++) {
      const w = numberToHebrewWords(n);
      if (n in expected) expect(w).toBe(expected[n]);
      if (n >= 20 && n < 100) expect(w).toBe(n % 10 === 0 ? tens[n / 10] : `${tens[Math.floor(n / 10)]} ו${units[n % 10]}`);
    }
  });
  it('works up to 999 for the parent gate', () => {
    expect(numberToHebrewWords(742)).toBe('שבע מאות ארבעים ושתיים');
    expect(numberToHebrewWords(101)).toBe('מאה ואחת');
    expect(numberToHebrewWords(200)).toBe('מאתיים');
    expect(numberToHebrewWords(310)).toBe('שלוש מאות ועשר');
    expect(numberToHebrewWords(512)).toBe('חמש מאות ושתים עשרה');
    expect(numberToHebrewWords(999)).toBe('תשע מאות תשעים ותשע');
    expect(() => numberToHebrewWords(1000)).toThrow();
    for (let n = 100; n <= 999; n++) expect(numberToHebrewWords(n)).not.toMatch(/undefined|\s{2}/);
  });
  it('speech for a missing box is a question that never reveals the answer', () => {
    expect(expressionToSpeech(null, '×', 6, 42)).toBe('איזה מספר כפול שש שווה ארבעים ושתיים?');
    expect(expressionToSpeech(7, '×', 8, null)).toBe('כמה זה שבע כפול שמונה?');
    expect(expressionToSpeech(56, '÷', 7, null)).toBe('כמה זה חמישים ושש חלקי שבע?');
    expect(expressionToSpeech(null, '×', 6, 42)).not.toContain('שבע');
  });
});

describe('5. diagnosis', () => {
  it('checks correctness first', () => {
    expect(diagnoseAnswer(10, 10, 100).kind).toBe('correct');
    expect(diagnoseAnswer(2, 2, 4).kind).toBe('correct');
    expect(diagnoseAnswer(1, 1, 1).kind).toBe('correct');
  });
  it('7×8 = 48 → one more row: 48 + 8 = □', () => {
    const d = diagnoseAnswer(7, 8, 48);
    expect(d.kind).toBe('missing_group');
    expect(d.rowsShown).toBe(6);
    expect(d.completionStep).toEqual({ from: 48, add: 8, to: 56 });
  });
  it('7×8 = 54 → table_confusion with 6×9', () => {
    const d = diagnoseAnswer(7, 8, 54);
    expect(d.kind).toBe('table_confusion');
    expect(d.confusedWith).toEqual({ rows: 6, cols: 9 });
  });
  it('6×7 = 24 → digit reversal; 3×8 = 11 → addition', () => {
    expect(diagnoseAnswer(6, 7, 24).kind).toBe('digit_reversal');
    expect(diagnoseAnswer(3, 8, 11).kind).toBe('addition');
  });
  it('an answer matching two explanations is ambiguous', () => {
    const d = diagnoseAnswer(3, 1, 4);
    expect(d.kind).toBe('ambiguous');
    expect(d.matches.sort()).toEqual(['addition', 'extra_group']);
  });
  it('leading zero is not a certain reversal, and errors with 1 and 10 are not ignored', () => {
    expect(diagnoseAnswer(5, 8, 4).kind).not.toBe('digit_reversal');
    expect(diagnoseAnswer(1, 7, 8).kind).not.toBe('correct');
    expect(diagnoseAnswer(10, 6, 16).kind).toBe('addition');
  });
  it('every written scenario is diagnosed as its own category, at least 3 per category', () => {
    for (const [kind, list] of Object.entries(DIAGNOSIS_SCENARIOS)) {
      expect(list.length).toBeGreaterThanOrEqual(3);
      for (const s of list) expect(diagnoseAnswer(s.a, s.b, s.answer).kind, `${kind} ${s.a}×${s.b}=${s.answer}`).toBe(kind);
    }
  });
  it('Kifli has at least 4 phrasings per state and never praises the child as a person', () => {
    for (const k of ['success', 'afterHelp', 'afterDrawing', 'corrected', 'error', 'returnAfterBreak', 'endOfRound', 'stopSuggestion'] as const) {
      expect(KIFLI_LINES[k].length).toBeGreaterThanOrEqual(4);
      for (const line of KIFLI_LINES[k]) {
        expect(line.t).not.toMatch(/גאון|מוכשר|חכם מאוד|עצוב|מאוכזב/);
        // ניסוח נייטרלי מגדרית: בלי ״בוא/בואי״ ובלי פנייה בגוף שני עבר (״פתרת״, ״מצאת״, ״השתמשת״)
        expect(line.t).not.toMatch(/(^|\s)(בוא|בואי|אתה)\s|(פתרת|מצאת|השתמשת|בנית|עשית)/);
      }
    }
  });
  it('strategies: one primary way from known anchors, 8×8 − 8 for 7×8, mnemonic only after understanding', () => {
    const states: Record<string, 'stable' | 'unseen'> = { '5_8': 'stable', '2_8': 'stable' };
    const s = getTailoredStrategies(7, 8, (k) => (states[k] ?? 'unseen') as never);
    expect(s.primary?.formula).toBe('7 × 8 = 5 × 8 + 2 × 8');
    expect(s.primary?.result).toBe(56);
    expect(s.others.some((o) => o.id === 'square_minus' && o.result === 56)).toBe(true);
    expect(s.mnemonic).toBeNull();
    expect(getTailoredStrategies(7, 8, (k) => (states[k] ?? 'unseen') as never, { understood: true }).mnemonic).toContain('56');
    const none = getTailoredStrategies(7, 8, () => 'unseen');
    expect(none.primary).toBeNull();
    expect(none.fallbackToDrawing).toBe(true);
    for (let a = 1; a <= 10; a++) for (let b = 1; b <= 10; b++) for (const st of getTailoredStrategies(a, b, () => 'stable').others) expect(st.result).toBe(a * b);
  });

  it('every hand-vocalized string matches its plain text (same letters, ignoring vav/yod spelling)', () => {
    const strip = (x: string) =>
      x
        .replace(/[\u0591-\u05C7]/g, '')
        .replace(/[וי]/g, '')
        .replace(/[^\u05D0-\u05EA]/g, '');
    const pairs: Array<{ t: string; n: string }> = [];
    const walk = (v: unknown) => {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') {
        const o = v as Record<string, unknown>;
        if (typeof o.t === 'string' && typeof o.n === 'string') pairs.push({ t: o.t, n: o.n });
        else Object.values(o).forEach(walk);
      }
    };
    walk(strings);
    walk(KIFLI_LINES);
    expect(pairs.length).toBeGreaterThan(40);
    for (const p of pairs) expect(strip(p.n), p.t).toBe(strip(p.t));
  });
});
