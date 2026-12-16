import { describe, expect, it } from 'vitest';
import { config } from '../../src/domain/config';
import { createRng } from '../../src/domain/rng';
import { calmChoose, calmMax, catchItem, createCalmStars, createStarRound, fallSpeed, freeColumns, lowestInColumn, spawnIntervalMs, stepStars } from '../../src/games/starCatcher/logic';
import { aimDeg, brickLayout, createBreakout, launch, paddleBounce, paddleTop, paddleWidth, stepBreakout, type BreakoutState } from '../../src/games/breakout/logic';
import { aiStep, createPong, playerPaddleY, scorePoint, newScore, stepPong } from '../../src/games/pong/logic';

const SP = config.starCatcherPhysics;
const BP = config.breakoutPhysics;
const PP = config.pongPhysics;

describe('star catcher (9.5.9)', () => {
  it('spawn interval starts at 600ms, shortens by 50ms per 50 points, never below 200ms', () => {
    expect(spawnIntervalMs(0)).toBe(600);
    expect(spawnIntervalMs(49)).toBe(600);
    expect(spawnIntervalMs(50)).toBe(550);
    expect(spawnIntervalMs(400)).toBe(200);
    expect(spawnIntervalMs(5000)).toBe(200);
    expect(fallSpeed(0)).toBe(SP.fallStart);
    expect(fallSpeed(100_000)).toBe(SP.fallMax);
  });

  it('the challenge lasts exactly 30 seconds, items never overlap in a column, and the kinds are balanced', () => {
    const rng = createRng(7);
    const s = createStarRound();
    const kinds = { star: 0, cloud: 0 };
    const seen = new Set<number>();
    for (let i = 0; i < 4000 && !s.finished; i++) {
      stepStars(s, 0.016, rng);
      for (const it of s.items) {
        if (!seen.has(it.id)) {
          seen.add(it.id);
          kinds[it.kind]++;
        }
      }
      for (let c = 0; c < SP.columns; c++) {
        const ys = s.items.filter((x) => x.col === c).map((x) => x.y).sort((a, b) => a - b);
        for (let k = 1; k < ys.length; k++) expect(ys[k]! - ys[k - 1]!).toBeGreaterThanOrEqual(SP.columnGap - 1e-9);
      }
      // תופסים כוכבים כדי להעלות מדרגה
      const star = s.items.find((x) => x.kind === 'star' && x.y > 0.5);
      if (star) catchItem(s, star.id);
    }
    expect(s.finished).toBe(true);
    expect(s.t).toBe(config.starCatcher.challengeSec);
    expect(kinds.star / (kinds.star + kinds.cloud)).toBeGreaterThan(0.35);
    expect(kinds.star / (kinds.star + kinds.cloud)).toBeLessThan(0.65);
    stepStars(s, 1, rng);
    expect(s.t).toBe(config.starCatcher.challengeSec);
  });

  it('a star is +10 once, a cloud is −10 but never below 0, and a missed item costs nothing', () => {
    const s = createStarRound();
    s.items = [
      { id: 1, kind: 'cloud', col: 0, y: 0.5 },
      { id: 2, kind: 'star', col: 1, y: 0.5 },
      { id: 3, kind: 'star', col: 2, y: 0.99 },
    ];
    expect(catchItem(s, 1)).toBe('cloud');
    expect(s.score).toBe(0);
    expect(catchItem(s, 2)).toBe('star');
    expect(catchItem(s, 2)).toBeNull();
    expect(s.score).toBe(10);
    stepStars(s, 0.2, createRng(1));
    expect(s.items.find((i) => i.id === 3)).toBeUndefined();
    expect(s.missed).toBe(1);
    expect(s.score).toBe(10);
  });

  it('keys 1–3 catch the item lowest in the column', () => {
    const items = [
      { id: 1, kind: 'star' as const, col: 1, y: 0.2 },
      { id: 2, kind: 'cloud' as const, col: 1, y: 0.7 },
      { id: 3, kind: 'star' as const, col: 0, y: 0.9 },
    ];
    expect(lowestInColumn(items, 1)!.id).toBe(2);
    expect(lowestInColumn(items, 2)).toBeNull();
    expect(freeColumns(items)).toEqual([0, 2]);
  });

  it('calm mode: 15 items one by one; collect or pass; passing never costs points', () => {
    const s = createCalmStars(createRng(3));
    expect(s.items).toHaveLength(15);
    expect(s.items).toContain('star');
    expect(s.items).toContain('cloud');
    while (!s.finished) calmChoose(s, s.items[s.index] === 'star');
    expect(s.score).toBe(calmMax(s));
    const t = createCalmStars(createRng(3));
    while (!t.finished) calmChoose(t, false);
    expect(t.score).toBe(0);
  });
});

/** מריץ עד שהכדור יוצא או שהמשחק נגמר */
function run(s: BreakoutState, seconds: number, targetX: number | null = null) {
  for (let i = 0; i < seconds * 120 && s.phase === 'play'; i++) stepBreakout(s, 1 / 120, { move: 0, targetX: targetX ?? s.ball.x });
}

describe('breakout (9.5.10)', () => {
  it('5 × 7 = 35 bricks inside the field, without overlaps', () => {
    const b = brickLayout();
    expect(b).toHaveLength(35);
    for (const k of b) {
      expect(k.x).toBeGreaterThanOrEqual(0);
      expect(k.x + k.w).toBeLessThanOrEqual(BP.width + 1e-9);
    }
    for (let i = 1; i < 7; i++) expect(b[i]!.x).toBeGreaterThan(b[i - 1]!.x + b[i - 1]!.w);
  });

  it('the paddle is 25% of the width and the first ball is slower; launching waits for the player', () => {
    const s = createBreakout();
    expect(paddleWidth(s)).toBe(BP.width * 0.25);
    stepBreakout(s, 0.5, { move: 0, targetX: null });
    expect(s.phase).toBe('aim');
    launch(s);
    expect(Math.hypot(s.ball.vx, s.ball.vy)).toBeCloseTo(BP.firstBallSpeed);
    expect(aimDeg({ paddleX: BP.width / 2 })).toBe(0);
  });

  it('the bounce angle follows the hit point but is never flatter than the limit', () => {
    const mid = paddleBounce(0, 300);
    expect(mid.vx).toBeCloseTo(0);
    expect(mid.vy).toBeCloseTo(-300);
    const edge = paddleBounce(1, 300);
    expect(edge.vx).toBeGreaterThan(0);
    expect(-edge.vy / 300).toBeGreaterThanOrEqual(BP.minVerticalShare - 1e-9);
    const left = paddleBounce(-5, 300);
    expect(left.vx).toBeLessThan(0);
    expect(Math.hypot(left.vx, left.vy)).toBeCloseTo(300);
  });

  it('a very fast ball does not pass through a brick, and a brick is hit only once', () => {
    const s = createBreakout();
    s.phase = 'play';
    const target = s.bricks[4 * 7 + 3]!; // השורה התחתונה, באמצע
    s.ball = { x: target.x + target.w / 2, y: target.y + 80, vx: 0, vy: -3000 };
    stepBreakout(s, 1 / 30, { move: 0, targetX: null });
    expect(target.alive).toBe(false);
    expect(s.broken).toBe(1);
    expect(s.score).toBe(BP.brickPoints);
    expect(s.ball.vy).toBeGreaterThan(0);
    expect(s.bricks.filter((k) => !k.alive)).toHaveLength(1);
  });

  it('a corner hit reflects both axes', () => {
    const s = createBreakout();
    s.phase = 'play';
    for (const k of s.bricks) k.alive = false;
    const k = s.bricks[4 * 7 + 3]!;
    k.alive = true;
    s.broken = 0;
    // מתקרבים לפינה הימנית־תחתונה באלכסון
    s.ball = { x: k.x + k.w + 10, y: k.y + k.h + 10, vx: -200, vy: -200 };
    for (let i = 0; i < 60 && k.alive; i++) stepBreakout(s, 1 / 120, { move: 0, targetX: null });
    expect(k.alive).toBe(false);
    expect(s.ball.vx).toBeGreaterThan(0);
    expect(s.ball.vy).toBeGreaterThan(0);
  });

  it('three lost balls end the game; breaking all 35 wins and stops immediately', () => {
    const s = createBreakout();
    for (let life = 0; life < 3; life++) {
      launch(s);
      run(s, 10, 0); // המחבט בפינה – הכדור יוצא
    }
    expect(s.phase).toBe('lost');
    const w = createBreakout();
    launch(w);
    // שחקן ״טוב״ שפוגע במקומות שונים במחבט
    for (let i = 0; i < 120 * 600 && w.phase !== 'won' && w.phase !== 'lost'; i++) {
      if (w.phase === 'aim') launch(w);
      stepBreakout(w, 1 / 120, { move: 0, targetX: w.ball.x + 35 * Math.sin(i / 50) });
    }
    expect(w.phase).toBe('won');
    expect(w.score).toBe(35 * BP.brickPoints);
    const t = w.t;
    stepBreakout(w, 1, { move: 0, targetX: 0 });
    expect(w.t).toBe(t);
  });

  it('the wide paddle lasts 8 active seconds after every 10 bricks', () => {
    const s = createBreakout();
    s.phase = 'play';
    s.broken = 9;
    const k = s.bricks[34]!;
    s.ball = { x: k.x + k.w / 2, y: k.y + 40, vx: 0, vy: -300 };
    for (let i = 0; i < 60 && k.alive; i++) stepBreakout(s, 1 / 120, { move: 0, targetX: null });
    expect(s.wideLeft).toBeGreaterThan(config.breakout.widePaddleSec - 0.1);
    expect(paddleWidth(s)).toBeCloseTo(BP.width * 0.25 * BP.wideFactor);
    expect(paddleTop()).toBeLessThan(BP.height);
  });
});

describe('pong (9.5.12)', () => {
  it('first to 5: 4:4 continues, 5:4 ends; a ball that left is counted once', () => {
    let s = newScore();
    for (let i = 0; i < 4; i++) {
      s = scorePoint(s, 'player', `p${i}`, 5);
      s = scorePoint(s, 'cpu', `c${i}`, 5);
    }
    expect(s.finished).toBe(false);
    s = scorePoint(s, 'player', 'x', 5);
    s = scorePoint(s, 'player', 'x', 5);
    expect(s.player).toBe(5);
    expect(s.finished).toBe(true);
    expect(s.winner).toBe('player');
  });

  it('AI reaction is normalised to frame time', () => {
    const at60 = aiStep(0, 100, 0.15, 1 / 60);
    let x = 0;
    for (let i = 0; i < 2; i++) x = aiStep(x, 100, 0.15, 1 / 120);
    expect(x).toBeCloseTo(at60, 6);
  });

  it('a full simulated match ends at exactly 5 for one side, with serve waits and bounded speed', () => {
    for (const d of [0, 1, 2] as const) {
      const rng = createRng(11 + d);
      const s = createPong(d);
      let maxSpeed = 0;
      for (let i = 0; i < 60 * 600 && s.phase !== 'over'; i++) {
        stepPong(s, 1 / 60, { move: 0, targetX: s.ball.x + 80 * Math.sin(i / 37) }, rng);
        maxSpeed = Math.max(maxSpeed, Math.hypot(s.ball.vx, s.ball.vy));
      }
      expect(s.phase).toBe('over');
      expect(Math.max(s.score.player, s.score.cpu)).toBe(config.pong.winScore);
      expect(Math.min(s.score.player, s.score.cpu)).toBeLessThan(config.pong.winScore);
      expect(s.score.countedBalls).toHaveLength(s.score.player + s.score.cpu);
      expect(maxSpeed).toBeLessThanOrEqual(PP.ballSpeed * PP.maxSpeedFactor + 1e-6);
    }
  });

  it('the player paddle returns the ball when it is in the right place', () => {
    const s = createPong(1);
    s.phase = 'play';
    s.ball = { x: 300, y: playerPaddleY() - 40, vx: 0, vy: 400, id: 1 };
    s.playerX = 300;
    for (let i = 0; i < 20; i++) stepPong(s, 1 / 60, { move: 0, targetX: null }, createRng(1));
    expect(s.ball.vy).toBeLessThan(0);
    expect(s.hits).toBe(1);
    expect(s.speedFactor).toBeCloseTo(1 + config.pong.speedUpPerHit);
  });
});
