/** שלב 3: שינויים בזמן הריצה שהמסכים נשענים עליהם */
import { describe, expect, it } from 'vitest';
import { createDefaultProfile, createEnvelope } from '../../src/data/defaults';
import { ACHIEVEMENT_TITLES } from '../../src/content/feedback';
import { ltr } from '../../src/content/he';
import { strings } from '../../src/content/strings';
import { FACTS } from '../../src/domain/facts';
import { createRng } from '../../src/domain/rng';
import { buildSession, gradedChallengeAvailable } from '../../src/domain/sessionService';
import { answerQuestion, finishSession, insertAnchorQuestion, startSession, type RuntimeCtx } from '../../src/domain/sessionRuntime';
import type { ProfileEnvelope } from '../../src/domain/types';

const TODAY = '2026-05-10';
const env0 = () => createEnvelope(createDefaultProfile({ profileId: 'p1', nickname: 'טל', now: 0 }));
const rctx = (seed = 7): RuntimeCtx => ({ now: 1000, today: TODAY, rng: createRng(seed), achievementTitle: (id) => ACHIEVEMENT_TITLES[id] });

function started(env: ProfileEnvelope, seed = 3) {
  const built = buildSession('NORMAL', { profile: env.profile, pairs: env.pairs, today: TODAY, rng: createRng(seed) });
  return startSession(env, built, { now: 0, today: TODAY });
}

describe('stage 3 runtime', () => {
  it('a revealed solution (ladder step 3) schedules an independent similar attempt later in the session', () => {
    const env = env0();
    const s = started(env);
    const q = s.questions.find((x, i) => x.kind === 'multiply' && i < 4)!;
    // מקדמים עד השאלה הזאת
    while (s.questions[s.index]!.questionId !== q.questionId) {
      const cur = s.questions[s.index]!;
      answerQuestion(env, { questionId: cur.questionId, firstAnswer: cur.answer, correctedAnswers: [], help: 'none', helpBeforeAttempt: false, skipped: false, revealed: false, activeMs: 2000, timingValid: true, inputType: 'keyboard' }, rctx());
    }
    const ev = answerQuestion(env, { questionId: q.questionId, firstAnswer: null, correctedAnswers: [], help: 'reveal', helpBeforeAttempt: true, skipped: false, revealed: true, activeMs: null, timingValid: false, inputType: 'keyboard' }, rctx());
    expect(ev.recallScheduled || ev.recallDeferred).toBe(true);
    const out = env.profile.activeSession!.outcomes.at(-1)!;
    expect(out.independentCorrect).toBe(false);
    expect(out.pointsAwarded).toBe(0);
  });

  it('after two difficulties the next ordinary question becomes a familiar tier-1 anchor', () => {
    const env = env0();
    const s = started(env, 5);
    for (let i = 0; i < 2; i++) {
      const cur = s.questions[s.index]!;
      const ev = answerQuestion(env, { questionId: cur.questionId, firstAnswer: cur.answer + 1, correctedAnswers: [cur.answer], help: 'none', helpBeforeAttempt: false, skipped: false, revealed: false, activeMs: 2000, timingValid: true, inputType: 'keyboard' }, rctx(11 + i));
      if (i === 1) expect(ev.needsConfidenceBoost).toBe(true);
    }
    const before = env.profile.activeSession!.questions[env.profile.activeSession!.index]!;
    const key = insertAnchorQuestion(env, createRng(9));
    const after = env.profile.activeSession!.questions[env.profile.activeSession!.index]!;
    if (before.isRecall || before.reason === 'due_review' || before.reason === 'recall_after_difficulty') {
      expect(key).toBeNull();
    } else {
      expect(key).not.toBeNull();
      expect(FACTS.find((f) => f.key === key)!.tier).toBe(1);
      expect(after.reason).toBe('confidence');
      expect(after.answer).toBe(after.displayA * after.displayB);
      expect(after.questionId).toBe(before.questionId);
    }
  });

  it('math expressions are LTR-isolated and never break across lines', () => {
    const e = ltr('7 × 8 = 56');
    expect(e.startsWith('⁦') && e.endsWith('⁩')).toBe(true);
    expect(e).not.toContain(' ');
  });

  it('Hebrew agreement for one row / one group in help texts', () => {
    expect(strings.help.rowsOf(1, 8)).toBe('שורה אחת של 8');
    expect(strings.help.rowsOf(6, 8)).toBe('6 שורות של 8');
    expect(strings.help.groupsOf(1, 3)).toBe('קבוצה אחת של 3');
    expect(strings.help.guided(1, 2)).toBe('יש כאן קבוצה אחת, ובה 2. כמה יש בסך הכול?');
    expect(strings.help.guided(2, 4)).not.toContain('ממשיכים');
    expect(strings.diagnosis.missing_group(48, 6, 8)).toBe('48 מתאים ל־6 שורות של 8. כמה חסר לשורה הבאה?');
    expect(strings.diagnosis.missing_group(8, 1, 8)).toBe('8 מתאים לשורה אחת של 8. כמה חסר לשורה הבאה?');
  });

  it('retrieval challenge: no effect on mastery, counts in-time answers, keeps a separate time record', () => {
    const env = env0();
    env.profile.preferences.retrievalChallengeEnabled = true;
    env.profile.preferences.retrievalChallengeTargetMs = 3000;
    env.profile.motorBaselineMs.keyboard = 800;
    for (const f of FACTS.slice(0, 6)) env.pairs[f.key]!.masteryState = 'stable';
    const before = structuredClone(env.pairs);
    const built = buildSession('RETRIEVAL_CHALLENGE', { profile: env.profile, pairs: env.pairs, today: TODAY, rng: createRng(5) }, { length: 5 });
    expect(built.questions).toHaveLength(5);
    const s = startSession(env, built, { now: 0, today: TODAY });
    // זמנים: 3800 (3000 אחרי הפחתה – בדיוק ביעד), 3801 (מעל), טעות מהירה, 1000, 2000
    const plan = [
      { ms: 3800, ok: true },
      { ms: 3801, ok: true },
      { ms: 1000, ok: false },
      { ms: 1000, ok: true },
      { ms: 2000, ok: true },
    ];
    const within: (boolean | null)[] = [];
    for (const step of plan) {
      const q = s.questions[s.index]!;
      const ev = answerQuestion(env, { questionId: q.questionId, firstAnswer: step.ok ? q.answer : q.answer + 1, correctedAnswers: step.ok ? [] : [q.answer], help: 'none', helpBeforeAttempt: false, skipped: false, revealed: false, activeMs: step.ms, timingValid: true, inputType: 'keyboard' }, rctx());
      within.push(ev.withinTarget);
      expect(ev.recallScheduled).toBe(false);
    }
    expect(within).toEqual([true, false, false, true, true]);
    expect(env.pairs).toEqual(before);
    const fin = finishSession(env, rctx(), { completed: true });
    expect(fin.retrieval).toEqual({ inTime: 3, total: 5, targetMs: 3000, best: false });
    expect(env.profile.bestTrainingScore['RETRIEVAL_TIME:5:3000']).toBe(3);
  });

  it('retrieval challenge with the target turned off reports no in-time count', () => {
    const env = env0();
    env.profile.preferences.retrievalChallengeTargetMs = null;
    for (const f of FACTS.slice(0, 6)) env.pairs[f.key]!.masteryState = 'stable';
    const built = buildSession('RETRIEVAL_CHALLENGE', { profile: env.profile, pairs: env.pairs, today: TODAY, rng: createRng(5) }, { length: 5 });
    const s = startSession(env, built, { now: 0, today: TODAY });
    const q = s.questions[0]!;
    expect(answerQuestion(env, { questionId: q.questionId, firstAnswer: q.answer, correctedAnswers: [], help: 'none', helpBeforeAttempt: false, skipped: false, revealed: false, activeMs: 500, timingValid: true, inputType: 'keyboard' }, rctx()).withinTarget).toBeNull();
  });

  it('graded challenge opens only after every pair reached independent; 10 choice questions mixed 1/2/3/4', () => {
    const env = env0();
    const bc = () => ({ profile: env.profile, pairs: env.pairs, today: TODAY, rng: createRng(9) });
    expect(gradedChallengeAvailable(env.pairs)).toBe(false);
    expect(buildSession('GRADED_CHALLENGE', bc()).questions).toHaveLength(0);
    for (const f of FACTS) env.pairs[f.key]!.masteryState = 'independent';
    env.pairs[FACTS[0]!.key]!.masteryState = 'learning';
    expect(gradedChallengeAvailable(env.pairs)).toBe(false);
    env.pairs[FACTS[0]!.key]!.masteryState = 'stable';
    expect(gradedChallengeAvailable(env.pairs)).toBe(true);
    const g = buildSession('GRADED_CHALLENGE', bc());
    expect(g.questions).toHaveLength(10);
    expect(g.questions.every((q) => q.responseKind === 'choice')).toBe(true);
    const tiers = [1, 2, 3, 4].map((t) => g.questions.filter((q) => FACTS.find((f) => f.key === q.pairKey)!.tier === t).length);
    expect(tiers).toEqual([1, 2, 3, 4]);
  });
});
