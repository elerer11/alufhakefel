import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp } from 'lucide-react';
import { useApp } from '../../app/appContext';
import { strings } from '../../content/fullStrings';
import type { Txt } from '../../content/he';
import { toLocalDate } from '../../domain/clock';
import { config } from '../../domain/config';
import { audio } from '../../services/audioService';
import { Button } from '../../ui/Button';
import { reducedMotion } from '../../ui/motion';
import { breakLockReason } from '../breaks/lock';
import { useFittedCanvas, useFrameLoop, worldContext } from '../engine';
import { GameShell } from '../GameShell';
import { enqueueDir, newSnake, step, type Dir, type SnakeState } from './logic';

const S = strings.snake;
const G = config.snake.grid;
const V = config.snakeView;
const SPEED_KEYS = ['calm', 'normal', 'fast'] as const;
const MAX_SEC = config.breakRoundMaxMinutes * 60;
const KEY_DIR: Record<string, Dir> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
}

function draw(ctx: CanvasRenderingContext2D, s: SnakeState, parts: Particle[], time: number, still: boolean) {
  const W = G;
  const g = ctx.createRadialGradient(W / 2, W / 2, 1, W / 2, W / 2, W * 0.75);
  g.addColorStop(0, '#0f172a');
  g.addColorStop(1, '#020617');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, W);
  // רשת ציאן עדינה
  ctx.strokeStyle = 'rgba(34,211,238,0.08)';
  ctx.lineWidth = 0.04;
  for (let i = 1; i < W; i++) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, W);
    ctx.moveTo(0, i);
    ctx.lineTo(W, i);
    ctx.stroke();
  }
  // אזהרת קצה עדינה בקירות סגורים
  const head = s.snake[0]!;
  if (s.walls === 'closed' && s.status === 'playing') {
    const d = s.queue[0] ?? s.dir;
    const near = (d === 'left' && head.x === 0) || (d === 'right' && head.x === W - 1) || (d === 'up' && head.y === 0) || (d === 'down' && head.y === W - 1);
    if (near) {
      ctx.strokeStyle = 'rgba(251,191,36,0.8)';
      ctx.lineWidth = 0.25;
      ctx.beginPath();
      const e = 0.12;
      const [x1, y1, x2, y2] = d === 'left' ? [e, 0, e, W] : d === 'right' ? [W - e, 0, W - e, W] : d === 'up' ? [0, e, W, e] : [0, W - e, W, W - e];
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }
  }
  // אוכל אדום פועם
  if (s.food) {
    const pulse = still ? 0.38 : 0.34 + 0.06 * Math.sin(time * 6);
    ctx.fillStyle = '#ef4444';
    ctx.shadowColor = '#ef4444';
    ctx.shadowBlur = still ? 0 : 0.6;
    ctx.beginPath();
    ctx.arc(s.food.x + 0.5, s.food.y + 0.5, pulse, 0, Math.PI * 2);
    ctx.fill();
  }
  // גוף וראש
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#0e7490';
  for (let i = s.snake.length - 1; i >= 1; i--) {
    const c = s.snake[i]!;
    ctx.fillRect(c.x + 0.08, c.y + 0.08, 0.84, 0.84);
  }
  ctx.fillStyle = '#22d3ee';
  ctx.shadowColor = '#22d3ee';
  ctx.shadowBlur = still ? 0 : 0.8;
  ctx.fillRect(head.x + 0.04, head.y + 0.04, 0.92, 0.92);
  ctx.shadowBlur = 0;
  // עיניים לכיוון התנועה
  const d = s.dir;
  const fx = d === 'left' ? -0.18 : d === 'right' ? 0.18 : 0;
  const fy = d === 'up' ? -0.18 : d === 'down' ? 0.18 : 0;
  const side = d === 'up' || d === 'down' ? [{ x: -0.2, y: 0 }, { x: 0.2, y: 0 }] : [{ x: 0, y: -0.2 }, { x: 0, y: 0.2 }];
  ctx.fillStyle = '#020617';
  for (const e of side) {
    ctx.beginPath();
    ctx.arc(head.x + 0.5 + fx + e.x, head.y + 0.5 + fy + e.y, 0.09, 0, Math.PI * 2);
    ctx.fill();
  }
  // חלקיקים
  for (const p of parts) {
    ctx.fillStyle = `rgba(248,113,113,${Math.max(0, p.life)})`;
    ctx.fillRect(p.x - 0.07, p.y - 0.07, 0.14, 0.14);
  }
  // סימון עדין של מקום ההתנגשות
  if (s.crashAt) {
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 0.12;
    ctx.beginPath();
    ctx.arc(s.crashAt.x + 0.5, s.crashAt.y + 0.5, 0.7, 0, Math.PI * 2);
    ctx.stroke();
  }
}

/** שעון המשחק: זמן לאנימציה וזמן פעיל (אחרי ההתחלה) לאורך המרבי של הסבב */
function advance(c: { time: number; active: number }, dt: number, active: boolean) {
  if (active) c.active += dt;
  else c.time += dt;
}

function moveParticles(parts: Particle[], dt: number): Particle[] {
  for (const p of parts) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt * 1.8;
  }
  return parts.filter((p) => p.life > 0);
}

interface Hud {
  score: number;
  len: number;
  started: boolean;
}

function Play({ paused, speedMs, walls, still, onFinish }: { paused: boolean; speedMs: number; walls: 'open' | 'closed'; still: boolean; onFinish(s: SnakeState, timeUp: boolean): void }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [initial] = useState(() => newSnake(G, walls, Math.random));
  const sRef = useRef<SnakeState>(initial);
  const parts = useRef<Particle[]>([]);
  const acc = useRef(0);
  const clockRef = useRef({ time: 0, active: 0 });
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const [hud, setHud] = useState<Hud>({ score: 0, len: initial.snake.length, started: false });
  const [over, setOver] = useState(false);
  const finishRef = useRef(onFinish);
  useEffect(() => {
    finishRef.current = onFinish;
  });

  const paint = useCallback(() => {
    const c = canvasRef.current;
    const ctx = c && worldContext(c, G);
    if (ctx) draw(ctx, sRef.current, parts.current, clockRef.current.time, still);
  }, [still]);
  useFittedCanvas(boxRef, canvasRef, G, G, { maxCss: V.maxPx, maxHeightShare: 0.58 }, paint);

  const start = useCallback(() => {
    setHud((h) => (h.started ? h : { ...h, started: true }));
  }, []);

  const turn = useCallback(
    (d: Dir) => {
      if (paused || over) return;
      sRef.current = enqueueDir(sRef.current, d);
      start();
    },
    [paused, over, start],
  );

  useFrameLoop(!paused && !over, (dt) => {
    const c = clockRef.current;
    advance(c, dt, false);
    parts.current = moveParticles(parts.current, dt);
    if (hud.started) {
      advance(c, dt, true);
      acc.current += dt * 1000;
      while (acc.current >= speedMs && sRef.current.status === 'playing') {
        acc.current -= speedMs;
        const before = sRef.current.score;
        sRef.current = step(sRef.current, Math.random, V.foodPoints);
        if (sRef.current.score > before) {
          audio.play('pop');
          const h = sRef.current.snake[0]!;
          if (!still)
            for (let i = 0; i < V.particles; i++) {
              const a = (i / V.particles) * Math.PI * 2;
              parts.current.push({ x: h.x + 0.5, y: h.y + 0.5, vx: Math.cos(a) * 3, vy: Math.sin(a) * 3, life: 1 });
            }
        }
      }
      const s = sRef.current;
      setHud((x) => (x.score === s.score && x.len === s.snake.length ? x : { ...x, score: s.score, len: s.snake.length }));
    }
    paint();
    const s = sRef.current;
    const timeUp = c.active >= MAX_SEC;
    if (s.status !== 'playing' || timeUp) {
      setOver(true);
      audio.play(s.status === 'won' ? 'level_up' : 'point');
      finishRef.current(s, timeUp && s.status === 'playing');
      return false;
    }
  });

  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (paused) return;
      const t = e.target as HTMLElement | null;
      const d = KEY_DIR[e.key];
      if (d) {
        e.preventDefault();
        turn(d);
      } else if ((e.key === ' ' || e.key === 'Enter') && (!t || t.tagName !== 'BUTTON')) {
        e.preventDefault();
        start();
      }
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [paused, turn, start]);

  /** החלקה: רק בשטח המשחק ובזמן משחק פעיל, מסף של 30px */
  const onDown = (e: React.PointerEvent) => {
    if (paused || over) return;
    swipe.current = { x: e.clientX, y: e.clientY };
    start();
  };
  const onMove = (e: React.PointerEvent) => {
    const s0 = swipe.current;
    if (!s0 || !hud.started) return;
    const dx = e.clientX - s0.x;
    const dy = e.clientY - s0.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < config.snake.swipePx) return;
    turn(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up');
    swipe.current = { x: e.clientX, y: e.clientY };
  };

  const arrow = (d: Dir, label: string, icon: React.ReactNode, cls: string) => (
    <Button className={`flex items-center justify-center ${cls}`} aria-label={label} onClick={() => turn(d)} data-testid={`snake-${d}`}>
      {icon}
    </Button>
  );

  return (
    <section className="flex flex-col items-center gap-3" data-testid="snake" data-started={hud.started} data-score={hud.score} data-length={hud.len}>
      <p className="num text-xl font-bold" data-testid="snake-hud">
        {S.hud(hud.score, hud.len)}
      </p>
      <div ref={boxRef} className="relative flex w-full justify-center">
        <canvas ref={canvasRef} className="block touch-none rounded-2xl border-2 border-[#22d3ee]/40" role="img" tabIndex={0} aria-label={S.area} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={() => (swipe.current = null)} data-testid="snake-canvas" />
        {!hud.started && <p className="pointer-events-none absolute top-1/2 rounded-xl bg-black/60 px-4 py-2 text-center text-lg font-bold text-white">{S.pressToStart}</p>}
      </div>
      <div className="math-ltr grid w-56 grid-cols-3 grid-rows-2 gap-2" role="group" aria-label={S.arrows}>
        {arrow('up', strings.breaks.up, <ArrowUp aria-hidden="true" />, 'col-start-2')}
        {arrow('left', strings.breaks.left, <ArrowLeft aria-hidden="true" />, 'col-start-1 row-start-2')}
        {arrow('down', strings.breaks.down, <ArrowDown aria-hidden="true" />, 'col-start-2 row-start-2')}
        {arrow('right', strings.breaks.right, <ArrowRight aria-hidden="true" />, 'col-start-3 row-start-2')}
      </div>
    </section>
  );
}

/** סנייק ניאון (סעיף 9.5.11) */
export function Snake() {
  const { envelope, clock } = useApp();
  const p = envelope!.profile;
  const still = reducedMotion(p.preferences.calm, p.preferences.reducedMotion);
  const [speed, setSpeed] = useState(0);
  const [walls, setWalls] = useState<'open' | 'closed'>('open');
  const [run, setRun] = useState(0);
  const [end, setEnd] = useState<{ title: Txt; note: string } | null>(null);
  const lock = breakLockReason('snake', p, toLocalDate(clock.now()));
  const speedName = useId();
  const wallName = useId();

  return (
    <GameShell
      game="snake"
      title={S.title}
      instructions={S.instructions}
      demo={S.demo.map((caption) => ({ caption }))}
      startBlocked={lock}
      bestMode={SPEED_KEYS[speed]}
      bestMax={null}
      center="breaks"
      centerLabel={strings.breaks.back}
      againLabel={strings.breaks.again}
      endTitle={end?.title}
      breakGame
      setup={
        <div className="flex flex-col gap-3">
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-lg font-bold">{S.speed}</legend>
            {config.snake.speedsMs.map((ms, i) => (
              <label key={ms} className="flex items-center gap-3 rounded-2xl border border-line p-3 text-lg">
                <input type="radio" name={speedName} className="h-6 w-6" checked={speed === i} onChange={() => setSpeed(i)} data-testid={`speed-${SPEED_KEYS[i]}`} />
                <span>{S.speeds[i]}</span>
              </label>
            ))}
          </fieldset>
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-lg font-bold">{S.walls}</legend>
            {(['open', 'closed'] as const).map((w) => (
              <label key={w} className="flex items-center gap-3 rounded-2xl border border-line p-3 text-lg">
                <input type="radio" name={wallName} className="h-6 w-6" checked={walls === w} onChange={() => setWalls(w)} data-testid={`walls-${w}`} />
                <span>{S[w]}</span>
              </label>
            ))}
          </fieldset>
        </div>
      }
      onStart={() => {
        setEnd(null);
        setRun((r) => r + 1);
      }}
      endDetails={() => end?.note && <p className="text-lg">{end.note}</p>}
    >
      {(api) => (
        <Play
          key={run}
          paused={api.paused}
          speedMs={config.snake.speedsMs[speed]!}
          walls={walls}
          still={still}
          onFinish={(s, timeUp) => {
            const wall = s.crashAt && s.walls === 'closed' && s.snake.length > 0 && (s.crashAt.x === s.snake[0]!.x && s.crashAt.y === s.snake[0]!.y);
            setEnd({ title: s.status === 'won' ? S.won : S.over, note: s.status === 'lost' ? (wall ? S.crashWall : S.crashTail) : '' });
            api.finish({ score: s.score, max: null, mathTasks: 0, mode: SPEED_KEYS[speed], timeUp });
          }}
        />
      )}
    </GameShell>
  );
}
