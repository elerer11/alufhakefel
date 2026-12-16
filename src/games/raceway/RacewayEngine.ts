import type { ThemeId } from '../../domain/types';
import { CALM_STOP_Z, type RaceState } from './logic';

/**
 * ציור מרוץ הניאון ב־Canvas: כביש פרספקטיבה פסאודו־תלת־ממדי של 3 נתיבים לכיוון נקודת מגוז,
 * נוף בשכבות שנעות בקצבים שונים, קימורים מתונים, פסים מתחלפים, קווי מהירות ומכונית במבט מאחור.
 * הציור לא שומר מצב משחק: הוא מקבל את מצב הסימולציה ואת מיקום המכונית ומצייר פריים.
 * הספרות על השערים תמיד ישרות. כל השערים באותו צבע.
 */
interface Palette {
  skyTop: string;
  skyBottom: string;
  far: string;
  near: string;
  ground: string;
  road: string;
  roadAlt: string;
  edge: string;
  edgeAlt: string;
  lane: string;
  gate: string;
  gateText: string;
  speed: string;
}

const PALETTES: Record<ThemeId, Palette> = {
  default_bootcamp: { skyTop: '#050816', skyBottom: '#1a1446', far: '#241b5c', near: '#120f33', ground: '#0a0b22', road: '#1b1d3a', roadAlt: '#202347', edge: '#22d3ee', edgeAlt: '#a78bfa', lane: '#e2e8f0', gate: '#22d3ee', gateText: '#ffffff', speed: 'rgba(34,211,238,0.35)' },
  sci_fi: { skyTop: '#030312', skyBottom: '#2b0f4d', far: '#3a1670', near: '#1c0b3a', ground: '#0b0618', road: '#1a1430', roadAlt: '#221a3d', edge: '#e879f9', edgeAlt: '#38bdf8', lane: '#f5d0fe', gate: '#e879f9', gateText: '#ffffff', speed: 'rgba(232,121,249,0.35)' },
  fantasy: { skyTop: '#2a1846', skyBottom: '#f59e0b', far: '#5b3a7a', near: '#14532d', ground: '#166534', road: '#3f3a33', roadAlt: '#4a443b', edge: '#fde68a', edgeAlt: '#f472b6', lane: '#fef3c7', gate: '#fbbf24', gateText: '#1c1917', speed: 'rgba(253,230,138,0.35)' },
  sports: { skyTop: '#0c1a3a', skyBottom: '#1e3a8a', far: '#1e293b', near: '#14532d', ground: '#15803d', road: '#b45309', roadAlt: '#c2410c', edge: '#ffffff', edgeAlt: '#facc15', lane: '#ffffff', gate: '#facc15', gateText: '#111827', speed: 'rgba(255,255,255,0.35)' },
};

/** כמה מהר הכביש מתכווץ לעומק (z=1 – באופק) */
const DEPTH = 4;
const scaleAt = (z: number) => 1 / (1 + z * DEPTH);

export interface DrawOpts {
  world: ThemeId;
  still: boolean;
  /** מיקום רציף של המכונית בין הנתיבים (-1..1) */
  carX: number;
  /** הטיה במעבר נתיב (-1..1) */
  tilt: number;
  /** שובל זהב אחרי שער נכון באתגר (0..1) */
  trail: number;
  /** זמן אמת בשניות (לעשן האגזוז) */
  time: number;
}

export function drawRace(ctx: CanvasRenderingContext2D, w: number, h: number, s: RaceState, o: DrawOpts) {
  const P = PALETTES[o.world];
  const horizon = h * 0.32;
  const bottom = h;
  const roadHalf = w * 0.46;
  const curve = (z: number) => (o.still ? 0 : Math.sin(s.distance * 0.03) * w * 0.12 * z * z);
  const cx = (z: number) => w / 2 + curve(z);
  const yAt = (z: number) => horizon + (bottom - horizon) * scaleAt(z);
  const laneX = (z: number, lane: number) => cx(z) + lane * ((roadHalf * 2) / 3) * scaleAt(z);

  // שמיים
  const sky = ctx.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, P.skyTop);
  sky.addColorStop(1, P.skyBottom);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, horizon + 1);

  // נוף בשכבות: רחוק (איטי) וקרוב (מהיר יותר)
  const layer = (color: string, speed: number, amp: number, base: number, period: number) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, horizon);
    const shift = (s.distance * speed) % period;
    for (let x = -period; x <= w + period; x += period / 8) {
      const t = ((x + shift) / period) * Math.PI * 2;
      ctx.lineTo(x, horizon - base - amp * (0.5 + 0.5 * Math.sin(t) * Math.cos(t * 0.5)));
    }
    ctx.lineTo(w, horizon);
    ctx.closePath();
    ctx.fill();
  };
  layer(P.far, o.still ? 0 : 2, h * 0.08, h * 0.02, w * 0.6);
  layer(P.near, o.still ? 0 : 5, h * 0.05, 0, w * 0.35);

  // קרקע
  ctx.fillStyle = P.ground;
  ctx.fillRect(0, horizon, w, h - horizon);

  // כביש בקטעים: פסים מתחלפים ושוליים
  const SEG = 0.05;
  const offset = (s.distance * 0.02) % (SEG * 2);
  for (let z = 1; z > -SEG; z -= SEG) {
    const z1 = Math.max(0, z);
    const z2 = Math.max(0, z - SEG);
    const k = Math.floor((z + offset) / SEG) % 2 === 0;
    const y1 = yAt(z1);
    const y2 = yAt(z2);
    const h1 = roadHalf * scaleAt(z1);
    const h2 = roadHalf * scaleAt(z2);
    const quad = (x1: number, hw1: number, x2: number, hw2: number, color: string) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(x1 - hw1, y1);
      ctx.lineTo(x1 + hw1, y1);
      ctx.lineTo(x2 + hw2, y2);
      ctx.lineTo(x2 - hw2, y2);
      ctx.closePath();
      ctx.fill();
    };
    quad(cx(z1), h1 * 1.08, cx(z2), h2 * 1.08, k ? P.edge : P.edgeAlt);
    quad(cx(z1), h1, cx(z2), h2, k ? P.road : P.roadAlt);
    if (k) {
      // קווי נתיב מקווקווים
      for (const lane of [-0.5, 0.5]) {
        const lw1 = Math.max(1, 6 * scaleAt(z1));
        const lw2 = Math.max(1, 6 * scaleAt(z2));
        quad(laneX(z1, lane * 2), lw1 / 2, laneX(z2, lane * 2), lw2 / 2, P.lane);
      }
    }
  }

  // קווי מהירות באתגר
  if (!o.still && s.mode === 'challenge') {
    ctx.strokeStyle = P.speed;
    ctx.lineWidth = 2;
    for (let i = 0; i < 10; i++) {
      const ang = (i / 10) * Math.PI + 0.15;
      const r0 = (((s.distance * 3 + i * 37) % 100) / 100) * w * 0.6;
      const x0 = cx(1) + Math.cos(ang) * r0 * (i % 2 ? 1 : -1);
      const y0 = horizon + Math.sin(ang) * r0 * 0.5;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x0 + (x0 - cx(1)) * 0.15, y0 + (y0 - horizon) * 0.15);
      ctx.stroke();
    }
  }

  // שורת השערים
  const row = s.row;
  if (row && row.z <= 1.05) {
    const z = Math.max(0, row.z);
    const sc = scaleAt(z);
    const y = yAt(z);
    const gw = ((roadHalf * 2) / 3) * sc * 0.86;
    const gh = Math.max(26, h * 0.42 * sc);
    for (let i = 0; i < 3; i++) {
      const lane = i - 1;
      const x = laneX(z, lane);
      ctx.strokeStyle = P.gate;
      ctx.lineWidth = Math.max(2, 8 * sc);
      ctx.shadowColor = P.gate;
      ctx.shadowBlur = o.still ? 0 : 12 * sc;
      ctx.beginPath();
      ctx.moveTo(x - gw / 2, y);
      ctx.lineTo(x - gw / 2, y - gh);
      ctx.lineTo(x + gw / 2, y - gh);
      ctx.lineTo(x + gw / 2, y);
      ctx.stroke();
      ctx.shadowBlur = 0;
      // לוח המספר – תמיד ישר וקריא
      // התווית נשארת בתוך השער: גודל הגופן נקבע לפי רוחב השער ומספר הספרות
      const label = String(row.options[i]);
      const bw = gw * 0.92;
      const fs = Math.max(9, Math.min(56, bw / (label.length * 0.62 + 0.5)));
      const bh = fs * 1.35;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(x - bw / 2, y - gh - bh * 0.15, bw, bh);
      ctx.strokeRect(x - bw / 2, y - gh - bh * 0.15, bw, bh);
      ctx.fillStyle = P.gateText;
      ctx.font = `800 ${fs}px Heebo, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, x, y - gh + bh * 0.35);
    }
    // קו עצירה במצב רגוע
    if (s.mode === 'calm' && s.waiting !== 'none') {
      const ys = yAt(Math.max(0, CALM_STOP_Z - 0.06));
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.fillRect(cx(0) - roadHalf * scaleAt(CALM_STOP_Z), ys, roadHalf * 2 * scaleAt(CALM_STOP_Z), 3);
    }
  }

  drawCar(ctx, w, h, laneX(0, o.carX), o, s.mode === 'challenge' && s.row !== null);
}

function drawCar(ctx: CanvasRenderingContext2D, w: number, h: number, x: number, o: DrawOpts, moving: boolean) {
  const cw = Math.min(w * 0.24, 170);
  const ch = cw * 0.55;
  const y = h - ch * 0.25;
  ctx.save();
  ctx.translate(x, y);
  if (!o.still) ctx.rotate(o.tilt * 0.12);

  // שובל זהב קצר
  if (o.trail > 0) {
    const g = ctx.createLinearGradient(0, 0, 0, ch * 1.6);
    g.addColorStop(0, `rgba(251,191,36,${0.7 * o.trail})`);
    g.addColorStop(1, 'rgba(251,191,36,0)');
    ctx.fillStyle = g;
    ctx.fillRect(-cw * 0.35, -ch * 0.1, cw * 0.7, ch * 1.6);
  }
  // עשן אגזוז
  if (!o.still && moving) {
    for (let i = 0; i < 3; i++) {
      const t = (o.time * 1.5 + i / 3) % 1;
      ctx.fillStyle = `rgba(200,200,220,${0.35 * (1 - t)})`;
      ctx.beginPath();
      ctx.arc(-cw * 0.28 + Math.sin(i * 2 + o.time) * 4, -ch * 0.05 + t * ch * 0.6, 4 + t * 10, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // צמיגים
  ctx.fillStyle = '#0b0b0f';
  ctx.fillRect(-cw * 0.5, -ch * 0.42, cw * 0.18, ch * 0.42);
  ctx.fillRect(cw * 0.32, -ch * 0.42, cw * 0.18, ch * 0.42);
  // גוף בגרדיאנט
  const body = ctx.createLinearGradient(0, -ch, 0, 0);
  body.addColorStop(0, '#67e8f9');
  body.addColorStop(1, '#0e7490');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-cw * 0.46, -ch * 0.12);
  ctx.lineTo(-cw * 0.44, -ch * 0.55);
  ctx.lineTo(-cw * 0.28, -ch * 0.8);
  ctx.lineTo(cw * 0.28, -ch * 0.8);
  ctx.lineTo(cw * 0.44, -ch * 0.55);
  ctx.lineTo(cw * 0.46, -ch * 0.12);
  ctx.closePath();
  ctx.fill();
  // חלון אחורי
  ctx.fillStyle = 'rgba(15,23,42,0.85)';
  ctx.fillRect(-cw * 0.24, -ch * 0.76, cw * 0.48, ch * 0.18);
  // ספוילר
  ctx.fillStyle = '#083344';
  ctx.fillRect(-cw * 0.5, -ch * 0.92, cw, ch * 0.08);
  ctx.fillRect(-cw * 0.36, -ch * 0.86, cw * 0.05, ch * 0.12);
  ctx.fillRect(cw * 0.31, -ch * 0.86, cw * 0.05, ch * 0.12);
  // פנסים אחוריים
  ctx.fillStyle = '#f43f5e';
  ctx.fillRect(-cw * 0.42, -ch * 0.48, cw * 0.16, ch * 0.09);
  ctx.fillRect(cw * 0.26, -ch * 0.48, cw * 0.16, ch * 0.09);
  // לוחית
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(-cw * 0.13, -ch * 0.34, cw * 0.26, ch * 0.15);
  ctx.fillStyle = '#0f172a';
  ctx.font = `800 ${Math.max(9, ch * 0.12)}px Heebo, system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('MATH', 0, -ch * 0.265);
  ctx.restore();
}
