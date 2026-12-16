import { useCallback, useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { useApp } from '../../app/appContext';
import type { Route } from '../../app/router';
import { strings, txt } from '../../content/fullStrings';
import { ltr } from '../../content/format';
import { config } from '../../domain/config';
import { createRng, type Rng } from '../../domain/rng';
import { NumberAnswer } from '../../lab/parts';
import { audio } from '../../services/audioService';
import { Button } from '../../ui/Button';
import { EqualGroups } from '../../ui/MathVisuals';
import { MultiplierPicker } from '../../ui/MultiplierPicker';
import { reducedMotion } from '../../ui/motion';
import { GameShell } from '../GameShell';
import { ModePicker } from '../ModePicker';
import { initialMultipliers } from '../practice';
import { accuracy, calmMaxScore, chooseLane, createRace, LANES, moveCar, practiceList, raceMathTasks, stepRace, type Lane, type RaceMode, type RaceState } from './logic';
import { drawRace } from './RacewayEngine';

const R = strings.race;

interface View {
  rowId: number | null;
  a: number;
  b: number;
  answer: number;
  options: number[];
  waiting: RaceState['waiting'];
  score: number;
  left: number;
  streak: number;
  resolved: number;
  lane: Lane;
  message: string;
  help: { a: number; b: number } | null;
}

function viewOf(s: RaceState, message: string): View {
  const r = s.row;
  return {
    rowId: r?.id ?? null,
    a: r?.a ?? 0,
    b: r?.b ?? 0,
    answer: r?.answer ?? 0,
    options: r ? [...r.options] : [],
    waiting: s.waiting,
    score: s.score,
    left: Math.ceil(config.raceway.challengeSec - s.t),
    streak: s.streak,
    resolved: s.resolvedRows,
    lane: s.lane,
    message,
    help: s.mode === 'calm' && s.waiting === 'correction' && r ? { a: r.a, b: r.b } : null,
  };
}

const sameView = (x: View, y: View) => x.rowId === y.rowId && x.waiting === y.waiting && x.score === y.score && x.left === y.left && x.streak === y.streak && x.resolved === y.resolved && x.lane === y.lane && x.message === y.message;

/** המרוץ עצמו: לולאת delta-time עם הגבלת קפיצות, ציור לפי devicePixelRatio, התאמה לגודל בלי איפוס, וניקוי מלא ביציאה */
function RacePlay({ mode, multipliers, paused, onHud, onFinish }: { mode: RaceMode; multipliers: number[]; paused: boolean; onHud(v: View): void; onFinish(s: RaceState): void }) {
  const { envelope } = useApp();
  const p = envelope!.profile;
  const still = reducedMotion(p.preferences.calm, p.preferences.reducedMotion);
  const world = p.currentTheme;
  const [rng] = useState<Rng>(() => createRng());
  const [initial] = useState(() => createRace(mode, multipliers, rng));
  const sRef = useRef<RaceState>(initial);
  const [view, setView] = useState<View>(() => viewOf(initial, ''));
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const sectionRef = useRef<HTMLElement>(null);
  const car = useRef({ x: 0, tilt: 0, trail: 0, time: 0 });
  const msgRef = useRef('');
  const lastEvent = useRef<RaceState['event']>(null);
  const doneRef = useRef(false);
  const viewRef = useRef(view);
  const cb = useRef({ onHud, onFinish });
  useEffect(() => {
    cb.current = { onHud, onFinish };
  });

  const draw = useCallback(() => {
    const c = canvasRef.current;
    const ctx = c?.getContext('2d');
    if (!c || !ctx) return;
    const dpr = window.devicePixelRatio || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawRace(ctx, c.width / dpr, c.height / dpr, sRef.current, { world, still, carX: car.current.x, tilt: car.current.tilt, trail: car.current.trail, time: car.current.time });
  }, [world, still]);

  /** אירועים מהסימולציה: צליל, הודעה ושובל */
  const consumeEvent = useCallback(() => {
    const s = sRef.current;
    const ev = s.event;
    if (!ev || ev === lastEvent.current) return;
    lastEvent.current = ev;
    if (ev.kind === 'correct' || ev.kind === 'boost') {
      audio.play(ev.kind === 'boost' ? 'fluent' : 'correct');
      if (s.mode === 'challenge') car.current.trail = 1;
      msgRef.current = ev.kind === 'boost' ? R.cheers[Math.floor(s.successes / config.raceway.accelEvery - 1) % R.cheers.length]! : s.mode === 'calm' ? R.rightGate : '';
    } else if (ev.kind === 'wrong') {
      audio.play('error');
      msgRef.current = s.mode === 'calm' ? R.tryAgain(ev.row.a, ev.row.b, s.log[s.log.length - 1]?.chosen ?? 0) : R.wrongChallenge(ev.row.a, ev.row.b, ev.row.answer);
    } else msgRef.current = R.missed;
  }, []);

  const sync = useCallback(() => {
    consumeEvent();
    const s = sRef.current;
    if (s.mode === 'calm' && s.waiting === 'choice' && !msgRef.current.startsWith(R.waiting)) msgRef.current = R.waiting;
    const v = viewOf(s, msgRef.current);
    if (!sameView(v, viewRef.current)) {
      viewRef.current = v;
      setView(v);
      cb.current.onHud(v);
    }
    if (s.finished && !doneRef.current) {
      doneRef.current = true;
      cb.current.onFinish(s);
    }
  }, [consumeEvent]);

  // גודל הקנבס: לפי הקופסה ו־devicePixelRatio; שינוי גודל או סיבוב מכשיר לא מאפסים את המשחק
  useEffect(() => {
    const box = boxRef.current;
    const c = canvasRef.current;
    if (!box || !c) return;
    const fit = () => {
      const dpr = window.devicePixelRatio || 1;
      const w = box.clientWidth;
      const h = Math.round(Math.min(window.innerHeight * 0.5, w * 0.62));
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
      c.style.height = `${h}px`;
      draw();
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(box);
    window.addEventListener('orientationchange', fit);
    return () => {
      ro.disconnect();
      window.removeEventListener('orientationchange', fit);
    };
  }, [draw]);

  useEffect(() => {
    sectionRef.current?.focus({ preventScroll: true });
  }, []);

  // לולאת המשחק: רצה רק כשלא מושהה; dt מוגבל ל־50ms כדי שקפיצת פריים לא ״תדלג״ על שער
  useEffect(() => {
    if (paused || sRef.current.finished) return;
    let raf = 0;
    let last = performance.now();
    const frame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      const s = sRef.current;
      stepRace(s, dt, rng);
      const c = car.current;
      c.time += dt;
      if (still) c.x = s.lane;
      else c.x += (s.lane - c.x) * Math.min(1, dt * 9);
      c.tilt = still ? 0 : Math.max(-1, Math.min(1, s.lane - c.x));
      c.trail = Math.max(0, c.trail - dt * 1.6);
      draw();
      sync();
      if (!s.finished) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [paused, rng, still, draw, sync]);

  const choose = useCallback(
    (lane: Lane) => {
      if (paused) return;
      chooseLane(sRef.current, lane);
      sync();
    },
    [paused, sync],
  );

  // מקלדת: חיצים מזיזים, Enter מאשר, 1–3 בוחרים נתיב
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (paused || e.altKey || e.ctrlKey || e.metaKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        moveCar(sRef.current, e.key === 'ArrowLeft' ? -1 : 1);
        sync();
      } else if (e.key === '1' || e.key === '2' || e.key === '3') {
        e.preventDefault();
        choose(LANES[Number(e.key) - 1]!);
      } else if (e.key === 'Enter' && (!t || t.tagName !== 'BUTTON')) {
        e.preventDefault();
        choose(sRef.current.lane);
      }
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [paused, choose, sync]);

  const tap = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const k = (e.clientX - r.left) / r.width;
    choose(k < 1 / 3 ? -1 : k < 2 / 3 ? 0 : 1);
  };

  return (
    <section ref={sectionRef} tabIndex={-1} className="flex flex-col gap-3 outline-none" aria-label={R.title.t} data-testid="race" data-mode={mode} data-row={view.rowId ?? ''} data-answer={view.answer} data-waiting={view.waiting} data-resolved={view.resolved} data-lane={view.lane}>
      <p className="glass num p-3 text-center text-4xl font-extrabold" aria-label={R.exercise} data-testid="race-exercise">
        {view.rowId !== null ? ltr(`${view.a} × ${view.b} = ?`) : ''}
      </p>
      <div ref={boxRef} className="relative w-full overflow-hidden rounded-2xl border border-line">
        <canvas ref={canvasRef} className="block w-full touch-none" aria-hidden="true" onPointerDown={tap} data-testid="race-canvas" />
      </div>
      <p className="min-h-8 text-center text-xl font-bold" role="status" data-testid="race-message">
        {view.message}
      </p>
      {view.help && (
        <figure className="glass flex flex-col items-center gap-2 p-3" data-testid="race-help">
          <EqualGroups groups={view.help.a} perGroup={view.help.b} label={R.helpDrawing(view.help.a, view.help.b)} />
          <figcaption className="text-base">{R.helpDrawing(view.help.a, view.help.b)}</figcaption>
        </figure>
      )}
      <div dir="ltr" className="grid grid-cols-3 gap-3" role="group" aria-label={R.answers} data-testid="race-answers">
        {view.options.map((v, i) => (
          <Button key={`${view.rowId}-${i}`} className={`num text-3xl ${view.lane === LANES[i] ? 'outline-dashed outline-4 outline-offset-2 outline-[color:var(--ink-muted)]' : ''}`} onClick={() => choose(LANES[i]!)} aria-label={`${R.lane(i)}: ${v}`} data-value={v}>
            {v}
          </Button>
        ))}
      </div>
    </section>
  );
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className="glass flex flex-col items-center gap-1 p-3 text-center">
      <span className="text-base text-ink-muted">{label}</span>
      <span className="num text-3xl font-extrabold">{value}</span>
    </div>
  );
}

function RaceSummary({ s, niqqud }: { s: RaceState; niqqud: boolean }) {
  const [tryOpen, setTryOpen] = useState(false);
  const list = practiceList(s);
  return (
    <div className="flex flex-col gap-3" data-testid="race-summary">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Tile label={R.tiles.score} value={String(s.score)} />
        <Tile label={R.tiles.bestStreak} value={String(s.bestStreak)} />
        <Tile label={R.tiles.accuracy} value={`${accuracy(s)}%`} />
        <Tile label={R.tiles.mistakes} value={String(s.wrong)} />
      </div>
      <p className="text-lg" data-testid="race-misses">
        {R.misses(s.missed)}
      </p>
      <h3 className="text-xl font-bold">{R.practiceTitle}</h3>
      {list.length === 0 ? (
        <p className="text-lg">{R.noPractice}</p>
      ) : (
        <>
          <ul className="flex flex-wrap gap-2" data-testid="race-practice">
            {list.map((e) => (
              <li key={`${e.a}x${e.b}`} className="num rounded-xl border border-line px-3 py-1 text-xl">
                {ltr(`${e.a} × ${e.b} = ${e.answer}`)}
              </li>
            ))}
          </ul>
          {!tryOpen ? (
            <Button onClick={() => setTryOpen(true)} data-testid="try-without-car">
              {R.tryWithoutCar}
            </Button>
          ) : (
            <div className="flex flex-col gap-4">
              {list.map((e) => (
                <NumberAnswer key={`${e.a}x${e.b}`} prompt={R.tryPrompt(e.a, e.b)} answer={e.answer} hint="" hideHint onDone={() => undefined} niqqud={niqqud} testId="try-part" />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

/** מרוץ הניאון (סעיף 9.2.1) */
export function Raceway({ route }: { route: Route }) {
  const { envelope, update } = useApp();
  const p = envelope!.profile;
  const niqqud = p.preferences.niqqud;
  const [mult, setMult] = useState<number[]>(() => initialMultipliers(route.params.m, p.preferences.selectedMultipliers));
  const [mode, setMode] = useState<RaceMode>('calm');
  const [run, setRun] = useState(0);
  const [hud, setHud] = useState<View | null>(null);
  const [final, setFinal] = useState<RaceState | null>(null);
  const effectsOn = p.preferences.effects;

  const toggleSound = () =>
    update((e) => {
      e.profile.preferences.effects = !e.profile.preferences.effects;
    });

  return (
    <GameShell
      game="raceway"
      title={R.title}
      instructions={R.instructions}
      demo={R.demo.map((caption) => ({ caption }))}
      startLabel={R.start}
      startBlocked={mult.length ? null : R.noTables}
      bestMode={mode}
      bestMax={mode === 'calm' ? calmMaxScore() : null}
      center="practice"
      centerLabel={strings.practice.back}
      endTitle={R.endTitle}
      againLabel={R.again}
      onStart={() => {
        setFinal(null);
        setHud(null);
        setRun((r) => r + 1);
      }}
      setup={
        <div className="flex flex-col gap-4">
          <h2 className="text-xl font-bold">{R.setupTitle}</h2>
          <div className="flex items-center justify-between gap-2">
            <span className="text-lg font-bold">{R.pickTables}</span>
            <Button onClick={() => setMult([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])} data-testid="all-tables">
              {R.all}
            </Button>
          </div>
          <MultiplierPicker value={mult} onChange={setMult} label={R.pickTables} />
          <ModePicker value={mode} onChange={setMode} challengeSec={config.raceway.challengeSec} notes={{ calm: R.calmNote, challenge: R.challengeNote }} />
        </div>
      }
      hud={
        <>
          {hud && (
            <p className="num text-lg font-bold" data-testid="race-hud">
              {mode === 'calm' ? R.gateOf(Math.min(hud.resolved + 1, config.raceway.calmGates), config.raceway.calmGates) : `${R.timeLeft(hud.left)} · ${R.streak(hud.streak)}`} · {strings.games.scoreLabel}: {hud.score}
            </p>
          )}
          <Button variant="ghost" onClick={toggleSound} aria-label={effectsOn ? R.mute : R.unmute} aria-pressed={!effectsOn} data-testid="race-mute">
            {effectsOn ? <Volume2 aria-hidden="true" /> : <VolumeX aria-hidden="true" />}
          </Button>
        </>
      }
      endDetails={() => final && <RaceSummary s={final} niqqud={niqqud} />}
      endActions={(toIntro) => (
        <Button onClick={toIntro} data-testid="change-number">
          {txt(R.changeNumber, niqqud)}
        </Button>
      )}
    >
      {(api) => (
        <RacePlay
          key={run}
          mode={mode}
          multipliers={mult}
          paused={api.paused}
          onHud={setHud}
          onFinish={(s) => {
            setFinal(s);
            api.finish({ score: s.score, max: s.mode === 'calm' ? calmMaxScore() : null, mathTasks: raceMathTasks(s), mode: s.mode });
          }}
        />
      )}
    </GameShell>
  );
}
