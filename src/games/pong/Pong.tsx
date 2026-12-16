import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { useApp } from '../../app/appContext';
import { strings } from '../../content/fullStrings';
import type { Txt } from '../../content/he';
import { toLocalDate } from '../../domain/clock';
import { config } from '../../domain/config';
import { createRng, type Rng } from '../../domain/rng';
import { audio } from '../../services/audioService';
import { reducedMotion } from '../../ui/motion';
import { breakLockReason } from '../breaks/lock';
import { pointerToWorld, roundRect, useFittedCanvas, useFrameLoop, worldContext } from '../engine';
import { GameShell } from '../GameShell';
import { HoldButton } from '../HoldButton';
import { cpuPaddleY, createPong, playerPaddleY, stepPong, type PongDifficulty, type PongState } from './logic';

const T = strings.pong;
const P = config.pongPhysics;
const WIN = config.pong.winScore;
const MAX_SEC = config.breakRoundMaxMinutes * 60;
const LEVEL_KEYS = ['easy', 'normal', 'hard'] as const;

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
}

function draw(ctx: CanvasRenderingContext2D, s: PongState, parts: Particle[], still: boolean) {
  ctx.fillStyle = '#020617';
  ctx.fillRect(0, 0, P.width, P.height);
  // מסגרת פנימית לבנה חצי־שקופה וקו אמצע מקווקו
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 3;
  roundRect(ctx, 10, 10, P.width - 20, P.height - 20, 18);
  ctx.stroke();
  ctx.setLineDash([14, 14]);
  ctx.beginPath();
  ctx.moveTo(20, P.height / 2);
  ctx.lineTo(P.width - 20, P.height / 2);
  ctx.stroke();
  ctx.setLineDash([]);
  // מחבטים
  const paddle = (x: number, y: number, color: string) => {
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = still ? 0 : 18;
    roundRect(ctx, x - P.paddleWidth / 2, y, P.paddleWidth, P.paddleHeight, P.paddleHeight / 2);
    ctx.fill();
  };
  paddle(s.cpuX, cpuPaddleY(), '#f43f5e');
  paddle(s.playerX, playerPaddleY(), '#22d3ee');
  ctx.shadowBlur = 0;
  // שובל קצר
  if (!still)
    s.trail.forEach((t, i) => {
      ctx.fillStyle = `rgba(255,255,255,${((i + 1) / s.trail.length) * 0.25})`;
      ctx.beginPath();
      ctx.arc(t.x, t.y, P.ballRadius * ((i + 1) / s.trail.length), 0, Math.PI * 2);
      ctx.fill();
    });
  for (const p of parts) {
    ctx.fillStyle = p.color;
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillRect(p.x - 3, p.y - 3, 6, 6);
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#ffffff';
  ctx.shadowColor = '#ffffff';
  ctx.shadowBlur = still ? 0 : 14;
  ctx.beginPath();
  ctx.arc(s.ball.x, s.ball.y, P.ballRadius, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
}

function moveParticles(parts: Particle[], dt: number): Particle[] {
  for (const p of parts) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt * 2.2;
  }
  return parts.filter((p) => p.life > 0);
}

/** לוח תוצאות: ״השחקן״ / ״המחשב״, פס עד 5 לכל צד וסימון המגיש */
function Board({ s }: { s: PongState['score'] }) {
  const row = (who: 'player' | 'cpu', label: string, color: string) => (
    <div className="flex items-center gap-2">
      <span className="w-20 text-base font-bold">{label}</span>
      <span className="num w-6 text-xl font-extrabold">{s[who]}</span>
      <span className="math-ltr flex flex-1 gap-1" aria-hidden="true">
        {Array.from({ length: WIN }, (_, i) => (
          <span key={i} className="h-2 flex-1 rounded-full" style={{ background: i < s[who] ? color : 'rgba(148,163,184,0.25)' }} />
        ))}
      </span>
      <span className="w-12 text-sm text-ink-muted">{s.server === who && !s.finished ? T.serving : ''}</span>
    </div>
  );
  return (
    <div className="glass flex w-full max-w-md flex-col gap-1 p-3" data-testid="pong-board" data-player={s.player} data-cpu={s.cpu}>
      {row('cpu', T.cpu, '#f43f5e')}
      {row('player', T.player, '#22d3ee')}
      <p className="sr-only" aria-live="polite">
        {T.resultLine(s.player, s.cpu)}
      </p>
    </div>
  );
}

function Play({ paused, difficulty, still, onFinish }: { paused: boolean; difficulty: PongDifficulty; still: boolean; onFinish(s: PongState, timeUp: boolean): void }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [rng] = useState<Rng>(() => createRng());
  const [initial] = useState(() => createPong(difficulty));
  const sRef = useRef<PongState>(initial);
  const parts = useRef<Particle[]>([]);
  const move = useRef({ left: false, right: false });
  const target = useRef<number | null>(null);
  const [score, setScore] = useState(initial.score);
  const [over, setOver] = useState(false);
  const finishRef = useRef(onFinish);
  useEffect(() => {
    finishRef.current = onFinish;
  });

  const paint = useCallback(() => {
    const c = canvasRef.current;
    const ctx = c && worldContext(c, P.width);
    if (ctx) draw(ctx, sRef.current, parts.current, still);
  }, [still]);
  useFittedCanvas(boxRef, canvasRef, P.width, P.height, { maxCss: P.maxWidthPx, maxHeightShare: 0.62 }, paint);

  useFrameLoop(!paused && !over, (dt) => {
    const s = sRef.current;
    const m = (move.current.right ? 1 : 0) - (move.current.left ? 1 : 0);
    stepPong(s, dt, { move: m, targetX: m !== 0 ? null : target.current }, rng);
    parts.current = moveParticles(parts.current, dt);
    for (const e of s.events) {
      if (e.kind === 'hit') {
        audio.play('hit');
        if (!still)
          for (let i = 0; i < P.particles; i++) {
            const a = (i / P.particles) * Math.PI * 2;
            parts.current.push({ x: e.x, y: e.y, vx: Math.cos(a) * 160, vy: Math.sin(a) * 160, life: 1, color: e.by === 'cpu' ? '#f43f5e' : '#22d3ee' });
          }
      } else if (e.kind === 'point') audio.play('point');
    }
    if (s.events.some((e) => e.kind === 'point')) setScore(s.score);
    paint();
    const timeUp = s.t >= MAX_SEC;
    if (s.phase === 'over' || timeUp) {
      setOver(true);
      if (s.score.winner === 'player') audio.play('level_up');
      finishRef.current(s, timeUp && s.phase !== 'over');
      return false;
    }
  });

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (paused) return;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        target.current = null;
        move.current[e.key === 'ArrowLeft' ? 'left' : 'right'] = true;
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') move.current.left = false;
      if (e.key === 'ArrowRight') move.current.right = false;
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, [paused]);
  useEffect(() => {
    if (paused) move.current = { left: false, right: false };
  }, [paused]);

  const setLeft = useCallback((on: boolean) => {
    move.current.left = on;
    target.current = null;
  }, []);
  const setRight = useCallback((on: boolean) => {
    move.current.right = on;
    target.current = null;
  }, []);
  const onPointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (paused) return;
    target.current = pointerToWorld(e, e.currentTarget, P.width, P.height).x;
  };

  return (
    <section className="flex flex-col items-center gap-3" data-testid="pong" data-player={score.player} data-cpu={score.cpu}>
      <Board s={score} />
      {/* touch-pan-y: גלילה אנכית בעמוד ממשיכה לעבוד, והחלקה אופקית מזיזה את המחבט */}
      <div ref={boxRef} className="flex w-full touch-pan-y justify-center" data-testid="pong-box">
        <canvas ref={canvasRef} className="block touch-pan-y rounded-[28px] border-[6px] border-[#22d3ee]/60 shadow-[0_0_24px_rgba(34,211,238,0.45)]" role="img" tabIndex={0} aria-label={T.area} onPointerMove={onPointer} onPointerDown={onPointer} data-testid="pong-canvas" />
      </div>
      <div className="math-ltr grid w-full max-w-md grid-cols-2 gap-2">
        <HoldButton onHold={setLeft} label={strings.breaks.left} testId="paddle-left">
          <ArrowLeft aria-hidden="true" />
        </HoldButton>
        <HoldButton onHold={setRight} label={strings.breaks.right} testId="paddle-right">
          <ArrowRight aria-hidden="true" />
        </HoldButton>
      </div>
    </section>
  );
}

/** פונג ניאון (סעיף 9.5.12) */
export function Pong() {
  const { envelope, clock } = useApp();
  const p = envelope!.profile;
  const still = reducedMotion(p.preferences.calm, p.preferences.reducedMotion);
  const [difficulty, setDifficulty] = useState<PongDifficulty>(0);
  const [run, setRun] = useState(0);
  const [end, setEnd] = useState<{ title: Txt; player: number; cpu: number } | null>(null);
  const lock = breakLockReason('pong', p, toLocalDate(clock.now()));
  const name = useId();
  const key = LEVEL_KEYS[difficulty];
  const wins = p.gameHighScores[`pong:wins:${key}`] ?? 0;

  return (
    <GameShell
      game="pong"
      title={T.title}
      instructions={T.instructions}
      demo={T.demo.map((caption) => ({ caption }))}
      startBlocked={lock}
      bestMode={key}
      bestMax={null}
      formatScore={T.diff}
      scoreLabel={T.diffLabel}
      center="breaks"
      centerLabel={strings.breaks.back}
      againLabel={strings.breaks.again}
      endTitle={end?.title}
      breakGame
      setup={
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-lg font-bold">{T.difficulty}</legend>
          {T.levels.map((label, i) => (
            <label key={label} className="flex items-center gap-3 rounded-2xl border border-line p-3 text-lg">
              <input type="radio" name={name} className="h-6 w-6" checked={difficulty === i} onChange={() => setDifficulty(i as PongDifficulty)} data-testid={`level-${LEVEL_KEYS[i]}`} />
              <span>{label}</span>
            </label>
          ))}
        </fieldset>
      }
      onRecord={(e, r) => {
        // מונה ניצחונות לכל רמת קושי (השיא האישי: ניצחונות והפרש נקודות)
        if (r.won) e.profile.gameHighScores[`pong:wins:${r.mode}`] = (e.profile.gameHighScores[`pong:wins:${r.mode}`] ?? 0) + 1;
      }}
      onStart={() => {
        setEnd(null);
        setRun((r) => r + 1);
      }}
      endDetails={() =>
        end && (
          <div className="flex flex-col gap-1 text-lg" data-testid="pong-result">
            <p className="num text-2xl font-extrabold">{T.resultLine(end.player, end.cpu)}</p>
            <p>{T.wins(wins)}</p>
          </div>
        )
      }
    >
      {(api) => (
        <Play
          key={run}
          paused={api.paused}
          difficulty={difficulty}
          still={still}
          onFinish={(s, timeUp) => {
            const w = s.score.winner ?? (s.score.player > s.score.cpu ? 'player' : s.score.cpu > s.score.player ? 'cpu' : null);
            api.finish({ score: s.score.player - s.score.cpu, max: null, mathTasks: 0, mode: key, timeUp, won: w === 'player' });
            setEnd({ title: w === 'player' ? T.win : w === 'cpu' ? T.lose : T.tie, player: s.score.player, cpu: s.score.cpu });
          }}
        />
      )}
    </GameShell>
  );
}
