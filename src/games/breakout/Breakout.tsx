import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Rocket } from 'lucide-react';
import { useApp } from '../../app/appContext';
import { strings, txt } from '../../content/fullStrings';
import type { Txt } from '../../content/he';
import { toLocalDate } from '../../domain/clock';
import { config } from '../../domain/config';
import type { ThemeId } from '../../domain/types';
import { audio } from '../../services/audioService';
import { Button } from '../../ui/Button';
import { reducedMotion } from '../../ui/motion';
import { breakLockReason } from '../breaks/lock';
import { pointerToWorld, roundRect, useFittedCanvas, useFrameLoop, worldContext } from '../engine';
import { GameShell } from '../GameShell';
import { HoldButton } from '../HoldButton';
import { aimDeg, brickColor, createBreakout, launch, paddleTop, paddleWidth, stepBreakout, type BreakoutState } from './logic';

const T = strings.breakout;
const P = config.breakoutPhysics;
const MAX_SEC = config.breakRoundMaxMinutes * 60;

function draw(ctx: CanvasRenderingContext2D, s: BreakoutState, world: ThemeId, still: boolean) {
  const g = ctx.createRadialGradient(P.width / 2, P.height / 2, 40, P.width / 2, P.height / 2, P.height * 0.7);
  g.addColorStop(0, '#0f172a');
  g.addColorStop(1, '#020617');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, P.width, P.height);
  for (const k of s.bricks) {
    if (!k.alive) continue;
    const c = brickColor(world, k.row, k.col);
    ctx.shadowColor = c;
    ctx.shadowBlur = still ? 0 : 10;
    ctx.fillStyle = c;
    roundRect(ctx, k.x, k.y, k.w, k.h, 6);
    ctx.fill();
  }
  ctx.shadowBlur = 0;
  // מחבט
  const pw = paddleWidth(s);
  ctx.shadowColor = '#06b6d4';
  ctx.shadowBlur = still ? 0 : s.wideLeft > 0 ? 22 : 14;
  ctx.fillStyle = '#06b6d4';
  roundRect(ctx, s.paddleX - pw / 2, paddleTop(), pw, P.paddleHeight, P.paddleHeight / 2);
  ctx.fill();
  // קו כיוון לפני שיגור
  if (s.phase === 'aim') {
    const a = (aimDeg(s) * Math.PI) / 180;
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 8]);
    ctx.beginPath();
    ctx.moveTo(s.ball.x, s.ball.y);
    ctx.lineTo(s.ball.x + Math.sin(a) * 140, s.ball.y - Math.cos(a) * 140);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  // כדור
  ctx.shadowColor = '#ffffff';
  ctx.shadowBlur = still ? 0 : 16;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(s.ball.x, s.ball.y, P.ballRadius, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
}

interface Hud {
  score: number;
  lives: number;
  phase: BreakoutState['phase'];
  launches: number;
  wide: boolean;
}

function Play({ paused, world, still, onFinish }: { paused: boolean; world: ThemeId; still: boolean; onFinish(s: BreakoutState, timeUp: boolean): void }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [initial] = useState(createBreakout);
  const sRef = useRef<BreakoutState>(initial);
  const move = useRef({ left: false, right: false });
  const target = useRef<number | null>(null);
  const [hud, setHud] = useState<Hud>({ score: 0, lives: initial.lives, phase: 'aim', launches: 0, wide: false });
  const [over, setOver] = useState(false);
  const finishRef = useRef(onFinish);
  useEffect(() => {
    finishRef.current = onFinish;
  });

  const paint = useCallback(() => {
    const c = canvasRef.current;
    const ctx = c && worldContext(c, P.width);
    if (ctx) draw(ctx, sRef.current, world, still);
  }, [world, still]);
  useFittedCanvas(boxRef, canvasRef, P.width, P.height, { maxCss: 480, maxHeightShare: 0.6 }, paint);

  const sync = () => {
    const s = sRef.current;
    setHud((h) => (h.score === s.score && h.lives === s.lives && h.phase === s.phase && h.launches === s.launches && h.wide === s.wideLeft > 0 ? h : { score: s.score, lives: s.lives, phase: s.phase, launches: s.launches, wide: s.wideLeft > 0 }));
  };

  const doLaunch = () => {
    if (paused) return;
    launch(sRef.current);
    sync();
  };

  useFrameLoop(!paused && !over, (dt) => {
    const s = sRef.current;
    const m = (move.current.right ? 1 : 0) - (move.current.left ? 1 : 0);
    stepBreakout(s, dt, { move: m, targetX: m !== 0 ? null : target.current });
    for (const e of s.events) {
      if (e.kind === 'brick') audio.play('hit');
      else if (e.kind === 'lost') audio.play('point');
      else if (e.kind === 'wide') audio.play('fluent');
    }
    paint();
    sync();
    const timeUp = s.t >= MAX_SEC;
    if (s.phase === 'won' || s.phase === 'lost' || timeUp) {
      setOver(true);
      if (s.phase === 'won') audio.play('level_up');
      finishRef.current(s, timeUp && s.phase !== 'won' && s.phase !== 'lost');
      return false;
    }
  });

  // מקלדת: חיצים מזיזים (לחיצה ממושכת), רווח או Enter משגרים
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (paused) return;
      const t = e.target as HTMLElement | null;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        target.current = null;
        move.current[e.key === 'ArrowLeft' ? 'left' : 'right'] = true;
      } else if ((e.key === ' ' || e.key === 'Enter') && (!t || t.tagName !== 'BUTTON')) {
        e.preventDefault();
        doLaunch();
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
  });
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
    <section className="flex flex-col items-center gap-3" data-testid="breakout" data-phase={hud.phase} data-score={hud.score} data-lives={hud.lives}>
      <p className="num text-xl font-bold" data-testid="breakout-hud">
        {T.hud(hud.score, hud.lives)} {hud.wide && <span className="text-[color:var(--accent)]">· {T.wide}</span>}
      </p>
      <div ref={boxRef} className="relative flex w-full justify-center">
        <canvas
          ref={canvasRef}
          className="block touch-none rounded-2xl border-2 border-[#06b6d4]/50"
          role="img"
          tabIndex={0}
          aria-label={T.area}
          onPointerMove={onPointer}
          onPointerDown={(e) => {
            onPointer(e);
            if (sRef.current.phase === 'aim') doLaunch();
          }}
          data-testid="breakout-canvas"
        />
        {hud.phase === 'aim' && hud.launches === 0 && (
          <p className="pointer-events-none absolute top-1/2 rounded-xl bg-black/60 px-4 py-2 text-center text-xl font-bold text-white">
            {T.tapToStart}
            <br />
            <span className="text-base font-normal">{T.keyToStart}</span>
          </p>
        )}
      </div>
      <div className="math-ltr grid w-full max-w-md grid-cols-3 gap-2" role="group" aria-label={T.controls}>
        <HoldButton onHold={setLeft} label={strings.breaks.left} testId="paddle-left">
          <ArrowLeft aria-hidden="true" />
        </HoldButton>
        <Button variant="primary" className="flex items-center justify-center" onClick={doLaunch} disabled={hud.phase !== 'aim'} aria-label={txt(T.launch, false)} data-testid="launch">
          <Rocket aria-hidden="true" />
        </Button>
        <HoldButton onHold={setRight} label={strings.breaks.right} testId="paddle-right">
          <ArrowRight aria-hidden="true" />
        </HoldButton>
      </div>
    </section>
  );
}

/** שובר הלבנים (סעיף 9.5.10) */
export function Breakout() {
  const { envelope, clock } = useApp();
  const p = envelope!.profile;
  const still = reducedMotion(p.preferences.calm, p.preferences.reducedMotion);
  const [run, setRun] = useState(0);
  const [end, setEnd] = useState<{ title: Txt; broken: number } | null>(null);
  const lock = breakLockReason('breakout', p, toLocalDate(clock.now()));
  const total = config.breakout.rows * config.breakout.cols;

  return (
    <GameShell
      game="breakout"
      title={T.title}
      instructions={T.instructions}
      demo={T.demo.map((caption) => ({ caption }))}
      startBlocked={lock}
      bestMax={total * P.brickPoints}
      center="breaks"
      centerLabel={strings.breaks.back}
      againLabel={strings.breaks.again}
      endTitle={end?.title}
      breakGame
      onStart={() => {
        setEnd(null);
        setRun((r) => r + 1);
      }}
      endDetails={() => end && <p className="text-lg">{T.summary(end.broken)}</p>}
    >
      {(api) => (
        <Play
          key={run}
          paused={api.paused}
          world={p.currentTheme}
          still={still}
          onFinish={(s, timeUp) => {
            setEnd({ title: s.phase === 'won' ? T.won : T.over, broken: s.broken });
            api.finish({ score: s.score, max: total * P.brickPoints, mathTasks: 0, timeUp });
          }}
        />
      )}
    </GameShell>
  );
}
