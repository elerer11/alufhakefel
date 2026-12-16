import { describe, expect, it } from 'vitest';
import { createDefaultProfile, createEnvelope } from '../../src/data/defaults';
import { validateEnvelope } from '../../src/data/validate';
import { config } from '../../src/domain/config';
import { claimValue, consultRound } from '../../src/domain/consults';
import { decompositionKey, decompositionSteps, isValidDecomposition, parseDecompositionKey, recordVerifiedDecomposition, splitDecomposition, strategyName } from '../../src/domain/decompositions';
import { completeLesson, recommendedStation, STATIONS, tensBridgePairs } from '../../src/domain/lab';
import { createRng } from '../../src/domain/rng';
import { finishStructuredRound, taskScore } from '../../src/domain/structuredRound';
import { buildTeachTask, kifliTries, recordTaught, teachCandidates } from '../../src/domain/teachKifli';
import { architectRound, checkRectangle, distinctRectangles } from '../../src/games/arrayArchitects/logic';
import { bridgeRound, checkBridge } from '../../src/games/bridgeBuilder/logic';
import { storyMatchOptions } from '../../src/games/numberDetectives/logic';
import { LESSONS } from '../../src/lab/lessons';
import type { LessonId } from '../../src/domain/lab';

const env = () => createEnvelope(createDefaultProfile({ profileId: 'p1', nickname: 'בדיקה', now: Date.UTC(2026, 0, 5, 10) }));
const ctx = { now: 1, achievementTitle: (id: string) => id };

describe('decompositions', () => {
  it('validates and names decompositions; any positive split is valid', () => {
    for (let p = 1; p <= 6; p++) expect(isValidDecomposition(splitDecomposition(7, 8, p))).toBe(true);
    expect(strategyName(splitDecomposition(7, 8, 5))).toBe('five_plus_two');
    expect(strategyName(splitDecomposition(6, 7, 1))).toBe('five_plus_one');
    expect(strategyName({ rows: 9, cols: 7, parts: [{ r: 10, sign: 1 }, { r: 1, sign: -1 }] })).toBe('ten_minus_one');
    expect(strategyName({ rows: 7, cols: 8, parts: [{ r: 8, sign: 1 }, { r: 1, sign: -1 }] })).toBe('square_minus');
    expect(isValidDecomposition({ rows: 7, cols: 8, parts: [{ r: 5, sign: 1 }, { r: 3, sign: 1 }] })).toBe(false);
    expect(isValidDecomposition({ rows: 7, cols: 8, parts: [{ r: 7, sign: 1 }, { r: 0, sign: 1 }] })).toBe(false);
  });
  it('keys round-trip and steps compute partial products and sum', () => {
    const d = splitDecomposition(7, 8, 5);
    expect(decompositionKey(d)).toBe('7x8:5+2');
    expect(parseDecompositionKey('7x8:5+2')).toEqual(d);
    expect(parseDecompositionKey('9x7:10-1')).toEqual({ rows: 9, cols: 7, parts: [{ r: 10, sign: 1 }, { r: 1, sign: -1 }] });
    expect(parseDecompositionKey('7x8:5+3')).toBeNull();
    expect(decompositionSteps(d).map((s) => s.expr)).toEqual(['5 × 8 = 40', '2 × 8 = 16', '40 + 16 = 56']);
  });
  it('records strategy uses for the pair and unlocks two_ways_solver at two different verified ways', () => {
    const e = env();
    expect(recordVerifiedDecomposition(e, splitDecomposition(7, 8, 5), ctx).achievements).toEqual([]);
    expect(recordVerifiedDecomposition(e, splitDecomposition(7, 8, 2), ctx).achievements).toEqual([]); // אותו פירוק (5 + 2)
    expect(e.pairs['7_8']!.strategyUses['7x8:5+2']).toBe(2);
    expect(recordVerifiedDecomposition(e, splitDecomposition(7, 8, 4), ctx).achievements).toEqual(['two_ways_solver']);
    expect(e.profile.verifiedDecompositions['7x8']).toEqual(['7x8:5+2', '7x8:4+3']);
    // לא משנה מצב שליטה
    expect(e.pairs['7_8']!.masteryState).toBe('unseen');
  });
});

describe('teach Kifli', () => {
  it('opens only after the same way was used minUses times, and not for a taught way', () => {
    const e = env();
    const d = splitDecomposition(6, 7, 5);
    for (let i = 0; i < config.teachKifli.minUses - 1; i++) recordVerifiedDecomposition(e, d, ctx);
    expect(teachCandidates(e.pairs, [])).toEqual([]);
    recordVerifiedDecomposition(e, d, ctx);
    expect(teachCandidates(e.pairs, []).map((c) => c.key)).toEqual(['6x7:5+1']);
    expect(teachCandidates(e.pairs, ['6x7:5+1'])).toEqual([]);
  });
  it('Kifli mistake matches the missing step exactly', () => {
    const task = buildTeachTask(splitDecomposition(7, 8, 5), createRng(3));
    const card = (i: number | null) => task.cards.find((c) => c.stepIndex === i)!;
    expect(kifliTries(task, [])).toEqual({ ok: false, kind: 'empty' });
    expect(kifliTries(task, [card(0), card(2)])).toMatchObject({ ok: false, kind: 'missing_partial', missing: 1, kifliResult: 40 });
    expect(kifliTries(task, [card(1), card(2)])).toMatchObject({ kind: 'missing_partial', missing: 0, kifliResult: 16 });
    expect(kifliTries(task, [card(0), card(1)])).toEqual({ ok: false, kind: 'missing_combine', partials: [40, 16] });
    expect(kifliTries(task, [card(0), card(2), card(1)])).toEqual({ ok: false, kind: 'combine_too_early' });
    expect(kifliTries(task, [card(0), card(1), card(null), card(2)])).toMatchObject({ kind: 'wrong_card', kifliResult: 15 });
    expect(kifliTries(task, [card(0), card(1), card(2)])).toEqual({ ok: true, result: 56 });
  });
  it('subtraction ways: Kifli without the minus step stops at the anchor; rows to mark are the removed ones', () => {
    const d = { rows: 9, cols: 7, parts: [{ r: 10, sign: 1 as const }, { r: 1, sign: -1 as const }] };
    const task = buildTeachTask(d, createRng(1));
    expect(task.drawnRows).toBe(10);
    expect(task.markRows).toEqual([9]);
    const s0 = task.cards.find((c) => c.stepIndex === 0)!;
    expect(kifliTries(task, [s0])).toMatchObject({ kind: 'missing_partial', kifliResult: 70 });
  });
  it('anchor options: one correct, wrong ones have rows of another length, all distinct', () => {
    for (let seed = 0; seed < 50; seed++) {
      const rng = createRng(seed);
      const rows = rng.int(3, 9);
      const cols = rng.int(1, 10);
      const t = buildTeachTask(splitDecomposition(rows, cols, Math.max(1, rows - 2)), rng);
      expect(t.anchorOptions.filter((o) => o.correct)).toHaveLength(1);
      expect(new Set(t.anchorOptions.map((o) => `${o.rows}x${o.cols}`)).size).toBe(t.anchorOptions.length);
      for (const o of t.anchorOptions.filter((x) => !x.correct)) expect(o.cols).not.toBe(cols);
    }
  });
  it('taught_kifli after 3 different strategies', () => {
    const e = env();
    expect(recordTaught(e, splitDecomposition(6, 7, 5), ctx)).toEqual([]);
    expect(recordTaught(e, splitDecomposition(6, 8, 5), ctx)).toEqual([]); // אותה דרך (5 ועוד 1)
    expect(recordTaught(e, splitDecomposition(7, 8, 5), ctx)).toEqual([]);
    expect(recordTaught(e, { rows: 9, cols: 7, parts: [{ r: 10, sign: 1 }, { r: 1, sign: -1 }] }, ctx)).toEqual(['taught_kifli']);
    expect(e.profile.teachKifliCount).toBe(4);
  });
});

describe('structured rounds (8.1)', () => {
  it('5 XP for a round with at least 3 math tasks, also to Kifli; never in pair mode', () => {
    const e = env();
    expect(finishStructuredRound(e, { game: 'bridgeBuilder', mathTasks: 3, score: 25, pair: false })).toMatchObject({ xp: 5, best: 25, newBest: false });
    expect(e.profile.totalXp).toBe(5);
    expect(e.profile.kifli.evolutionPoints).toBe(5);
    expect(finishStructuredRound(e, { game: 'bridgeBuilder', mathTasks: 2, score: 30, pair: false }).xp).toBe(0);
    expect(e.profile.gameHighScores['bridgeBuilder:solo']).toBe(30);
    expect(finishStructuredRound(e, { game: 'bridgeBuilder', mathTasks: 3, score: 20, pair: false })).toMatchObject({ best: 30, newBest: false });
    expect(finishStructuredRound(e, { game: 'bridgeBuilder', mathTasks: 3, score: 30, pair: true })).toEqual({ xp: 0, celebrations: [], best: null, newBest: false });
    expect(e.profile.totalXp).toBe(10);
  });
  it('local task score: 10 / 5 / 0', () => {
    expect([taskScore('independent'), taskScore('hint'), taskScore('viewed')]).toEqual([10, 5, 0]);
  });
  it('crossing 50 points in a game round reports the celebration once', () => {
    const e = env();
    e.profile.totalXp = 47;
    e.profile.kifli.evolutionPoints = 47;
    expect(finishStructuredRound(e, { game: 'x', mathTasks: 3, score: 30, pair: false }).celebrations.map((c) => c.id)).toEqual(['game_starCatcher', 'kifli_stage_2']);
    expect(finishStructuredRound(e, { game: 'x', mathTasks: 3, score: 30, pair: false }).celebrations).toEqual([]);
  });
});

describe('lab progress', () => {
  it('recommends by actual knowledge, then reviews when due', () => {
    const e = env();
    const today = '2026-01-05';
    expect(recommendedStation(e.profile.labProgress, e.pairs, today)).toEqual({ id: 'equal_groups', reason: 'next' });
    completeLesson(e.profile.labProgress, 'equal_groups', today);
    completeLesson(e.profile.labProgress, 'jumps', today);
    // כפולות 1 ו־10 כבר ידועות – מדלגים לתחנה הבאה שעוד לא ידועה
    for (const r of Object.values(e.pairs)) if (r.a === 1 || r.b === 1 || r.a === 10 || r.b === 10) r.masteryState = 'stable';
    expect(recommendedStation(e.profile.labProgress, e.pairs, today).id).toBe('twos_fives');
    expect(e.profile.labProgress.equal_groups!.nextReview).toBe('2026-01-06');
    expect(recommendedStation(e.profile.labProgress, e.pairs, '2026-01-06')).toEqual({ id: 'equal_groups', reason: 'review' });
    // חזרה בזמן מקדמת את המרווח; חזרה מוקדמת לא
    completeLesson(e.profile.labProgress, 'equal_groups', '2026-01-06');
    expect(e.profile.labProgress.equal_groups).toMatchObject({ completions: 2, reviewStep: 1, nextReview: '2026-01-09' });
    completeLesson(e.profile.labProgress, 'equal_groups', '2026-01-07');
    expect(e.profile.labProgress.equal_groups).toMatchObject({ completions: 3, reviewStep: 1, nextReview: '2026-01-10' });
  });
  it('tens bridge only for independent pairs and up', () => {
    const e = env();
    expect(tensBridgePairs(e.pairs)).toEqual([]);
    e.pairs['7_8']!.masteryState = 'learning';
    expect(tensBridgePairs(e.pairs)).toEqual([]);
    e.pairs['7_8']!.masteryState = 'independent';
    expect(tensBridgePairs(e.pairs).map((p) => p.key)).toEqual(['7_8']);
  });
  it('labProgress survives validation; bad entries are dropped', () => {
    const e = env();
    completeLesson(e.profile.labProgress, 'squares', '2026-01-05', 'x');
    const raw = JSON.parse(JSON.stringify(e));
    raw.profile.labProgress.bad = { completions: -1 };
    const lenient = validateEnvelope(raw, 'lenient', { fallbackProfileId: 'p1', now: 1 });
    expect(lenient.envelope.profile.labProgress).toEqual({ squares: e.profile.labProgress.squares });
    expect(validateEnvelope(raw, 'strict', { fallbackProfileId: 'p1', now: 1 }).ok).toBe(false);
    delete raw.profile.labProgress.bad;
    expect(validateEnvelope(raw, 'strict', { fallbackProfileId: 'p1', now: 1 })).toMatchObject({ ok: true, errors: [] });
  });
  it('every lesson has ≥2 examples (stations) and generates valid independent tasks with other numbers', () => {
    const ids = [...STATIONS, 'zero', 'missing_box', 'division_meanings', 'compare_products', 'same_product', 'tens_bridge'] as LessonId[];
    const e = env();
    e.pairs['7_8']!.masteryState = 'independent';
    const ctx2 = { knownPairs: tensBridgePairs(e.pairs) };
    for (const id of ids) {
      const def = LESSONS[id]();
      if ((STATIONS as readonly string[]).includes(id) || id === 'zero') expect(def.examples.length, id).toBeGreaterThanOrEqual(2);
      for (let seed = 0; seed < 30; seed++) {
        const parts = def.tryIt(createRng(seed), ctx2);
        expect(parts.length, id).toBeGreaterThan(0);
        for (const p of parts) {
          if (p.k === 'number') {
            expect(Number.isInteger(p.answer) && p.answer >= 0, `${id} ${p.prompt}`).toBe(true);
          }
          if (p.k === 'choice' && p.correct !== 'any') expect(p.options.map((o) => o.id), id).toContain(p.correct);
          if (p.k === 'distribute') expect(p.total % p.baskets).toBe(0);
          if (p.k === 'split') expect(p.rows).toBeGreaterThanOrEqual(2);
        }
      }
    }
  });
});

describe('Kifli consults', () => {
  it('3 tasks, at least one right and one wrong claim, claims match their kind, wrong claims differ from the product', () => {
    for (let seed = 0; seed < 300; seed++) {
      const tasks = consultRound(createRng(seed), null);
      expect(tasks).toHaveLength(3);
      expect(tasks.some((t) => t.fits)).toBe(true);
      expect(tasks.some((t) => !t.fits)).toBe(true);
      for (const t of tasks) {
        expect(t.claim).toBe(claimValue(t.kind, t.a, t.b));
        expect(t.fits).toBe(t.claim === t.a * t.b);
        expect(t.reasons).toHaveLength(3);
        expect(t.reasons).toContain(t.correctReason);
        expect(new Set(t.reasons).size).toBe(3);
        expect(t.a).toBeLessThanOrEqual(10);
      }
    }
  });
});

describe('thinking games', () => {
  it('architects: targets have enough solutions; rotated rectangle is not a new solution; valid never rejected', () => {
    for (let seed = 0; seed < 100; seed++) {
      const r = architectRound(createRng(seed), seed === 0, config.architects);
      expect(r.map((t) => t.level)).toEqual([1, 2, 3]);
      const t3 = r[2]!;
      if (t3.kind === 'find_all') expect(t3.all.length).toBeGreaterThanOrEqual(config.architects.findAllMin);
      const t1 = r[0]!;
      if (t1.kind === 'build') expect(t1.target.rows * t1.target.cols).toBe(t1.n);
    }
    expect(architectRound(createRng(1), true, config.architects)[2]).toMatchObject({ n: 24, all: distinctRectangles(24) });
    const found = [{ rows: 3, cols: 8 }];
    expect(checkRectangle({ rows: 8, cols: 3 }, 24, found)).toEqual({ valid: true, rotatedOf: { rows: 3, cols: 8 }, isNew: false });
    expect(checkRectangle({ rows: 2, cols: 12 }, 24, found)).toEqual({ valid: false, reason: 'side_out_of_range' });
  });
  it('bridge: any positive split accepted; fixed split enforced at level 1; partial products and sum checked', () => {
    const [t1, t2, t3] = bridgeRound(createRng(4), true);
    expect([t1!.rows, t1!.cols, t1!.fixedSplit]).toEqual([7, 8, 5]);
    expect(t3!.lightsOff).toBe(true);
    expect(checkBridge(t1!, { split: 5, partials: [40, 16], sum: 56 })).toMatchObject({ ok: true });
    expect(checkBridge(t1!, { split: 4, partials: [32, 24], sum: 56 })).toEqual({ ok: false, wrong: ['split'] });
    for (let p = 1; p < t2!.rows; p++) expect(checkBridge(t2!, { split: p, partials: [p * t2!.cols, (t2!.rows - p) * t2!.cols], sum: t2!.rows * t2!.cols }).ok).toBe(true);
    expect(checkBridge(t2!, { split: t2!.rows, partials: [t2!.rows * t2!.cols, 0], sum: t2!.rows * t2!.cols })).toMatchObject({ ok: false });
    expect(checkBridge(t2!, { split: 1, partials: [t2!.cols, 0], sum: 1 })).toMatchObject({ ok: false, wrong: ['p2', 'sum'] });
  });
  it('detectives story match: exactly one multiplication option, all values distinct for factors ≥ 3', () => {
    for (let a = 3; a <= 9; a++)
      for (let b = 3; b <= 9; b++) {
        const o = storyMatchOptions(a, b, createRng(a * b));
        expect(o.filter((x) => x.id === 'times')).toHaveLength(1);
        expect(new Set(o.map((x) => x.value)).size).toBe(3);
      }
  });
});
