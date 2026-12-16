import { describe, expect, it } from 'vitest';
import { createDefaultProfile, createEnvelope } from '../../src/data/defaults';
import { FACTS } from '../../src/domain/facts';
import { bingoSheet, buildParentReport, dailySeries, familyCards, homeActivity, pairsToStrengthen, weeklySummary } from '../../src/domain/parentReport';
import { createRng } from '../../src/domain/rng';
import { storageNotices } from '../../src/domain/storageNotices';
import type { PairKey, PairObservation, ProfileEnvelope } from '../../src/domain/types';

const env0 = () => createEnvelope(createDefaultProfile({ profileId: 'p1', nickname: 'טל', now: 0 }));
let qid = 0;
function obs(a: number, b: number, o: Partial<PairObservation> = {}): PairObservation {
  return {
    questionId: `q${qid++}`,
    sessionId: 's1',
    mode: 'NORMAL',
    date: '2026-03-10',
    at: qid,
    displayA: a,
    displayB: b,
    firstCorrect: true,
    firstAnswer: a * b,
    help: 'none',
    helpBeforeAttempt: false,
    skipped: false,
    inputType: 'numpad',
    responseKind: 'open',
    direct: true,
    dueReview: false,
    independentOpportunity: true,
    independentSuccess: true,
    activeMs: 2000,
    timingValid: true,
    ...o,
  };
}
function add(env: ProfileEnvelope, key: PairKey, o: PairObservation, state: 'learning' | 'independent' | 'stable' = 'learning') {
  const p = env.pairs[key]!;
  p.observations.push(o);
  p.masteryState = state;
}

describe('parent report (4י)', () => {
  it('a new profile shows "no data", never 0, for first try, help, timing and the chart', () => {
    const env = env0();
    env.profile.preferences.divisionTrack = false;
    const r = buildParentReport(env, '2026-03-10');
    expect(r.coverage).toMatchObject({ seen: 0, total: 55 });
    expect(r.firstTry).toBeNull();
    expect(r.help).toBeNull();
    expect(r.timing.numpad).toEqual({ median: null, samples: 0, buckets: null });
    expect(r.days).toHaveLength(30);
    expect(r.days.every((d) => d.entry === null)).toBe(true);
    expect(r.errors).toEqual([]);
    expect(r.strengthen).toEqual([]);
    expect(r.trend).toBeNull();
    expect(r.division).toBeNull();
    env.profile.preferences.divisionTrack = true;
    expect(buildParentReport(env, '2026-03-10').division).toEqual({ learning: 0, independent: 0, unseen: 55 });
  });

  it('first try separates 0 successes from no data, and skips or help-before-attempt are not attempts', () => {
    const env = env0();
    add(env, '6_7', obs(6, 7, { firstCorrect: false, firstAnswer: 41, independentSuccess: false }));
    add(env, '6_7', obs(6, 7, { skipped: true, firstAnswer: null, firstCorrect: false }));
    add(env, '6_7', obs(6, 7, { helpBeforeAttempt: true, help: 'hint', firstAnswer: 42 }));
    const r = buildParentReport(env, '2026-03-10');
    expect(r.firstTry).toEqual({ part: 0, total: 1 });
    expect(r.help).toEqual({ part: 1, total: 3 });
    expect(r.coverage.seen).toBe(1);
  });

  it('daily chart: 30 calendar days ending today; a day with no activity is null, not zero', () => {
    const h = [
      { date: '2026-03-01', stableCount: 1, totalXp: 10, masteryByMultiplier: {}, sessions: 1, questions: 10, firstTryCorrect: 7, accuracyByMode: {} },
      { date: '2026-03-03', stableCount: 1, totalXp: 10, masteryByMultiplier: {}, sessions: 0, questions: 0, firstTryCorrect: 0, accuracyByMode: {} },
    ];
    const d = dailySeries(h, '2026-03-10');
    expect(d).toHaveLength(30);
    expect(d[29]!.date).toBe('2026-03-10');
    expect(d[0]!.date).toBe('2026-02-09');
    expect(d.find((x) => x.date === '2026-03-01')!.entry).toEqual({ questions: 10, firstTryCorrect: 7, stableCount: 1 });
    expect(d.find((x) => x.date === '2026-03-03')!.entry).toBeNull();
    expect(d.find((x) => x.date === '2026-03-02')!.entry).toBeNull();
  });

  it('response time median only with >= 3 valid samples, and buckets t≤3, 3<t≤10, 10<t≤20, t>20', () => {
    const env = env0();
    add(env, '3_4', obs(3, 4, { activeMs: 3000 }));
    add(env, '3_5', obs(3, 5, { activeMs: 10_000 }));
    expect(buildParentReport(env, '2026-03-10').timing.numpad.median).toBeNull();
    add(env, '3_6', obs(3, 6, { activeMs: 20_001 }));
    add(env, '3_7', obs(3, 7, { activeMs: 5000, timingValid: false }));
    const t = buildParentReport(env, '2026-03-10').timing.numpad;
    expect(t.median).toBe(10_000);
    expect(t.buckets).toEqual([1, 1, 0, 1]);
    expect(buildParentReport(env, '2026-03-10').timing.keyboard.median).toBeNull();
  });

  it('error hypotheses only when the same pattern repeats in 2 different questions, with examples', () => {
    const env = env0();
    add(env, '6_7', obs(6, 7, { firstCorrect: false, firstAnswer: 13, independentSuccess: false }));
    expect(buildParentReport(env, '2026-03-10').errors).toEqual([]);
    add(env, '4_8', obs(4, 8, { firstCorrect: false, firstAnswer: 12, independentSuccess: false }));
    const e = buildParentReport(env, '2026-03-10').errors;
    expect(e).toHaveLength(1);
    expect(e[0]!.kind).toBe('addition');
    expect(e[0]!.examples).toEqual([
      { a: 6, b: 7, answer: 13 },
      { a: 4, b: 8, answer: 12 },
    ]);
  });

  it('trend compares only shared questions of the last two assessments of the same type', () => {
    const env = env0();
    const rec = (id: string, at: number, answers: Array<[PairKey, boolean]>) => ({
      assessmentId: id,
      type: 'partial' as const,
      length: answers.length,
      date: `2026-03-0${at}`,
      at,
      correct: answers.filter(([, c]) => c).length,
      answers: answers.map(([k, c]) => ({ pairKey: k, displayA: 1, displayB: 1, answer: 1, correct: c, skipped: false })),
    });
    env.profile.assessmentHistory = [rec('a', 1, [['2_3', false], ['4_5', true], ['6_7', true]]), rec('b', 2, [['2_3', true], ['4_5', true], ['8_9', false]])];
    const r = buildParentReport(env, '2026-03-10');
    expect(r.trend).toMatchObject({ shared: 2, prevCorrect: 1, curCorrect: 2 });
    expect(r.assessments.map((a) => a.id)).toEqual(['b', 'a']);
  });

  it('pairs to strengthen: recent difficulties first, at most 3, only practised pairs; home activity uses the first', () => {
    const env = env0();
    add(env, '6_7', obs(6, 7, { firstCorrect: false, firstAnswer: 40 }));
    add(env, '6_7', obs(6, 7, { firstCorrect: false, firstAnswer: 41 }));
    add(env, '3_6', obs(3, 6, { firstCorrect: false, firstAnswer: 17 }));
    add(env, '2_2', obs(2, 2), 'stable');
    add(env, '4_4', obs(4, 4, { help: 'hint' }), 'independent');
    add(env, '5_5', obs(5, 5, { help: 'hint' }), 'independent');
    const s = pairsToStrengthen(env.pairs);
    expect(s).toHaveLength(3);
    expect(s[0]).toBe('6_7');
    add(env, '1_1', obs(1, 1));
    expect(pairsToStrengthen(env.pairs)).not.toContain('1_1');
    expect(s).not.toContain('2_2');
    expect(homeActivity(env, s)).toEqual({ kind: 'skip_count', step: 7, to: 42, jumps: 6 });
    expect(homeActivity(env, ['3_6'])).toEqual({ kind: 'buttons', rows: 3, each: 6, total: 18 });
    expect(homeActivity(env0(), [])).toEqual({ kind: 'buttons', rows: 2, each: 3, total: 6 });
  });

  it('weekly summary covers the last 7 days, and the stable change is null without an earlier snapshot', () => {
    const env = env0();
    env.profile.dailyHistory = [{ date: '2026-03-09', stableCount: 0, totalXp: 0, masteryByMultiplier: {}, sessions: 1, questions: 12, firstTryCorrect: 9, accuracyByMode: {} }];
    let w = weeklySummary(env, '2026-03-10');
    expect(w).toMatchObject({ from: '2026-03-04', activeDays: 1, questions: 12, firstTryCorrect: 9, stableChange: null });
    env.profile.dailyHistory.unshift({ date: '2026-03-01', stableCount: 2, totalXp: 0, masteryByMultiplier: {}, sessions: 1, questions: 5, firstTryCorrect: 5, accuracyByMode: {} });
    env.pairs['2_2']!.masteryState = 'stable';
    env.pairs['2_3']!.masteryState = 'stable';
    env.pairs['2_4']!.masteryState = 'stable';
    w = weeklySummary(env, '2026-03-10');
    expect(w.questions).toBe(12);
    expect(w.stableChange).toBe(1);
  });

  it('family cards: each pair once with its whole family; bingo: two different 4×4 boards and one call per product', () => {
    const cards = familyCards([2, 3]);
    expect(cards).toHaveLength(19);
    expect(cards.find((c) => c.key === '2_3')!.members.map((m) => m.text)).toEqual(['2 × 3 = 6', '3 × 2 = 6', '6 ÷ 2 = 3', '6 ÷ 3 = 2']);
    const s = bingoSheet([6, 7], createRng(3));
    for (const b of s.boards) {
      expect(b).toHaveLength(16);
      expect(new Set(b).size).toBe(16);
    }
    expect(s.boards[0]).not.toEqual(s.boards[1]);
    const used = new Set([...s.boards[0], ...s.boards[1]]);
    expect(new Set(s.calls.map((c) => c.product))).toEqual(used);
    for (const c of s.calls) {
      expect(c.a * c.b).toBe(c.product);
      expect([c.a, c.b].some((x) => x === 6 || x === 7)).toBe(true);
    }
    const all = bingoSheet([], createRng(1));
    expect(all.calls.every((c) => FACTS.some((f) => f.product === c.product))).toBe(true);
  });
});

describe('storage notices for the parent (10.2)', () => {
  const prof = () => createDefaultProfile({ profileId: 'p', nickname: 'טל', now: 0 });
  it('install banner: once, only when storage is not persistent and the app is not installed', () => {
    const p = prof();
    expect(storageNotices(p, '2026-03-10', false).install).toBe(true);
    expect(storageNotices(p, '2026-03-10', true).install).toBe(false);
    p.storage.persisted = true;
    expect(storageNotices(p, '2026-03-10', false).install).toBe(false);
    p.storage.persisted = false;
    p.storage.installBannerShown = true;
    expect(storageNotices(p, '2026-03-10', false).install).toBe(false);
  });
  it('backup reminder every 14 days since the last backup and since the last reminder; not before any practice', () => {
    const p = prof();
    expect(storageNotices(p, '2026-03-10', false).backup).toBe(false);
    p.practiceDates = ['2026-03-01'];
    expect(storageNotices(p, '2026-03-10', false).backup).toBe(true);
    p.storage.lastBackupReminder = '2026-03-10';
    expect(storageNotices(p, '2026-03-23', false).backup).toBe(false);
    expect(storageNotices(p, '2026-03-24', false).backup).toBe(true);
    p.storage.lastBackupDate = '2026-03-20';
    expect(storageNotices(p, '2026-04-02', false).backup).toBe(false);
    expect(storageNotices(p, '2026-04-03', false).backup).toBe(true);
  });
});
