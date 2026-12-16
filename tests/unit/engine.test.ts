/** בדיקות 6–7: שליטה, חזרה מרווחת, זמנים, מסלול חילוק. רץ ב־TZ=Asia/Jerusalem. */
import { describe, expect, it } from 'vitest';
import { addDays, diffDays, toLocalDate } from '../../src/domain/clock';
import { createPairRecord } from '../../src/data/defaults';
import { pairKey } from '../../src/domain/facts';
import {
  computeQuickRecall,
  recordDivisionAttempt,
  recordMultiplicationAttempt,
  responseMedian,
  retrievalMs,
  timeBucket,
  withinRetrievalTarget,
  motorBaselineFrom,
} from '../../src/domain/pedagogicalEngine';
import type { HelpKind, InputType, PairRecord } from '../../src/domain/types';

let qn = 0;
interface A {
  date: string;
  session?: string;
  correct?: boolean;
  order?: [number, number];
  help?: HelpKind;
  helpBefore?: boolean;
  skipped?: boolean;
  activeMs?: number | null;
  valid?: boolean;
  input?: InputType;
  baseline?: Record<InputType, number | null>;
}
function attempt(p: PairRecord, o: A) {
  qn++;
  const [x, y] = o.order ?? [p.a, p.b];
  return recordMultiplicationAttempt(
    p,
    {
      questionId: `q${qn}`,
      sessionId: o.session ?? `s${qn}`,
      mode: 'NORMAL',
      date: o.date,
      at: qn,
      displayA: x,
      displayB: y,
      firstCorrect: o.correct ?? true,
      firstAnswer: (o.correct ?? true) ? x * y : x * y + 1,
      help: o.help ?? 'none',
      helpBeforeAttempt: o.helpBefore ?? false,
      skipped: o.skipped ?? false,
      inputType: o.input ?? 'numpad',
      responseKind: 'open',
      direct: true,
      activeMs: o.activeMs === undefined ? 2000 : o.activeMs,
      timingValid: o.valid ?? true,
    },
    { today: o.date, motorBaselineMs: o.baseline ?? { numpad: null, keyboard: null } },
  );
}
/** מריץ רצף ניסיונות */
function run(p: PairRecord, list: A[]) {
  let cur = p;
  for (const a of list) cur = attempt(cur, a).pair;
  return cur;
}

const D1 = '2026-05-03';
const D2 = '2026-05-04';

/** זוג שהגיע ל־stable: יומיים, שני הסדרים, חזרה שהגיע זמנה */
function stablePair(): PairRecord {
  const p = run(createPairRecord('3_4'), [
    { date: D1, session: 'a', order: [3, 4] },
    { date: D1, session: 'b', order: [4, 3] },
    { date: D2, session: 'c', order: [3, 4] },
  ]);
  expect(p.masteryState).toBe('stable');
  return p;
}

describe('6. mastery and spaced review', () => {
  it('cannot reach stable in one day (3+ successes in one day vs different days)', () => {
    const sameDay = run(createPairRecord('3_4'), [
      { date: D1, session: 'a', order: [3, 4] },
      { date: D1, session: 'b', order: [4, 3] },
      { date: D1, session: 'c', order: [3, 4] },
      { date: D1, session: 'd', order: [4, 3] },
    ]);
    expect(sameDay.masteryState).toBe('independent');
    expect(sameDay.nextReviewLocalDate).toBe(D2);
    stablePair();
  });

  it('learning → independent needs 2 successes in different sessions', () => {
    const p = run(createPairRecord('6_7'), [{ date: D1, session: 'a' }, { date: D1, session: 'a', order: [7, 6] }]);
    expect(p.masteryState).toBe('learning');
    expect(run(p, [{ date: D1, session: 'b' }]).masteryState).toBe('independent');
  });

  it('a non-square pair needs both orders; the reverse order is stored in the same record', () => {
    expect(pairKey(4, 3)).toBe('3_4');
    const p = run(createPairRecord('3_4'), [
      { date: D1, session: 'a', order: [3, 4] },
      { date: D1, session: 'b', order: [3, 4] },
      { date: D2, session: 'c', order: [3, 4] },
    ]);
    expect(p.masteryState).toBe('independent');
    const q = run(p, [{ date: '2026-05-07', session: 'd', order: [4, 3] }]);
    expect(q.observations.map((o) => `${o.displayA}x${o.displayB}`)).toContain('4x3');
    expect(q.masteryState).toBe('stable');
    // ריבוע לא צריך שני סדרים
    const sq = run(createPairRecord('7_7'), [{ date: D1, session: 'a' }, { date: D1, session: 'b' }, { date: D2, session: 'c' }]);
    expect(sq.masteryState).toBe('stable');
  });

  it('started at 23:59 and finished after midnight: the answer belongs to the new local day', () => {
    const start = new Date('2026-05-03T23:59:30+03:00').getTime();
    expect(toLocalDate(start)).toBe('2026-05-03');
    const answer = start + 2 * 60_000;
    expect(toLocalDate(answer)).toBe('2026-05-04');
    const p = run(createPairRecord('2_5'), [{ date: toLocalDate(answer) }]);
    expect(p.observations[0]!.date).toBe('2026-05-04');
    expect(p.nextReviewLocalDate).toBe('2026-05-05');
  });

  it('DST start and end in Asia/Jerusalem keep calendar days correct', () => {
    // 2026: שעון קיץ מתחיל ביום שישי 27.3 ב־02:00, ומסתיים ביום ראשון 25.10 ב־02:00
    expect(new Date('2026-03-27T12:00:00+03:00').getTimezoneOffset()).toBe(-180);
    expect(new Date('2026-03-26T12:00:00+02:00').getTimezoneOffset()).toBe(-120);
    expect(addDays('2026-03-26', 1)).toBe('2026-03-27');
    expect(addDays('2026-03-25', 3)).toBe('2026-03-28');
    expect(diffDays('2026-03-26', '2026-03-28')).toBe(2);
    expect(toLocalDate(new Date('2026-03-27T00:30:00+02:00').getTime())).toBe('2026-03-27');
    expect(toLocalDate(new Date('2026-03-27T23:30:00+03:00').getTime())).toBe('2026-03-27');
    expect(addDays('2026-10-24', 1)).toBe('2026-10-25');
    expect(addDays('2026-10-25', 1)).toBe('2026-10-26');
    expect(toLocalDate(new Date('2026-10-25T23:30:00+02:00').getTime())).toBe('2026-10-25');
    expect(toLocalDate(new Date('2026-10-25T00:30:00+03:00').getTime())).toBe('2026-10-25');
    // רצף חזרות שחוצה את המעבר
    let p = run(createPairRecord('2_3'), [{ date: '2026-03-24' }]);
    expect(p.nextReviewLocalDate).toBe('2026-03-25');
    p = run(p, [{ date: '2026-03-25' }]);
    expect(p.nextReviewLocalDate).toBe('2026-03-28');
    p = run(p, [{ date: '2026-03-28' }]);
    expect(p.nextReviewLocalDate).toBe('2026-04-04');
  });

  it('intervals 1, 3, 7, 14, 30 – advancing only on a due independent success, at most once a day', () => {
    let p = run(createPairRecord('2_6'), [{ date: '2026-01-01' }]);
    const seen: string[] = [p.nextReviewLocalDate!];
    for (let i = 0; i < 5; i++) {
      const due = p.nextReviewLocalDate!;
      p = run(p, [{ date: due }]);
      // תשובה חוזרת באותו יום לא דוחה שוב
      const again = run(p, [{ date: due }]);
      expect(again.nextReviewLocalDate).toBe(p.nextReviewLocalDate);
      seen.push(p.nextReviewLocalDate!);
    }
    expect(seen).toEqual(['2026-01-02', '2026-01-05', '2026-01-12', '2026-01-26', '2026-02-25', '2026-03-27']);
  });

  it('early practice never postpones a future review; an early failure brings it to tomorrow at the latest', () => {
    let p = run(createPairRecord('2_6'), [{ date: '2026-01-01' }, { date: '2026-01-02' }]);
    expect(p.nextReviewLocalDate).toBe('2026-01-05');
    p = run(p, [{ date: '2026-01-03' }]);
    expect(p.nextReviewLocalDate).toBe('2026-01-05');
    p = run(p, [{ date: '2026-01-03', correct: false }]);
    expect(p.nextReviewLocalDate).toBe('2026-01-04');
  });

  it('after an error or help: tomorrow, without postponing an existing debt; a missed review stays queued', () => {
    let p = run(createPairRecord('2_6'), [{ date: '2026-01-01' }]); // next 01-02
    // החמצה: ב־01-10 עדיין due
    p = run(p, [{ date: '2026-01-10', help: 'hint' }]);
    expect(p.nextReviewLocalDate).toBe('2026-01-11');
    let q = run(createPairRecord('2_7'), [{ date: '2026-01-01' }]); // next 01-02
    q = run(q, [{ date: '2026-01-01', help: 'drawing' }]); // לא due: min(01-02, 01-02)
    expect(q.nextReviewLocalDate).toBe('2026-01-02');
    q = run(q, [{ date: '2026-01-01', skipped: true }]);
    expect(q.nextReviewLocalDate).toBe('2026-01-02');
  });

  it('slowness never demotes; one error in stable → needsRefresh; two errors → learning with a new window', () => {
    let p = stablePair();
    p = run(p, [{ date: '2026-05-05', activeMs: 60_000 }]);
    expect(p.masteryState).toBe('stable');
    p = run(p, [{ date: '2026-05-06', correct: false }]);
    expect(p.masteryState).toBe('stable');
    expect(p.needsRefresh).toBe(true);
    expect(p.nextReviewLocalDate).toBe('2026-05-07');
    const histLen = p.observations.length;
    p = run(p, [{ date: '2026-05-06', correct: false }]);
    expect(p.masteryState).toBe('learning');
    expect(p.observations).toHaveLength(histLen + 1); // ההיסטוריה לא נמחקה
    expect(p.evaluationWindowStart).toBe(p.observations.length);
    // אחרי חזרה ללמידה – כל הקריטריונים נבדקים מחדש
    p = run(p, [{ date: '2026-05-07', session: 'x' }]);
    expect(p.masteryState).toBe('learning');
    p = run(p, [{ date: '2026-05-07', session: 'y' }]);
    expect(p.masteryState).toBe('independent');
  });

  it('a correction with a hint does not promote; help before the attempt is not an opportunity', () => {
    let p = run(createPairRecord('6_8'), [{ date: D1, session: 'a' }]);
    p = run(p, [{ date: D1, session: 'b', correct: false, help: 'hint' }]);
    expect(p.masteryState).toBe('learning');
    p = run(p, [{ date: D1, session: 'c', helpBefore: true, help: 'hint' }]);
    expect(p.masteryState).toBe('learning');
    expect(p.observations[2]!.independentOpportunity).toBe(false);
    expect(p.observations[1]!.independentOpportunity).toBe(true);
    expect(p.observations[1]!.independentSuccess).toBe(false);
  });

  it('an interrupted measurement is not in the median; the motor baseline is subtracted; 3000 ms exactly', () => {
    let p = run(createPairRecord('4_9'), [
      { date: D1, activeMs: 1000 },
      { date: D1, activeMs: 99_000, valid: false },
      { date: D1, activeMs: 1200 },
    ]);
    expect(p.recentValidTimesMs.numpad).toEqual([1000, 1200]);
    expect(responseMedian([p], 'numpad')).toBeNull(); // פחות מ־3 מדידות תקפות
    p = run(p, [{ date: D1, activeMs: 1100 }]);
    expect(responseMedian([p], 'numpad')).toBe(1100);
    expect(retrievalMs(3500, 'numpad', { numpad: 500, keyboard: null })).toBe(3000);
    expect(withinRetrievalTarget(3500, 'numpad', { numpad: 500, keyboard: null }, 3000)).toBe(true);
    expect(withinRetrievalTarget(3501, 'numpad', { numpad: 500, keyboard: null }, 3000)).toBe(false);
    const base = { numpad: 500, keyboard: null };
    const exact = run(createPairRecord('5_6'), [{ date: D1, activeMs: 3500 }, { date: D1, activeMs: 3500 }, { date: D1, activeMs: 3500 }]);
    expect(computeQuickRecall(exact, base)).toBe(false); // חציון 3000 – לא ״קטן מ־3000״
    const fast = run(createPairRecord('5_6'), [{ date: D1, activeMs: 3499 }, { date: D1, activeMs: 3499 }, { date: D1, activeMs: 3499 }]);
    expect(computeQuickRecall(fast, base)).toBe(true);
    expect(motorBaselineFrom([900, 700, 800])).toBe(800);
    expect([2999, 3000, 3001, 10_000, 10_001, 20_000, 20_001].map(timeBucket)).toEqual([0, 0, 1, 1, 2, 2, 3]);
  });
});

describe('7. division track', () => {
  it('advances separately and never changes multiplication mastery', () => {
    let p = createPairRecord('6_8');
    const div = (session: string, correct = true) =>
      (p = recordDivisionAttempt(p, {
        questionId: `d${++qn}`, sessionId: session, mode: 'NORMAL', date: D1, at: qn, displayA: 6, displayB: 8, firstCorrect: correct,
        firstAnswer: correct ? 8 : 7, help: 'none', helpBeforeAttempt: false, skipped: false, inputType: 'numpad', responseKind: 'open', direct: false, activeMs: 1500, timingValid: true,
      }));
    div('a');
    expect(p.divisionState).toBe('learning');
    expect(p.masteryState).toBe('unseen');
    div('a');
    expect(p.divisionState).toBe('learning');
    div('b');
    expect(p.divisionState).toBe('independent');
    expect(p.masteryState).toBe('unseen');
    expect(p.observations).toHaveLength(0);
    // וכפל לא משנה חילוק
    const m = run(p, [{ date: D1, correct: false }]);
    expect(m.divisionState).toBe('independent');
  });
});
