import { config } from '../../domain/config';
import type { ThemeId } from '../../domain/types';

/**
 * שובר הלבנים (סעיף 9.5.10) – פיזיקה טהורה במגרש וירטואלי.
 * צעדי־משנה (sub-stepping) קטנים מרדיוס הכדור, כך שכדור מהיר לא עובר דרך לבנה.
 * בכל צעד־משנה נשברת לכל היותר לבנה אחת, והיא מוסרת מיד – אין פגיעה כפולה.
 */
const B = config.breakout;
const P = config.breakoutPhysics;

export interface Brick {
  id: number;
  row: number;
  col: number;
  x: number;
  y: number;
  w: number;
  h: number;
  alive: boolean;
}

export interface BreakoutState {
  phase: 'aim' | 'play' | 'won' | 'lost';
  paddleX: number;
  ball: { x: number; y: number; vx: number; vy: number };
  bricks: Brick[];
  lives: number;
  score: number;
  broken: number;
  launches: number;
  /** שניות פעילות שנותרו למחבט הרחב */
  wideLeft: number;
  t: number;
  /** אירועים לציור ולצליל: פגיעה בלבנה, במחבט או איבוד כדור */
  events: Array<{ kind: 'brick' | 'paddle' | 'lost' | 'wide'; x: number; y: number; row?: number }>;
}

export function brickLayout(): Brick[] {
  const w = (P.width - P.brickGap * (B.cols + 1)) / B.cols;
  const bricks: Brick[] = [];
  for (let r = 0; r < B.rows; r++)
    for (let c = 0; c < B.cols; c++)
      bricks.push({ id: r * B.cols + c, row: r, col: c, x: P.brickGap + c * (w + P.brickGap), y: P.brickTop + r * (P.brickHeight + P.brickGap), w, h: P.brickHeight, alive: true });
  return bricks;
}

export const paddleWidth = (s: Pick<BreakoutState, 'wideLeft'>) => P.width * P.paddleWidthShare * (s.wideLeft > 0 ? P.wideFactor : 1);
export const paddleTop = () => P.height - P.paddleBottomGap - P.paddleHeight;

export function createBreakout(): BreakoutState {
  const s: BreakoutState = { phase: 'aim', paddleX: P.width / 2, ball: { x: P.width / 2, y: 0, vx: 0, vy: 0 }, bricks: brickLayout(), lives: B.lives, score: 0, broken: 0, launches: 0, wideLeft: 0, t: 0, events: [] };
  placeOnPaddle(s);
  return s;
}

function placeOnPaddle(s: BreakoutState) {
  s.ball = { x: s.paddleX, y: paddleTop() - P.ballRadius - 1, vx: 0, vy: 0 };
}

/** זווית השיגור (מעלות מהאנך): הכדור מכוון אל מרכז המגרש, וקו הכיוון מצויר לפיה */
export function aimDeg(s: Pick<BreakoutState, 'paddleX'>): number {
  const rel = (P.width / 2 - s.paddleX) / (P.width / 2);
  return Math.max(-P.maxBounceDeg / 2, Math.min(P.maxBounceDeg / 2, rel * (P.maxBounceDeg / 2)));
}

/** שיגור: הכדור הראשון איטי יותר */
export function launch(s: BreakoutState): void {
  if (s.phase !== 'aim') return;
  const speed = s.launches === 0 ? P.firstBallSpeed : P.ballSpeed;
  const a = (aimDeg(s) * Math.PI) / 180;
  s.ball.vx = speed * Math.sin(a);
  s.ball.vy = -speed * Math.cos(a);
  s.launches++;
  s.phase = 'play';
}

/** הזווית לפי מקום הפגיעה במחבט, עם הגבלת זוויות שטוחות */
export function paddleBounce(hitRel: number, speed: number): { vx: number; vy: number } {
  const rel = Math.max(-1, Math.min(1, hitRel));
  const a = (rel * P.maxBounceDeg * Math.PI) / 180;
  let vx = speed * Math.sin(a);
  let vy = -speed * Math.cos(a);
  const minVy = P.minVerticalShare * speed;
  if (-vy < minVy) {
    vy = -minVy;
    vx = Math.sign(vx) * Math.sqrt(speed * speed - minVy * minVy);
  }
  return { vx, vy };
}

export interface BreakoutInput {
  /** תנועה במקלדת או בכפתורים: −1 שמאלה, 1 ימינה */
  move: number;
  /** מיקום יעד מעכבר או מגרירת אצבע (בקואורדינטות המגרש) */
  targetX: number | null;
}

export function stepBreakout(s: BreakoutState, dt: number, input: BreakoutInput): void {
  s.events = [];
  if (s.phase === 'won' || s.phase === 'lost') return;
  s.t += dt;
  const pw = paddleWidth(s);
  if (input.targetX !== null) s.paddleX = input.targetX;
  else s.paddleX += input.move * P.paddleSpeed * dt;
  s.paddleX = Math.max(pw / 2, Math.min(P.width - pw / 2, s.paddleX));
  if (s.phase === 'aim') {
    placeOnPaddle(s);
    return;
  }
  if (s.wideLeft > 0) s.wideLeft = Math.max(0, s.wideLeft - dt);
  const speed = Math.hypot(s.ball.vx, s.ball.vy);
  const steps = Math.max(1, Math.ceil((speed * dt) / P.maxStep));
  const h = dt / steps;
  for (let i = 0; i < steps && s.phase === 'play'; i++) subStep(s, h);
}

function subStep(s: BreakoutState, h: number) {
  const b = s.ball;
  const r = P.ballRadius;
  b.x += b.vx * h;
  b.y += b.vy * h;
  // קירות
  if (b.x < r) {
    b.x = r;
    b.vx = Math.abs(b.vx);
  } else if (b.x > P.width - r) {
    b.x = P.width - r;
    b.vx = -Math.abs(b.vx);
  }
  if (b.y < r) {
    b.y = r;
    b.vy = Math.abs(b.vy);
  }
  // מחבט
  const pw = paddleWidth(s);
  const top = paddleTop();
  if (b.vy > 0 && b.y + r >= top && b.y - r <= top + P.paddleHeight && b.x >= s.paddleX - pw / 2 - r && b.x <= s.paddleX + pw / 2 + r) {
    const v = paddleBounce((b.x - s.paddleX) / (pw / 2), Math.hypot(b.vx, b.vy));
    b.vx = v.vx;
    b.vy = v.vy;
    b.y = top - r;
    s.events.push({ kind: 'paddle', x: b.x, y: b.y });
  }
  // לבנים: לכל היותר אחת בצעד־משנה
  for (const k of s.bricks) {
    if (!k.alive) continue;
    const cx = Math.max(k.x, Math.min(b.x, k.x + k.w));
    const cy = Math.max(k.y, Math.min(b.y, k.y + k.h));
    const dx = b.x - cx;
    const dy = b.y - cy;
    if (dx * dx + dy * dy > r * r) continue;
    k.alive = false;
    s.score += P.brickPoints;
    s.broken++;
    s.events.push({ kind: 'brick', x: k.x + k.w / 2, y: k.y + k.h / 2, row: k.row });
    if (s.broken % P.wideEveryBricks === 0) {
      s.wideLeft = B.widePaddleSec;
      s.events.push({ kind: 'wide', x: b.x, y: b.y });
    }
    // כיוון ההחזרה לפי צד הפגיעה; בפינה – שני הצירים
    const inside = dx === 0 && dy === 0;
    if (inside) b.vy = -b.vy;
    else if (Math.abs(Math.abs(dx) - Math.abs(dy)) < 0.5) {
      if (dx !== 0) b.vx = Math.sign(dx) * Math.abs(b.vx);
      if (dy !== 0) b.vy = Math.sign(dy) * Math.abs(b.vy);
    } else if (Math.abs(dx) > Math.abs(dy)) b.vx = Math.sign(dx) * Math.abs(b.vx);
    else b.vy = Math.sign(dy) * Math.abs(b.vy);
    if (s.broken === s.bricks.length) {
      s.phase = 'won';
      return;
    }
    break;
  }
  // כדור שיצא למטה
  if (b.y - r > P.height) {
    s.lives--;
    s.events.push({ kind: 'lost', x: b.x, y: P.height });
    s.wideLeft = 0;
    if (s.lives <= 0) {
      s.phase = 'lost';
      return;
    }
    s.phase = 'aim';
    placeOnPaddle(s);
  }
}

const COLORS = ['#f43f5e', '#f59e0b', '#10b981', '#3b82f6', '#8b5cf6'];

/** דפוס הלבנים לפי העולם: שורות, עמודות, אלכסון או חץ */
export function brickColor(world: ThemeId, row: number, col: number): string {
  const i = world === 'sci_fi' ? col : world === 'fantasy' ? row + col : world === 'sports' ? row + Math.abs(col - 3) : row;
  return COLORS[i % COLORS.length]!;
}

