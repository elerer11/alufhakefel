import { describe, expect, it } from 'vitest';
import { createDefaultProfile, createEnvelope } from '../../src/data/defaults';
import { config } from '../../src/domain/config';
import { createRng } from '../../src/domain/rng';
import { bestKey, finishStructuredRound } from '../../src/domain/structuredRound';
import { balloonValue, createChallenge, isMultiple, spawnBalloon, stepChallenge, tapBalloon, whyNotMultiple, type ChallengeCfg } from '../../src/games/balloons/logic';
import { commonMultiples, diffSelection, hundredRound, multiplesUpTo100, patternHolds, patternQuestion, PATTERN_BASES, tablesContaining } from '../../src/games/hundred/logic';
import { faceValue, gridMove, isMatch, memoryAccuracy, memoryDeck } from '../../src/games/memory/logic';
import { moveAt, MOVES } from '../../src/games/movement/logic';
import { bestWithPrefix, initialMultipliers, recommendedMultipliers } from '../../src/games/practice';
import { accuracy, challengeGatePoints, chooseLane, createRace, difficultyTier, gateDistractors, moveCar, practiceList, raceMathTasks, slowFactor, speedFactor, stepRace, type RaceState } from '../../src/games/raceway/logic';
import { answerChoices, expressionOptions, exprText, gameStory, soughtOf, storyScore, unitOptions } from '../../src/games/stories/logic';

const env = () => createEnvelope(createDefaultProfile({ profileId: 'p1', nickname: 'בדיקה', now: Date.UTC(2026, 0, 5, 10) }));

/** מריץ את המרוץ עד שהשורה הנוכחית מגיעה לעצירה (רגוע) או נפתרת */
function drive(s: RaceState, rng = createRng(1), maxSec = 10) {
  const id = s.row?.id;
  for (let t = 0; t < maxSec && !s.finished && s.row?.id === id && s.waiting === 'none'; t += 0.05) stepRace(s, 0.05, rng);
}

describe('raceway (9.2.1)', () => {
  it('distractors by streak: ±10, then ±2/±5, then ans±a/b; always 3 distinct positive options', () => {
    const rng = createRng(3);
    for (const d of gateDistractors(7, 8, 0, rng)) expect([46, 66, 36, 76]).toContain(d);
    // התשובה הנכונה לא תמיד באותו מקום בסדר המספרים (קטנה, אמצעית או גדולה)
    const positions = new Set<number>();
    for (let seed = 0; seed < 40; seed++) {
      const opts = [56, ...gateDistractors(7, 8, 0, createRng(seed))].sort((x, y) => x - y);
      positions.add(opts.indexOf(56));
    }
    expect(positions).toEqual(new Set([0, 1, 2]));
    expect(difficultyTier(config.racewayDifficulty.midStreak)).toBe(1);
    for (const d of gateDistractors(7, 8, config.racewayDifficulty.midStreak, rng)) expect([54, 58, 51, 61]).toContain(d);
    for (const d of gateDistractors(7, 8, config.racewayDifficulty.highStreak, rng)) expect([49, 63, 48, 64]).toContain(d);
    for (let seed = 0; seed < 200; seed++) {
      const r = createRng(seed);
      for (let a = 1; a <= 10; a++)
        for (let b = 1; b <= 10; b++)
          for (const streak of [0, 3, 6, 9]) {
            const ds = gateDistractors(a, b, streak, r);
            expect(new Set([a * b, ...ds]).size).toBe(3);
            for (const d of ds) expect(d).toBeGreaterThan(0);
          }
    }
  });
  it('the correct lane is not always the same (no hint from lane order)', () => {
    const lanes = new Set<number>();
    for (let seed = 0; seed < 30; seed++) {
      const s = createRace('calm', [7], createRng(seed));
      lanes.add(s.row!.options.indexOf(s.row!.answer));
    }
    expect(lanes).toEqual(new Set([0, 1, 2]));
  });
  it('calm: the car stops before each gate and waits for an explicit choice, even in the middle lane', () => {
    const rng = createRng(2);
    const s = createRace('calm', [3, 4], rng);
    for (let i = 0; i < 400; i++) stepRace(s, 0.05, rng); // 20 שניות בלי בחירה
    expect(s.waiting).toBe('choice');
    expect(s.resolvedRows).toBe(0);
    expect(s.lane).toBe(0);
  });
  it('calm: a wrong choice keeps the car at the gate, shows help, and a correction earns 5; 8 gates finish the round', () => {
    const rng = createRng(4);
    const s = createRace('calm', [6, 7], rng);
    drive(s, rng);
    const row = s.row!;
    const wrongLane = (row.options.findIndex((v) => v !== row.answer) - 1) as -1 | 0 | 1;
    chooseLane(s, wrongLane);
    expect(s.waiting).toBe('correction');
    expect(s.wrong).toBe(1);
    chooseLane(s, (row.options.indexOf(row.answer) - 1) as -1 | 0 | 1);
    drive(s, rng);
    expect(s.score).toBe(5);
    expect(s.log[s.log.length - 1]!.outcome).toBe('corrected');
    while (!s.finished) {
      drive(s, rng);
      if (s.finished) break;
      chooseLane(s, (s.row!.options.indexOf(s.row!.answer) - 1) as -1 | 0 | 1);
      drive(s, rng);
    }
    expect(s.resolvedRows).toBe(config.raceway.calmGates);
    expect(s.score).toBe(5 + 10 * (config.raceway.calmGates - 1));
    expect(practiceList(s)).toHaveLength(1);
    expect(raceMathTasks(s)).toBe(config.raceway.calmGates + 1); // טעות ותיקון באותו שער – שתי רשומות
  });
  it('challenge: points 10 + 5 × previous streak; error resets streak and slows to 40% for 1 s with gradual recovery', () => {
    expect([0, 1, 2, 5].map(challengeGatePoints)).toEqual([10, 15, 20, 35]);
    expect(slowFactor(null)).toBe(1);
    expect(slowFactor(0.5)).toBe(0.4);
    expect(slowFactor(1.5)).toBeCloseTo(0.7);
    expect(slowFactor(2.5)).toBe(1);
    expect(speedFactor(4)).toBe(1);
    expect(speedFactor(5)).toBeCloseTo(1.05);
    expect(speedFactor(500)).toBe(config.raceway.maxSpeedFactor);
    const rng = createRng(9);
    const s = createRace('challenge', [2, 3, 4], rng);
    const correct = () => chooseLane(s, (s.row!.options.indexOf(s.row!.answer) - 1) as -1 | 0 | 1);
    correct();
    drive(s, rng);
    correct();
    drive(s, rng);
    expect(s.score).toBe(10 + 15);
    expect(s.streak).toBe(2);
    const row = s.row!;
    chooseLane(s, (row.options.findIndex((v) => v !== row.answer) - 1) as -1 | 0 | 1);
    drive(s, rng);
    expect(s.streak).toBe(0);
    expect(s.wrong).toBe(1);
    expect(s.lastErrorT).not.toBeNull();
    expect(accuracy(s)).toBe(67);
  });
  it('challenge: a gate passed without a choice is a miss, not an error, and is not counted as a math task', () => {
    const rng = createRng(5);
    const s = createRace('challenge', [5], rng);
    drive(s, rng);
    expect(s.missed).toBe(1);
    expect(s.wrong).toBe(0);
    expect(raceMathTasks(s)).toBe(0);
    expect(practiceList(s)).toEqual([]);
    // חץ באתגר הוא בחירה
    moveCar(s, 1);
    expect(s.row!.chosen).toBe(1);
  });
  it('challenge ends at exactly 60 s', () => {
    const rng = createRng(6);
    const s = createRace('challenge', [2], rng);
    for (let i = 0; i < 2000 && !s.finished; i++) stepRace(s, 0.05, rng);
    expect(s.finished).toBe(true);
    expect(s.t).toBe(config.raceway.challengeSec);
  });
});

describe('balloons (9.2.2)', () => {
  const CFG: ChallengeCfg = { ...config.balloonsChallenge, challengeSec: config.balloons.challengeSec, minSpawnMs: config.balloons.minSpawnMs };
  it('explains a wrong pick with the two multiples around it', () => {
    expect(whyNotMultiple(13, 4)).toEqual({ lower: 12, upper: 16, q: 3 });
    expect(whyNotMultiple(3, 4)).toEqual({ lower: 0, upper: 4, q: 0 });
  });
  it('challenge values: targets are multiples in 1..10×base, others are not; base 1 targets are 1 × k', () => {
    const rng = createRng(1);
    for (let base = 2; base <= 10; base++)
      for (let i = 0; i < 200; i++) {
        const t = balloonValue(rng, base, true, null);
        expect(isMultiple(t, base) && t <= 10 * base).toBe(true);
        const o = balloonValue(rng, base, false, null);
        expect(isMultiple(o, base)).toBe(false);
        expect(o).toBeGreaterThanOrEqual(1);
      }
    for (let i = 0; i < 100; i++) {
      expect(balloonValue(rng, 1, true, 7)).toBe(7);
      expect(balloonValue(rng, 1, false, 7)).not.toBe(7);
    }
  });
  it('30 seconds exactly; no overlap or duplicate numbers on screen; a target is always reachable', () => {
    for (const base of [1, 3, 7]) {
      const rng = createRng(base);
      const s = createChallenge(base, rng);
      let sawTarget = 0;
      for (let i = 0; i < 2000 && !s.finished; i++) {
        stepChallenge(s, 0.05, rng, CFG);
        const vals = s.balloons.map((b) => b.value);
        expect(new Set(vals).size).toBe(vals.length);
        const low = s.balloons.filter((b) => b.y < 0.3);
        expect(new Set(low.map((b) => b.col)).size).toBe(low.length);
        if (s.balloons.length >= 3 && s.balloons.some((b) => b.isTarget)) sawTarget++;
      }
      expect(s.finished).toBe(true);
      expect(s.t).toBe(config.balloons.challengeSec);
      expect(sawTarget).toBeGreaterThan(0);
    }
  });
  it('base 1 challenge: finding the target starts a new wave with a new target', () => {
    const rng = createRng(2);
    const s = createChallenge(1, rng);
    const first = s.target!;
    s.balloons = [];
    spawnBalloon(s, rng, { ...CFG, targetShare: 1 });
    const b = s.balloons[0]!;
    expect(b.value).toBe(first);
    expect(tapBalloon(s, b.id, rng)).toBe('ok');
    expect(s.target).not.toBe(first);
    expect(s.balloons).toEqual([]);
    expect(s.score).toBe(10);
  });
  it('a wrong pick costs nothing but is recorded for the summary', () => {
    const rng = createRng(3);
    const s = createChallenge(4, rng);
    s.balloons = [{ id: 99, value: 13, isTarget: false, col: 0, y: 0.5, color: 0, phase: 0 }];
    expect(tapBalloon(s, 99, rng)).toBe('wrong');
    expect(s.score).toBe(0);
    expect(s.wrongValues).toEqual([13]);
  });
});

describe('word problems (9.2.3)', () => {
  it('game stories use factors 1..10 (a ≥ 2 where the template needs it), integer answers, and all 14 templates have consistent step options', () => {
    const seenOne = new Set<string>();
    for (let seed = 0; seed < 120; seed++)
      for (let id = 1; id <= 14; id++) {
        const rng = createRng(seed * 31 + id);
        const s = gameStory(rng, id, seed % 3 === 0 ? [7] : seed % 3 === 1 ? [1] : []);
        expect(s.a).toBeGreaterThanOrEqual([9, 10, 11, 13].includes(id) ? 2 : 1);
        expect(s.a).toBeLessThanOrEqual(10);
        expect(s.b).toBeGreaterThanOrEqual(1);
        expect(s.b).toBeLessThanOrEqual(10);
        if (s.a === 1) seenOne.add('a');
        if (s.b === 1) seenOne.add('b');
        expect(Number.isInteger(s.answer)).toBe(true);
        const ex = expressionOptions(s, rng);
        expect(ex.filter((e) => e.correct)).toHaveLength(1);
        expect(ex.find((e) => e.correct)!.text).toBe(exprText(s.expression));
        expect(new Set(ex.map((e) => e.text)).size).toBe(ex.length);
        const ans = answerChoices(s, rng);
        expect(ans).toHaveLength(4);
        expect(new Set(ans).size).toBe(4);
        expect(ans).toContain(s.answer);
        for (const v of ans) expect(v).toBeGreaterThan(0);
        const units = unitOptions(s, rng);
        expect(units.filter((u) => u.correct)).toHaveLength(1);
        expect(units.length).toBeGreaterThanOrEqual(2);
        expect(new Set(units.map((u) => u.label)).size).toBe(units.length);
      }
    // 1 מופיע בפועל, כולל בתור הגורם השני
    expect(seenOne).toEqual(new Set(['a', 'b']));
  });
  it('product questions offer a+b, a×(b±1) or (a±1)×b as distractors', () => {
    const s = gameStory(createRng(1), 2, [6]);
    const ans = answerChoices(s, createRng(2)).filter((v) => v !== s.answer);
    const allowed = [s.a + s.b, s.a * (s.b + 1), s.a * (s.b - 1), (s.a + 1) * s.b, (s.a - 1) * s.b];
    for (const v of ans) expect(allowed).toContain(v);
  });
  it('what is sought matches the template kind', () => {
    expect(soughtOf('multiply')).toBe('total');
    expect(soughtOf('partition')).toBe('perGroup');
    expect(soughtOf('quotition')).toBe('groups');
    expect(soughtOf('missing_a')).toBe('groups');
    expect(soughtOf('missing_b')).toBe('perGroup');
    expect(soughtOf('how_many_times')).toBe('times');
  });
  it('score: 10 without help or mistakes, 5 after help or a mistake, 0 after viewing the solution', () => {
    expect(storyScore({ errors: 0, help: false, viewed: false })).toBe(10);
    expect(storyScore({ errors: 1, help: false, viewed: false })).toBe(5);
    expect(storyScore({ errors: 0, help: true, viewed: false })).toBe(5);
    expect(storyScore({ errors: 0, help: false, viewed: true })).toBe(0);
  });
});

describe('family memory (9.2.4)', () => {
  it('each round has 6 pairs, a unique partner for every card, and distinct values', () => {
    for (let seed = 0; seed < 100; seed++)
      for (const level of [1, 2, 3] as const) {
        const deck = memoryDeck(level, createRng(seed), 6, [[7, 8]]);
        expect(deck).toHaveLength(12);
        for (const c of deck) expect(deck.filter((d) => isMatch(c, d))).toHaveLength(1);
        const firsts = deck.filter((c) => c.id.endsWith('a'));
        const products = firsts.map((c) => (c.face.kind === 'array' ? c.face.rows * c.face.cols : faceValue(c.face)));
        expect(new Set(products).size).toBe(6);
        if (level === 2) for (const c of deck) if (c.face.kind === 'array') expect(Math.max(c.face.rows, c.face.cols)).toBeLessThanOrEqual(6);
        if (level === 3)
          for (const c of firsts) {
            const partner = deck.find((d) => isMatch(c, d))!;
            expect(partner.face.kind).toBe('div');
            if (c.face.kind === 'expr' && partner.face.kind === 'div') expect(partner.face.n).toBe(c.face.a * c.face.b);
          }
      }
  });
  it('accuracy and grid navigation (right-to-left)', () => {
    expect(memoryAccuracy(18, 18)).toBe(100);
    expect(memoryAccuracy(18, 24)).toBe(75);
    expect(gridMove(0, 'ArrowLeft', 12, 4)).toBe(1);
    expect(gridMove(1, 'ArrowRight', 12, 4)).toBe(0);
    expect(gridMove(0, 'ArrowDown', 12, 4)).toBe(4);
    expect(gridMove(3, 'ArrowLeft', 12, 4)).toBe(3);
    expect(gridMove(0, 'ArrowRight', 100, 10, false)).toBe(1);
  });
});

describe('hundred chart (9.2.5)', () => {
  it('multiples, common multiples and tables containing a number', () => {
    expect(multiplesUpTo100(4)).toHaveLength(25);
    expect(commonMultiples(3, 4)).toEqual([12, 24, 36, 48, 60, 72, 84, 96]);
    expect(tablesContaining(24)).toEqual([3, 4, 6, 8]);
    expect(tablesContaining(12)).toEqual([2, 3, 4, 6]);
    expect(tablesContaining(97)).toEqual([]);
    expect(hundredRound(createRng(1), true, config.hundredChart)).toEqual({ base: 4, common: [3, 4], tablesNeeded: 4 });
  });
  it('pattern questions: the right statement holds for every multiple, each distractor fails for at least one', () => {
    for (const base of PATTERN_BASES)
      for (let seed = 0; seed < 20; seed++) {
        const q = patternQuestion(base, createRng(seed));
        expect(q.options).toHaveLength(3);
        expect(q.options).toContain(q.correct);
        for (const id of q.options) {
          const all = multiplesUpTo100(base).every((n) => patternHolds(id, n, base));
          expect(all, `${base} ${id}`).toBe(id === q.correct);
        }
      }
  });
  it('selection diff lists missed and extra numbers', () => {
    expect(diffSelection([4, 8, 9], [4, 8, 12])).toEqual({ missed: [12], extra: [9] });
  });
});

describe('movement break (9.4)', () => {
  it('6 moves of 10 seconds, 60 seconds in all', () => {
    expect(MOVES).toHaveLength(config.movementBreak.moves);
    expect(moveAt(0, 10)).toEqual({ index: 0, left: 10, totalLeft: 60, done: false });
    expect(moveAt(10.2, 10).index).toBe(1);
    expect(moveAt(59.9, 10)).toMatchObject({ index: 5, done: false });
    expect(moveAt(60, 10)).toMatchObject({ index: 5, done: true, totalLeft: 0 });
  });
});

describe('learning game rounds (8.1)', () => {
  it('5 XP for a round with ≥3 math tasks; best score per mode and difficulty; learning games never touch mastery', () => {
    const e = env();
    const before = JSON.stringify(e.pairs);
    expect(finishStructuredRound(e, { game: 'raceway', mathTasks: 8, score: 70, pair: false, mode: 'calm' }).xp).toBe(5);
    expect(finishStructuredRound(e, { game: 'raceway', mathTasks: 2, score: 300, pair: false, mode: 'challenge' }).xp).toBe(0);
    expect(e.profile.gameHighScores[bestKey('raceway', 'calm')]).toBe(70);
    expect(e.profile.gameHighScores[bestKey('raceway', 'challenge')]).toBe(300);
    finishStructuredRound(e, { game: 'balloons', mathTasks: 6, score: 40, pair: false, mode: 'calm:4' });
    finishStructuredRound(e, { game: 'balloons', mathTasks: 6, score: 50, pair: false, mode: 'calm:7' });
    expect(bestWithPrefix(e.profile.gameHighScores, 'balloons:calm')).toBe(50);
    expect(bestWithPrefix(e.profile.gameHighScores, 'balloons:challenge')).toBeUndefined();
    expect(e.profile.totalXp).toBe(15);
    expect(e.profile.kifli.evolutionPoints).toBe(15);
    expect(JSON.stringify(e.pairs)).toBe(before);
  });
  it('recommended multipliers come from due, refreshing or learning pairs', () => {
    const e = env();
    expect(recommendedMultipliers(e.pairs, '2026-01-05')).toEqual([]);
    e.pairs['7_8']!.masteryState = 'learning';
    e.pairs['6_7']!.needsRefresh = true;
    e.pairs['3_4']!.masteryState = 'stable';
    e.pairs['3_4']!.nextReviewLocalDate = '2026-01-04';
    // 7 מופיע פעמיים (7_8, 6_7); בתיקו – הקטנות קודם
    expect(recommendedMultipliers(e.pairs, '2026-01-05')).toEqual([3, 4, 7]);
    expect(initialMultipliers('3,7,x,12', [2])).toEqual([3, 7]);
    expect(initialMultipliers(undefined, [2])).toEqual([2]);
  });
});
