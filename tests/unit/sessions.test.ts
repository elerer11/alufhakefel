/** בדיקות 8–13: סבבים, מבדק, ניקוד, חגיגות, כרטיסי הפסקה, חוקי משחקים. */
import { describe, expect, it } from 'vitest';
import { createDefaultProfile, createEnvelope } from '../../src/data/defaults';
import { config } from '../../src/domain/config';
import { FACTS, getFact } from '../../src/domain/facts';
import { createRng } from '../../src/domain/rng';
import { buildSession, compareAssessments, pickFullAssessmentPairs, type BuildContext } from '../../src/domain/sessionService';
import { answerQuestion, finishSession, startSession, type AnswerInput, type RuntimeCtx } from '../../src/domain/sessionRuntime';
import { addXp } from '../../src/domain/scoring';
import { consumeTicketOnFinishedRound, earnTicket, gameLockState, LEARNING_GAMES, THINKING_GAMES, normalizeTickets } from '../../src/domain/breakTickets';
import { ACHIEVEMENT_TITLES } from '../../src/content/feedback';
import { calmScreen, calmGameAdvance, checkSelection, isMultiple, type CalmGame } from '../../src/games/balloons/logic';
import { newScore, scorePoint } from '../../src/games/pong/logic';
import { newSnake, step, enqueueDir, type SnakeState } from '../../src/games/snake/logic';
import type { PairKey, ProfileEnvelope, SessionQuestion } from '../../src/domain/types';

const TODAY = '2026-05-10';
const env0 = () => createEnvelope(createDefaultProfile({ profileId: 'p1', nickname: 'טל', now: 0 }));
const bctx = (env: ProfileEnvelope, seed = 1, today = TODAY): BuildContext => ({ profile: env.profile, pairs: env.pairs, today, rng: createRng(seed) });
const rctx = (seed = 7, today = TODAY, now = 1_000): RuntimeCtx => ({ now, today, rng: createRng(seed), achievementTitle: (id) => ACHIEVEMENT_TITLES[id] });

function ans(q: SessionQuestion, kind: 'correct' | 'wrong_corrected' | 'wrong' | 'skip' | 'hint_corrected'): AnswerInput {
  const wrong = q.answer + 1;
  return {
    questionId: q.questionId,
    firstAnswer: kind === 'skip' ? null : kind === 'correct' ? q.answer : wrong,
    correctedAnswers: kind === 'wrong_corrected' || kind === 'hint_corrected' ? [q.answer] : [],
    help: kind === 'hint_corrected' ? 'hint' : 'none',
    helpBeforeAttempt: false,
    skipped: kind === 'skip',
    revealed: false,
    activeMs: 2000,
    timingValid: true,
    inputType: 'keyboard',
  };
}

const noAdjacentSamePair = (qs: SessionQuestion[]) => qs.every((q, i) => i === 0 || qs[i - 1]!.pairKey !== q.pairKey);

/** מאמן זוגות למצב מסוים (בלי לעבור במנוע – הכנת מצב לבדיקת בניית סבב) */
function setState(env: ProfileEnvelope, keys: PairKey[], state: 'learning' | 'independent' | 'stable', next: string | null = null) {
  for (const k of keys) {
    env.pairs[k]!.masteryState = state;
    env.pairs[k]!.nextReviewLocalDate = next;
  }
}

describe('8. sessions', () => {
  it('empty pool and not-enough-known are reported, not invented', () => {
    const env = env0();
    expect(buildSession('FREE', bctx(env), { multipliers: [] }).issue).toBe('empty_pool');
    expect(buildSession('ASSESSMENT_PARTIAL', bctx(env)).issue).toBe('empty_pool');
    const r = buildSession('RETRIEVAL_CHALLENGE', bctx(env), { length: 10 });
    expect(r.issue).toBe('not_enough_known');
    expect(r.questions).toHaveLength(0);
    setState(env, FACTS.slice(0, 7).map((f) => f.key), 'stable');
    const r2 = buildSession('RETRIEVAL_CHALLENGE', bctx(env), { length: 10 });
    expect(r2.suggestedLength).toBe(5);
    expect(buildSession('RETRIEVAL_CHALLENGE', bctx(env), { length: 5 }).questions).toHaveLength(5);
  });

  it('a new child with no history starts from anchors 1, 2, 5, 10 with one pre-demo question', () => {
    const env = env0();
    const s = buildSession('NORMAL', bctx(env));
    expect(s.questions).toHaveLength(10);
    expect(s.questions.filter((q) => q.showPreDemo)).toHaveLength(1);
    for (const q of s.questions) expect(getFact(q.pairKey).tier).toBeLessThanOrEqual(2);
    expect(new Set(s.questions.map((q) => q.pairKey)).size).toBe(10);
  });

  it('normal mix: 4 due, 3 reinforce, 2 confidence, 1 new; short: 2/2/1', () => {
    const env = env0();
    const keys = FACTS.map((f) => f.key);
    setState(env, keys.slice(0, 6), 'independent', '2026-05-08'); // due (באיחור)
    setState(env, keys.slice(6, 12), 'learning', '2026-05-20');
    setState(env, keys.slice(12, 20), 'stable', '2026-06-20');
    const s = buildSession('NORMAL', bctx(env));
    const count = (r: string) => s.questions.filter((q) => q.reason === r).length;
    expect(count('due_review')).toBe(4);
    expect(count('reinforce')).toBe(3);
    expect(count('confidence') + count('division')).toBe(2);
    expect(count('new')).toBe(1);
    expect(count('division')).toBeLessThanOrEqual(2);
    expect(noAdjacentSamePair(s.questions)).toBe(true);
    const short = buildSession('SHORT', bctx(env, 2));
    expect(short.questions).toHaveLength(5);
    expect(short.questions.filter((q) => q.reason === 'due_review')).toHaveLength(2);
    expect(short.questions.filter((q) => q.reason === 'reinforce')).toHaveLength(2);
    expect(short.questions.filter((q) => q.kind === 'divide').length).toBeLessThanOrEqual(1);
  });

  it('one multiplier: every question contains 7, in either order', () => {
    const env = env0();
    const s = buildSession('FREE', bctx(env), { multipliers: [7], length: 10 });
    expect(s.questions).toHaveLength(10);
    for (const q of s.questions) expect(q.displayA === 7 || q.displayB === 7).toBe(true);
    const n = buildSession('NORMAL', bctx(env), { multipliers: [7] });
    for (const q of n.questions) expect(q.displayA === 7 || q.displayB === 7).toBe(true);
    expect(new Set(n.questions.map((q) => q.pairKey)).size).toBe(10);
  });

  it('a single pair: short round with varied representations and no recall loop', () => {
    const env = env0();
    const s = buildSession('FOCUSED', bctx(env), { pairKeys: ['6_7'] });
    expect(s.noRecallLoop).toBe(true);
    expect(s.questions.map((q) => q.representation)).toEqual(['groups', 'array', 'number_line', 'standard', 'division']);
    startSession(env, s, { now: 0, today: TODAY });
    const before = env.profile.activeSession!.questions.map((q) => q.questionId);
    const ev = answerQuestion(env, ans(s.questions[0]!, 'wrong'), rctx());
    expect(ev.recallScheduled).toBe(false);
    expect(env.profile.activeSession!.questions.map((q) => q.questionId)).toEqual(before);
  });

  it('hard tier only: still builds, keeps no adjacent same pair', () => {
    const env = env0();
    const hard = FACTS.filter((f) => f.tier === 4).map((f) => f.key);
    const s = buildSession('NORMAL', bctx(env), { pairKeys: hard });
    expect(s.questions).toHaveLength(10);
    expect(s.questions.every((q) => getFact(q.pairKey).tier === 4)).toBe(true);
    expect(noAdjacentSamePair(s.questions)).toBe(true);
  });

  it('limits consecutive hard questions to 2 when alternatives exist', () => {
    const env = env0();
    for (let seed = 0; seed < 30; seed++) {
      const keys = FACTS.map((f) => f.key);
      const s = buildSession('NORMAL', bctx(env, seed), { pairKeys: keys.filter((k) => getFact(k).tier === 4).slice(0, 5).concat(keys.filter((k) => getFact(k).tier === 1).slice(0, 5)) });
      let run = 0;
      for (const q of s.questions) {
        run = getFact(q.pairKey).tier === 4 ? run + 1 : 0;
        expect(run).toBeLessThanOrEqual(config.maxConsecutiveHard);
      }
    }
  });

  it('an error recalls the pair after 2–4 other questions; an error on the last question waits for the next session', () => {
    const env = env0();
    const s = buildSession('NORMAL', bctx(env, 3));
    startSession(env, s, { now: 0, today: TODAY });
    const first = env.profile.activeSession!.questions[0]!;
    const ev = answerQuestion(env, ans(first, 'wrong_corrected'), rctx());
    expect(ev.recallScheduled).toBe(true);
    const qs = env.profile.activeSession!.questions;
    const pos = qs.findIndex((q, i) => i > 0 && q.isRecall && q.pairKey === first.pairKey);
    expect(pos - 1).toBeGreaterThanOrEqual(2);
    expect(pos - 1).toBeLessThanOrEqual(4);
    expect(qs).toHaveLength(10); // בתוך מכסת הסבב
    // שאר השאלות – עד האחרונה, ובה טעות
    while (env.profile.activeSession!.index < env.profile.activeSession!.questions.length - 1) {
      const q = env.profile.activeSession!.questions[env.profile.activeSession!.index]!;
      answerQuestion(env, ans(q, 'correct'), rctx());
    }
    const last = env.profile.activeSession!.questions[env.profile.activeSession!.index]!;
    const ev2 = answerQuestion(env, ans(last, 'wrong'), rctx());
    expect(ev2.recallDeferred).toBe(true);
    expect(env.profile.pendingNextSessionRecalls).toContain(last.pairKey);
    finishSession(env, rctx(), { completed: true });
    const next = buildSession('NORMAL', bctx(env, 9, '2026-05-11'));
    expect(next.questions.some((q) => q.pairKey === last.pairKey && q.reason === 'recall_after_difficulty')).toBe(true);
    startSession(env, next, { now: 0, today: '2026-05-11' });
    expect(env.profile.pendingNextSessionRecalls).not.toContain(last.pairKey);
  });

  it('TARGETED with little data focuses on the wrongly answered pair without labelling a whole multiplier', () => {
    const env = env0();
    env.profile.assessmentHistory = [
      { assessmentId: 'a1', type: 'partial', length: 3, date: TODAY, at: 1, correct: 2, answers: [
        { pairKey: '6_7', displayA: 6, displayB: 7, answer: 41, correct: false, skipped: false },
        { pairKey: '2_3', displayA: 2, displayB: 3, answer: 6, correct: true, skipped: false },
        { pairKey: '4_5', displayA: 4, displayB: 5, answer: null, correct: false, skipped: true },
      ] },
    ];
    const s = buildSession('TARGETED', bctx(env));
    expect(s.targets).toEqual({ factors: [], pairs: ['6_7'] });
    expect(s.questions.filter((q) => q.pairKey === '6_7').length).toBeGreaterThanOrEqual(1);
    expect(s.questions.filter((q) => q.reason === 'supporting')).toHaveLength(3);
    // בחירה מפורשת קודמת להמלצה
    const explicit = buildSession('TARGETED', bctx(env), { multipliers: [9] });
    expect(explicit.targets!.factors).toEqual([9]);
  });

  it('full assessment: 20 distinct pairs, 4/5/6/5 by tier, all factors 1..10, ≥4 shared with the previous one', () => {
    let prev: PairKey[] = [];
    for (let seed = 0; seed < 200; seed++) {
      const keys = pickFullAssessmentPairs(createRng(seed), prev);
      expect(new Set(keys).size).toBe(20);
      const tiers = [1, 2, 3, 4].map((t) => keys.filter((k) => getFact(k).tier === t).length);
      expect(tiers).toEqual([4, 5, 6, 5]);
      const factors = new Set(keys.flatMap((k) => [getFact(k).a, getFact(k).b]));
      expect(factors.size).toBe(10);
      if (prev.length) expect(keys.filter((k) => prev.includes(k)).length).toBeGreaterThanOrEqual(4);
      prev = keys;
    }
  });

  it('compares only shared questions of the same assessment type', () => {
    const mk = (id: string, type: 'full' | 'partial', ans: Array<[PairKey, boolean]>) => ({
      assessmentId: id, type, length: ans.length, date: TODAY, at: 1, correct: ans.filter((x) => x[1]).length,
      answers: ans.map(([k, c]) => ({ pairKey: k, displayA: getFact(k).a, displayB: getFact(k).b, answer: c ? getFact(k).product : 0, correct: c, skipped: false })),
    });
    const a = mk('a', 'partial', [['6_7', false], ['2_3', true], ['4_5', true]]);
    const b = mk('b', 'partial', [['6_7', true], ['2_3', false], ['8_9', true]]);
    const c = compareAssessments(a, b)!;
    expect(c.shared.sort()).toEqual(['2_3', '6_7']);
    expect(c.improved).toEqual(['6_7']);
    expect(c.declined).toEqual(['2_3']);
    expect(compareAssessments(mk('x', 'full', [['6_7', true]]), b)).toBeNull();
    expect(compareAssessments(mk('y', 'partial', [['1_1', true]]), b)).toBeNull(); // אין משותפות – אין טענת שיפור
    expect(compareAssessments(undefined, b)).toBeNull();
  });
});

describe('9. assessment of 20', () => {
  it('one error and one skip = 18/20; correctness is not revealed before the end; next training is relevant', () => {
    const env = env0();
    const s = buildSession('ASSESSMENT_FULL', bctx(env, 11));
    expect(s.questions).toHaveLength(20);
    expect(s.questions.every((q) => q.reason === 'assessment')).toBe(true);
    startSession(env, s, { now: 0, today: TODAY });
    const wrongQ = s.questions[4]!;
    s.questions.forEach((q, i) => {
      const ev = answerQuestion(env, ans(q, i === 4 ? 'wrong' : i === 9 ? 'skip' : 'correct'), rctx());
      expect(ev.firstCorrect).toBeNull();
      expect(ev.points).toBeNull();
      expect(ev.diagnosis).toBeNull();
      expect(ev.recallScheduled).toBe(false);
    });
    const fin = finishSession(env, rctx(), { completed: true });
    expect(fin.assessment!.correct).toBe(18);
    expect(fin.assessment!.answers.filter((a) => a.skipped)).toHaveLength(1);
    expect(fin.assessment!.answers.filter((a) => !a.correct && !a.skipped)).toHaveLength(1);
    expect(env.profile.previousTestErrors).toEqual([wrongQ.pairKey]);
    expect(env.profile.assessmentBests['full:20']).toBe(18);
    const next = buildSession('TARGETED', bctx(env, 12));
    expect(next.questions.some((q) => q.pairKey === wrongQ.pairKey)).toBe(true);
    const f = getFact(wrongQ.pairKey);
    expect(next.targets!.factors.some((x) => x === f.a || x === f.b)).toBe(true);
  });
});

describe('10. points', () => {
  it('7 independent correct + 2 corrections + 1 skip = exactly 80 XP, and 80 for Kifli – also after a refresh', () => {
    const env = env0();
    const s = buildSession('NORMAL', bctx(env, 21));
    startSession(env, s, { now: 0, today: TODAY });
    const plan: Array<'correct' | 'wrong_corrected' | 'skip'> = ['correct', 'wrong_corrected', 'correct', 'correct', 'wrong_corrected', 'correct', 'correct', 'skip', 'correct', 'correct'];
    const answered: AnswerInput[] = [];
    for (const kind of plan) {
      const a = env.profile.activeSession!;
      const input = ans(a.questions[a.index]!, kind);
      answered.push(input);
      answerQuestion(env, input, rctx());
      // ״רענון״: שמירה וטעינה (JSON), והפעלה חוזרת של אותה תשובה
      const reloaded: ProfileEnvelope = JSON.parse(JSON.stringify(env));
      const dup = answerQuestion(reloaded, input, rctx());
      expect(dup.duplicate).toBe(true);
      Object.assign(env, reloaded);
    }
    expect(env.profile.totalXp).toBe(80);
    expect(env.profile.kifli.evolutionPoints).toBe(80);
    expect(env.profile.activeSession!.xpEarned).toBe(80);
    const fin = finishSession(env, rctx(), { completed: true });
    expect(fin.xpEarned).toBe(80);
    expect(env.profile.totalXp).toBe(80);
    expect(env.profile.achievements.map((a) => a.id)).toContain('first_training');
  });

  it('reveal, skip and intro give 0; a correction with help gives 5', () => {
    const env = env0();
    const s = buildSession('NORMAL', bctx(env, 5));
    startSession(env, s, { now: 0, today: TODAY });
    const q0 = env.profile.activeSession!.questions[0]!;
    expect(answerQuestion(env, { ...ans(q0, 'wrong'), revealed: true, correctedAnswers: [q0.answer] }, rctx()).points).toBe(0);
    const q1 = env.profile.activeSession!.questions[1]!;
    expect(answerQuestion(env, ans(q1, 'hint_corrected'), rctx()).points).toBe(5);
    const q2 = env.profile.activeSession!.questions[2]!;
    expect(answerQuestion(env, ans(q2, 'skip'), rctx()).points).toBe(0);
  });

  it('a partial session keeps recorded answers but gives no completion ticket', () => {
    const env = env0();
    startSession(env, buildSession('NORMAL', bctx(env, 8)), { now: 0, today: TODAY });
    const q = env.profile.activeSession!.questions[0]!;
    answerQuestion(env, ans(q, 'correct'), rctx());
    const fin = finishSession(env, rctx(), { completed: false });
    expect(fin.ticketEarned).toBe(false);
    expect(env.profile.totalXp).toBe(10);
    expect(env.pairs[q.pairKey]!.observations).toHaveLength(1);
    expect(env.profile.sessionsCompleted).toBe(0);
    expect(env.profile.activeSession).toBeNull();
  });
});

describe('11. celebrations', () => {
  it('crossing 50 and 150 never celebrates twice', () => {
    const p = env0().profile;
    expect(addXp(p, 40).celebrations).toEqual([]);
    const c1 = addXp(p, 120).celebrations.map((c) => c.id);
    expect(c1).toEqual(expect.arrayContaining(['game_starCatcher', 'kifli_stage_2', 'theme_sci_fi', 'game_breakout', 'kifli_stage_3']));
    expect(addXp(p, 10).celebrations).toEqual([]);
    expect(addXp(p, 0).celebrations).toEqual([]);
    const ids = p.celebratedMilestones;
    expect(new Set(ids).size).toBe(ids.length);
  });
  it.each([
    ['sci_fi', 150],
    ['fantasy', 300],
    ['sports', 600],
  ] as const)('world %s: one point before, exactly at, and after the threshold', (theme, at) => {
    const before = env0().profile;
    addXp(before, at - 1);
    expect(before.unlockedThemes).not.toContain(theme);
    const exact = env0().profile;
    const c = addXp(exact, at).celebrations;
    expect(exact.unlockedThemes).toContain(theme);
    expect(c.some((m) => m.id === `theme_${theme}`)).toBe(true);
    const after = env0().profile;
    addXp(after, at - 1);
    const c2 = addXp(after, 2).celebrations;
    expect(c2.filter((m) => m.id === `theme_${theme}`)).toHaveLength(1);
    expect(addXp(after, 5).celebrations.some((m) => m.id === `theme_${theme}`)).toBe(false);
  });
  it('Kifli reaches the last stage at 1200 and the stage never decreases', () => {
    const p = env0().profile;
    addXp(p, 1199);
    expect(p.kifli.stage).toBe(5);
    addXp(p, 1);
    expect(p.kifli.stage).toBe(6);
  });
});

describe('12. break tickets', () => {
  it('a completed session (any score) earns a ticket, up to the daily max; tickets expire at midnight', () => {
    let t = { available: 0, earnedToday: 0, date: null as string | null };
    for (let i = 0; i < 5; i++) t = earnTicket(t, TODAY, 3).tickets;
    expect(t).toEqual({ available: 3, earnedToday: 3, date: TODAY });
    expect(normalizeTickets(t, '2026-05-11')).toEqual({ available: 0, earnedToday: 0, date: '2026-05-11' });
    expect(earnTicket(t, TODAY, 0).earned).toBe(false);
  });
  it('a session with all wrong answers still earns a ticket; a short session earns a new one', () => {
    const env = env0();
    startSession(env, buildSession('NORMAL', bctx(env, 1)), { now: 0, today: TODAY });
    while (env.profile.activeSession!.index < env.profile.activeSession!.questions.length) {
      const a = env.profile.activeSession!;
      answerQuestion(env, ans(a.questions[a.index]!, 'wrong'), rctx());
    }
    expect(finishSession(env, rctx(), { completed: true }).ticketEarned).toBe(true);
    const used = consumeTicketOnFinishedRound(env.profile.breakTickets, TODAY);
    expect(used.ok).toBe(true);
    env.profile.breakTickets = used.tickets;
    expect(env.profile.breakTickets.available).toBe(0);
    startSession(env, buildSession('SHORT', bctx(env, 2)), { now: 0, today: TODAY });
    while (env.profile.activeSession!.index < env.profile.activeSession!.questions.length) {
      const a = env.profile.activeSession!;
      answerQuestion(env, ans(a.questions[a.index]!, 'correct'), rctx());
    }
    expect(finishSession(env, rctx(), { completed: true }).ticketEarned).toBe(true);
    expect(env.profile.breakTickets.available).toBe(1);
  });
  it('leaving early does not burn a ticket (only a finished round consumes one)', () => {
    const t = { available: 1, earnedToday: 1, date: TODAY };
    // כניסה/יציאה/רענון: לא קוראים ל־consume – הכרטיס נשאר
    expect(gameLockState('snake', { totalXp: 400, breakTickets: t }, TODAY)).toEqual({ locked: false });
    expect(consumeTicketOnFinishedRound(t, TODAY).tickets.available).toBe(0);
    expect(consumeTicketOnFinishedRound({ available: 0, earnedToday: 3, date: TODAY }, TODAY).ok).toBe(false);
  });
  it('learning games, thinking games, the lab and movement break are never locked', () => {
    const p = { totalXp: 0, breakTickets: { available: 0, earnedToday: 0, date: null } };
    for (const g of [...LEARNING_GAMES, ...THINKING_GAMES, 'movementBreak', 'kifliConsults', 'teachKifli'] as const) expect(gameLockState(g, p, TODAY)).toEqual({ locked: false });
    expect(gameLockState('starCatcher', p, TODAY)).toEqual({ locked: true, reason: 'xp', remaining: 50 });
    expect(gameLockState('starCatcher', { ...p, totalXp: 50 }, TODAY)).toEqual({ locked: true, reason: 'no_ticket' });
    expect(gameLockState('pong', { ...p, totalXp: 599 }, TODAY)).toEqual({ locked: true, reason: 'xp', remaining: 1 });
  });
});

describe('13. game rules', () => {
  it('balloons with base 1 switch to “find 1 × k” and finish', () => {
    const rng = createRng(4);
    let g: CalmGame = { base: 1, screens: config.balloons.calmScreens, index: 0, score: 0, finished: false };
    while (!g.finished) {
      const sc = calmScreen(1, rng, g.index);
      expect(sc.task.kind).toBe('find_product');
      if (sc.task.kind !== 'find_product') throw new Error();
      const targets = sc.balloons.filter((b) => b.isTarget);
      expect(targets).toHaveLength(1);
      expect(targets[0]!.value).toBe(sc.task.k);
      expect(checkSelection(sc, [targets[0]!.id]).complete).toBe(true);
      g = calmGameAdvance(g, true);
    }
    expect(g.index).toBe(6);
    expect(g.score).toBe(60);
  });
  it('balloons with other bases: finite lists in 1..10×base, exact divisibility, target always present, no overlap', () => {
    const rng = createRng(9);
    for (let base = 2; base <= 10; base++) {
      for (let i = 0; i < 30; i++) {
        const sc = calmScreen(base, rng, i);
        expect(sc.balloons.length).toBeGreaterThanOrEqual(4);
        expect(sc.balloons.length).toBeLessThanOrEqual(6);
        expect(sc.balloons.some((b) => b.isTarget)).toBe(true);
        for (const b of sc.balloons) {
          expect(b.value).toBeGreaterThanOrEqual(1);
          expect(b.value).toBeLessThanOrEqual(10 * base);
          expect(b.isTarget).toBe(isMultiple(b.value, base));
        }
        expect(new Set(sc.balloons.map((b) => b.value)).size).toBe(sc.balloons.length);
        const xs = sc.balloons.map((b) => b.x).sort();
        for (let j = 1; j < xs.length; j++) expect(xs[j]! - xs[j - 1]!).toBeGreaterThan(0.1);
      }
    }
  });
  it('pong continues at 4:4 and ends at 5:4; an out ball is not counted twice', () => {
    let s = newScore();
    let id = 0;
    for (let i = 0; i < 4; i++) {
      s = scorePoint(s, 'player', `b${id++}`, 5);
      s = scorePoint(s, 'cpu', `b${id++}`, 5);
    }
    expect([s.player, s.cpu, s.finished]).toEqual([4, 4, false]);
    s = scorePoint(s, 'cpu', 'dup', 5);
    s = scorePoint(s, 'cpu', 'dup', 5);
    expect([s.player, s.cpu, s.finished, s.winner]).toEqual([4, 5, true, 'cpu']);
    expect(scorePoint(s, 'player', 'late', 5)).toBe(s);
  });
  it('snake that fills the board wins; no 180° turn even with two quick presses; tail-vacating move is legal', () => {
    // לוח 3×3 עם נחש שממלא את כל התאים פרט לאחד, והאוכל בו
    const s: SnakeState = {
      grid: 3, walls: 'closed', score: 0, status: 'playing', crashAt: null, dir: 'left', queue: [],
      snake: [{ x: 1, y: 0 }, { x: 2, y: 0 }, { x: 2, y: 1 }, { x: 1, y: 1 }, { x: 0, y: 1 }, { x: 0, y: 2 }, { x: 1, y: 2 }, { x: 2, y: 2 }],
      food: { x: 0, y: 0 },
    };
    const won = step(s, () => 0.5);
    expect(won.status).toBe('won');
    expect(won.snake).toHaveLength(9);
    const fresh = newSnake(25, 'open', () => 0.3);
    expect(fresh.snake).toHaveLength(3);
    expect(fresh.dir).toBe('up');
    expect(fresh.snake.some((c) => c.x === fresh.food!.x && c.y === fresh.food!.y)).toBe(false);
    // ימינה ואז למטה באותו צעד: ״למטה״ הוא 180° מ״למעלה״ רק אם מגיע ישר – כאן הוא חוקי אחרי ״ימינה״
    let q = enqueueDir(fresh, 'down');
    expect(q.queue).toEqual([]);
    q = enqueueDir(enqueueDir(fresh, 'right'), 'down');
    expect(q.queue).toEqual(['right', 'down']);
    // תנועה אל התא שהזנב מפנה – חוקית
    const loop: SnakeState = { ...fresh, grid: 4, food: { x: 3, y: 3 }, snake: [{ x: 1, y: 1 }, { x: 2, y: 1 }, { x: 2, y: 2 }, { x: 1, y: 2 }], dir: 'down', queue: [] };
    expect(step(loop, () => 0).status).toBe('playing');
    // קיר סגור
    const edge: SnakeState = { ...fresh, grid: 4, walls: 'closed', snake: [{ x: 0, y: 0 }, { x: 0, y: 1 }, { x: 0, y: 2 }], dir: 'up', queue: [], food: { x: 3, y: 3 } };
    expect(step(edge, () => 0).status).toBe('lost');
    expect(step({ ...edge, walls: 'open' }, () => 0).snake[0]).toEqual({ x: 0, y: 3 });
  });
});
