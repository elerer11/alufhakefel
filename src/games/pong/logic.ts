import { config } from '../../domain/config';
import type { Rng } from '../../domain/rng';

/** פונג ניאון – ניקוד ״ראשון ל־5״ (סעיף 9.5.12). */
export interface PongScore {
  player: number;
  cpu: number;
  server: 'player' | 'cpu';
  finished: boolean;
  winner: 'player' | 'cpu' | null;
  /** מזהי כדורים שכבר נספרו – כדור שיצא לא נספר פעמיים */
  countedBalls: string[];
}

export const newScore = (): PongScore => ({ player: 0, cpu: 0, server: 'player', finished: false, winner: null, countedBalls: [] });

export function scorePoint(s: PongScore, scorer: 'player' | 'cpu', ballId: string, winScore: number): PongScore {
  if (s.finished || s.countedBalls.includes(ballId)) return s;
  const next = { ...s, countedBalls: [...s.countedBalls, ballId], [scorer]: s[scorer] + 1 } as PongScore;
  // המגיש הבא: מי שהפסיד בנקודה
  next.server = scorer === 'player' ? 'cpu' : 'player';
  if (next[scorer] >= winScore) {
    next.finished = true;
    next.winner = scorer;
  }
  return next;
}

/** תגובת המחשב מנורמלת לזמן פריים: reaction הוא החלק מהמרחק שנסגר בכל 1/60 שנייה */
export function aiStep(paddleX: number, targetX: number, reaction: number, dtSec: number): number {
  const k = 1 - Math.pow(1 - reaction, dtSec * 60);
  return paddleX + (targetX - paddleX) * k;
}

/* ---------------- פיזיקה ---------------- */


const PP = config.pongPhysics;
export type PongDifficulty = 0 | 1 | 2;

export interface PongState {
  difficulty: PongDifficulty;
  phase: 'serve' | 'play' | 'over';
  ball: { x: number; y: number; vx: number; vy: number; id: number };
  playerX: number;
  cpuX: number;
  score: PongScore;
  /** מילישניות עד ההגשה */
  serveIn: number;
  speedFactor: number;
  hits: number;
  t: number;
  trail: Array<{ x: number; y: number }>;
  events: Array<{ kind: 'hit' | 'wall' | 'point'; x: number; y: number; by?: 'player' | 'cpu' }>;
}

export const playerPaddleY = () => PP.height - PP.paddleGap - PP.paddleHeight;
export const cpuPaddleY = () => PP.paddleGap;

export function createPong(difficulty: PongDifficulty): PongState {
  return { difficulty, phase: 'serve', ball: { x: PP.width / 2, y: PP.height / 2, vx: 0, vy: 0, id: 1 }, playerX: PP.width / 2, cpuX: PP.width / 2, score: newScore(), serveIn: PP.serveDelayMs, speedFactor: 1, hits: 0, t: 0, trail: [], events: [] };
}

function serve(s: PongState, rng: Rng) {
  const a = ((rng.next() * 2 - 1) * PP.maxServeDeg * Math.PI) / 180;
  // המגיש שולח את הכדור אל הצד השני
  const dir = s.score.server === 'player' ? -1 : 1;
  s.speedFactor = 1;
  s.ball.vx = PP.ballSpeed * Math.sin(a);
  s.ball.vy = dir * PP.ballSpeed * Math.cos(a);
  s.phase = 'play';
}

function bounce(s: PongState, paddleX: number, up: boolean) {
  s.speedFactor = Math.min(PP.maxSpeedFactor, s.speedFactor * (1 + config.pong.speedUpPerHit));
  const rel = Math.max(-1, Math.min(1, (s.ball.x - paddleX) / (PP.paddleWidth / 2)));
  const a = (rel * PP.maxBounceDeg * Math.PI) / 180;
  const v = PP.ballSpeed * s.speedFactor;
  s.ball.vx = v * Math.sin(a);
  s.ball.vy = (up ? -1 : 1) * v * Math.cos(a);
  s.hits++;
}

export interface PongInput {
  move: number;
  targetX: number | null;
}

export function stepPong(s: PongState, dt: number, input: PongInput, rng: Rng): void {
  s.events = [];
  if (s.phase === 'over') return;
  s.t += dt;
  const half = PP.paddleWidth / 2;
  // השחקן: מקלדת או כפתורים במהירות קבועה; עכבר או החלקה – התקרבות מרוככת
  if (input.targetX !== null) s.playerX += (input.targetX - s.playerX) * (1 - Math.pow(1 - PP.swipeSmoothing, dt * 60));
  else s.playerX += input.move * PP.playerSpeed * dt;
  s.playerX = Math.max(half, Math.min(PP.width - half, s.playerX));
  // המחשב: עוקב אחרי כדור שמתקרב אליו; כשהכדור מתרחק – חוזר בעדינות למרכז
  // מהירות המחשב מוגבלת (לפי הקושי), אחרת הוא לא מחמיץ לעולם
  const coming = s.phase === 'play' && s.ball.vy < 0;
  const want = coming ? aiStep(s.cpuX, s.ball.x, config.pong.aiReaction[s.difficulty]!, dt) : aiStep(s.cpuX, PP.width / 2, PP.centerReturn, dt);
  const maxMove = PP.cpuMaxSpeed[s.difficulty]! * dt;
  s.cpuX += Math.max(-maxMove, Math.min(maxMove, want - s.cpuX));
  s.cpuX = Math.max(half, Math.min(PP.width - half, s.cpuX));

  if (s.phase === 'serve') {
    s.ball.x = PP.width / 2;
    s.ball.y = PP.height / 2;
    s.serveIn -= dt * 1000;
    if (s.serveIn <= 0) serve(s, rng);
    return;
  }
  const r = PP.ballRadius;
  const steps = Math.max(1, Math.ceil((Math.hypot(s.ball.vx, s.ball.vy) * dt) / (r / 2)));
  const h = dt / steps;
  for (let i = 0; i < steps && s.phase === 'play'; i++) {
    const b = s.ball;
    b.x += b.vx * h;
    b.y += b.vy * h;
    if (b.x < r) {
      b.x = r;
      b.vx = Math.abs(b.vx);
      s.events.push({ kind: 'wall', x: b.x, y: b.y });
    } else if (b.x > PP.width - r) {
      b.x = PP.width - r;
      b.vx = -Math.abs(b.vx);
      s.events.push({ kind: 'wall', x: b.x, y: b.y });
    }
    const py = playerPaddleY();
    if (b.vy > 0 && b.y + r >= py && b.y - r <= py + PP.paddleHeight && Math.abs(b.x - s.playerX) <= half + r) {
      b.y = py - r;
      bounce(s, s.playerX, true);
      s.events.push({ kind: 'hit', x: b.x, y: b.y, by: 'player' });
    }
    const cy = cpuPaddleY();
    if (b.vy < 0 && b.y - r <= cy + PP.paddleHeight && b.y + r >= cy && Math.abs(b.x - s.cpuX) <= half + r) {
      b.y = cy + PP.paddleHeight + r;
      bounce(s, s.cpuX, false);
      s.events.push({ kind: 'hit', x: b.x, y: b.y, by: 'cpu' });
    }
    const out = b.y < -r ? 'player' : b.y > PP.height + r ? 'cpu' : null;
    if (out) {
      // כדור שיצא נספר פעם אחת בלבד (לפי המזהה שלו)
      s.score = scorePoint(s.score, out, String(b.id), config.pong.winScore);
      s.events.push({ kind: 'point', x: b.x, y: b.y, by: out });
      s.trail = [];
      if (s.score.finished) s.phase = 'over';
      else {
        s.phase = 'serve';
        s.serveIn = PP.serveDelayMs;
        s.ball = { x: PP.width / 2, y: PP.height / 2, vx: 0, vy: 0, id: b.id + 1 };
      }
    }
  }
  if (s.phase === 'play') {
    s.trail.push({ x: s.ball.x, y: s.ball.y });
    if (s.trail.length > PP.trail) s.trail.shift();
  }
}
