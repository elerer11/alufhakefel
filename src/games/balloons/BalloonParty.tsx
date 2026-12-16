import { useCallback, useEffect, useRef, useState } from 'react';
import { useApp } from '../../app/appContext';
import type { Route } from '../../app/router';
import { strings, txt } from '../../content/fullStrings';
import { config } from '../../domain/config';
import { createRng, type Rng } from '../../domain/rng';
import { audio } from '../../services/audioService';
import { Button } from '../../ui/Button';
import { reducedMotion } from '../../ui/motion';
import { GameShell } from '../GameShell';
import { ModePicker, type PlayMode } from '../ModePicker';
import { initialMultipliers } from '../practice';
import { BALLOON_COLUMNS, calmScreen, checkSelection, createChallenge, stepChallenge, tapBalloon, whyNotMultiple, type CalmScreen, type ChallengeCfg, type ChallengeState } from './logic';

const B = strings.balloons;
const COLORS = ['#f43f5e', '#f59e0b', '#facc15', '#22c55e', '#06b6d4', '#3b82f6', '#a855f7', '#ec4899'];
const CFG: ChallengeCfg = { ...config.balloonsChallenge, challengeSec: config.balloons.challengeSec, minSpawnMs: config.balloons.minSpawnMs };

/** בלון: גוף, ברק, קשר וחוט. המספר תמיד ישר וגדול */
function BalloonArt({ value, color, selected, size = 84 }: { value: number; color: string; selected?: boolean; size?: number }) {
  return (
    <svg viewBox="0 0 80 110" width={size} height={(size * 110) / 80} aria-hidden="true">
      <path d="M40 86 C 38 94, 44 100, 40 110" stroke="var(--ink)" strokeOpacity={0.6} strokeWidth={1.6} fill="none" />
      <ellipse cx={40} cy={42} rx={32} ry={39} fill={color} stroke={selected ? 'var(--ink)' : 'rgba(0,0,0,0.25)'} strokeWidth={selected ? 5 : 2} />
      <ellipse cx={28} cy={26} rx={7} ry={11} fill="#fff" opacity={0.35} />
      <path d="M35 80 L45 80 L40 88 Z" fill={color} />
      <text x={40} y={52} textAnchor="middle" fontSize={value >= 100 ? 24 : 30} fontWeight={800} fill="#0f172a" stroke="#fff" strokeWidth={4} paintOrder="stroke">
        {value}
      </text>
    </svg>
  );
}

function taskText(t: CalmScreen['task'] | { kind: 'find_product'; k: number } | { kind: 'all_multiples'; base: number }) {
  return t.kind === 'find_product' ? B.taskFind(t.k) : B.taskAll(t.base);
}

/** מצב רגוע: 6 מסכים של בלונים עומדים. מסמנים ומבטלים, ואז ״בדיקה״ */
function CalmPlay({ base, niqqud, onFinish }: { base: number; niqqud: boolean; onFinish(points: number[]): void }) {
  const [rng] = useState<Rng>(() => createRng());
  const [index, setIndex] = useState(0);
  const [screen, setScreen] = useState<CalmScreen>(() => calmScreen(base, rng, 0));
  const [selected, setSelected] = useState<string[]>([]);
  const [attempts, setAttempts] = useState(0);
  const [result, setResult] = useState<ReturnType<typeof checkSelection> | null>(null);
  const [points, setPoints] = useState<number[]>([]);
  const nextRef = useRef<HTMLButtonElement>(null);
  const done = result?.complete ?? false;
  const total = config.balloons.calmScreens;

  useEffect(() => {
    if (done) nextRef.current?.focus();
  }, [done]);

  const check = () => {
    const r = checkSelection(screen, selected);
    setResult(r);
    if (r.complete) {
      audio.play('pop');
      setPoints((ps) => [...ps, attempts === 0 ? 10 : 0]);
    }
    setAttempts((a) => a + 1);
  };

  const next = () => {
    if (index + 1 >= total) {
      onFinish(points);
      return;
    }
    const i = index + 1;
    setIndex(i);
    setScreen(calmScreen(base, rng, i));
    setSelected([]);
    setAttempts(0);
    setResult(null);
  };

  const toggle = (id: string) => {
    if (done) return;
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
    setResult(null);
  };

  const explain = (value: number, missed: boolean) => {
    if (screen.task.kind === 'find_product') return missed ? B.taskFind(screen.task.k) : B.wrongFind(value, screen.task.k);
    if (missed) return B.missed(value, base);
    const w = whyNotMultiple(value, base);
    return B.wrongPick(value, base, w.lower, w.upper);
  };

  return (
    <section className="flex flex-col gap-4" data-testid="balloons-calm" data-index={index} data-targets={screen.balloons.filter((b) => b.isTarget).map((b) => b.id).join(',')}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-2xl font-extrabold">{taskText(screen.task)}</h2>
        <span className="rounded-full border border-line px-3 py-1 text-base font-bold" data-testid="screen-of">
          {B.screenOf(index + 1, total)}
        </span>
      </div>
      {base === 1 && <p className="text-base text-ink-muted">{B.base1Note}</p>}
      <ul className="flex flex-wrap justify-center gap-3" aria-label={B.playArea}>
        {screen.balloons.map((b, i) => {
          const on = selected.includes(b.id);
          return (
            <li key={b.id}>
              <button type="button" aria-pressed={on} aria-label={B.balloon(b.value, on)} onClick={() => toggle(b.id)} className={`touch-target rounded-3xl p-1 ${on ? 'bg-surface-2 ring-4 ring-[color:var(--accent)]' : ''}`} data-balloon={b.id} data-value={b.value}>
                <BalloonArt value={b.value} color={COLORS[i % COLORS.length]!} selected={on} />
              </button>
            </li>
          );
        })}
      </ul>
      {!done && (
        <Button variant="primary" onClick={check} data-testid="balloons-check">
          {txt(B.check, niqqud)}
        </Button>
      )}
      <div role="status" className="flex flex-col gap-1 text-lg" data-testid="balloons-feedback">
        {result && result.complete && (
          <>
            <p className="font-bold">{B.allRight}</p>
            <p>{attempts <= 1 ? B.firstTryPoints : B.fixedNoPoints}</p>
          </>
        )}
        {result && !result.complete && (
          <ul className="flex list-disc flex-col gap-1 ps-5">
            {result.missed.map((b) => (
              <li key={b.id}>{explain(b.value, true)}</li>
            ))}
            {result.wrong.map((b) => (
              <li key={b.id}>{explain(b.value, false)}</li>
            ))}
          </ul>
        )}
      </div>
      {done && (
        <Button ref={nextRef} variant="primary" onClick={next} data-testid="balloons-next">
          {index + 1 >= total ? txt(strings.stories.finish, niqqud) : txt(B.nextScreen, niqqud)}
        </Button>
      )}
    </section>
  );
}

const snapshot = (s: ChallengeState): ChallengeState => ({ ...s, balloons: s.balloons.map((b) => ({ ...b })), wrongValues: [...s.wrongValues] });

/** אתגר 30 שניות: בלונים עולים מלמטה בזיגזג מתון. אפשר גם להקליד מספר של בלון ו־Enter */
function ChallengePlay({ base, paused, onFinish }: { base: number; paused: boolean; onFinish(s: ChallengeState): void }) {
  const { envelope } = useApp();
  const p = envelope!.profile;
  const still = reducedMotion(p.preferences.calm, p.preferences.reducedMotion);
  const [rng] = useState<Rng>(() => createRng());
  const [initial] = useState(() => createChallenge(base, rng));
  const sRef = useRef<ChallengeState>(initial);
  /** תמונת מצב לציור – הסימולציה עצמה ב־ref, והתצוגה מתעדכנת בכל פריים */
  const [s, setSnap] = useState(() => snapshot(initial));
  const [msg, setMsg] = useState('');
  const [typed, setTyped] = useState('');
  const doneRef = useRef(false);
  const onFinishRef = useRef(onFinish);
  useEffect(() => {
    onFinishRef.current = onFinish;
  });

  useEffect(() => {
    if (paused || sRef.current.finished) return;
    let raf = 0;
    let last = performance.now();
    const frame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      stepChallenge(sRef.current, dt, rng, CFG);
      setSnap(snapshot(sRef.current));
      if (sRef.current.finished) {
        if (!doneRef.current) {
          doneRef.current = true;
          onFinishRef.current(sRef.current);
        }
        return;
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [paused, rng]);

  const pop = useCallback(
    (id: number) => {
      if (paused) return;
      const s = sRef.current;
      const b = s.balloons.find((x) => x.id === id);
      if (!b) return;
      const r = tapBalloon(s, id, rng);
      if (r === 'ok') {
        audio.play('pop');
        setMsg(B.popped(b.value));
      } else if (r === 'wrong') {
        if (s.base === 1) setMsg(B.wrongFind(b.value, s.target ?? 1));
        else {
          const w = whyNotMultiple(b.value, s.base);
          setMsg(B.wrongPick(b.value, s.base, w.lower, w.upper));
        }
      }
      setSnap(snapshot(s));
    },
    [paused, rng],
  );

  const popTyped = () => {
    if (!typed || paused) return;
    const v = Number(typed);
    setTyped('');
    // כל בלון שמוצג (גם כשרק חלקו נכנס לשמיים) – הגבוה מביניהם; מספר שאינו בשמיים מקבל הסבר
    const b = sRef.current.balloons.filter((x) => x.value === v).sort((x, y) => y.y - x.y)[0];
    if (b) pop(b.id);
    else setMsg(B.notOnScreen(v));
  };

  const task = s.base === 1 ? B.taskFind(s.target ?? 1) : B.taskAll(s.base);
  return (
    <section className="flex flex-col gap-3" data-testid="balloons-challenge" data-score={s.score}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-2xl font-extrabold" aria-live="polite">
          {task}
        </h2>
        <p className="num text-xl font-bold" data-testid="balloons-time">
          {B.timeLeft(Math.ceil(config.balloons.challengeSec - s.t))} · {strings.games.scoreLabel}: {s.score}
        </p>
      </div>
      <div className="relative h-[52dvh] min-h-72 w-full overflow-hidden rounded-2xl border border-line bg-gradient-to-b from-[color:var(--surface-2)] to-transparent" aria-label={B.playArea} role="group">
        {s.balloons.map((b) => {
          const sway = still ? 0 : Math.sin(s.t * 1.4 + b.phase) * 3;
          return (
            <button
              key={b.id}
              type="button"
              onClick={() => pop(b.id)}
              aria-label={B.balloon(b.value, false)}
              className="absolute -translate-x-1/2 rounded-3xl"
              style={{ left: `calc(${((b.col + 0.5) / BALLOON_COLUMNS) * 100}% + ${sway}%)`, bottom: `${b.y * 100}%` }}
              data-flying={b.value}
              data-target={b.isTarget ? 'yes' : 'no'}
            >
              <BalloonArt value={b.value} color={COLORS[b.color % COLORS.length]!} size={64} />
            </button>
          );
        })}
        {s.last?.kind === 'ok' && !still && s.t - s.last.at < 0.5 && <span className="sparkle absolute text-3xl" style={{ left: `${((s.last.col + 0.5) / BALLOON_COLUMNS) * 100}%`, bottom: `${s.last.y * 100}%` }} aria-hidden="true">✨</span>}
      </div>
      <p className="min-h-8 text-lg" role="status" data-testid="balloons-feedback">
        {msg}
      </p>
      <form
        className="flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          popTyped();
        }}
      >
        <label className="flex flex-1 flex-col gap-1 text-base">
          {B.typeToPop}
          <input inputMode="numeric" className="num rounded-2xl border border-line bg-surface-2 p-3 text-2xl" value={typed} onChange={(e) => setTyped(e.target.value.replace(/\D/g, '').slice(0, 3))} data-testid="balloons-type" />
        </label>
        <Button type="submit" variant="primary">
          {B.pop}
        </Button>
      </form>
    </section>
  );
}

/** מסיבת בלונים (סעיף 9.2.2) */
export function BalloonParty({ route }: { route: Route }) {
  const { envelope } = useApp();
  const niqqud = envelope!.profile.preferences.niqqud;
  const [base, setBase] = useState<number>(() => initialMultipliers(route.params.m, envelope!.profile.preferences.selectedMultipliers)[0] ?? 2);
  const [mode, setMode] = useState<PlayMode>('calm');
  const [run, setRun] = useState(0);
  const [calmPoints, setCalmPoints] = useState<number[]>([]);
  const [final, setFinal] = useState<ChallengeState | null>(null);

  return (
    <GameShell
      game="balloons"
      title={B.title}
      instructions={B.instructions}
      demo={B.demo.map((caption) => ({ caption }))}
      startLabel={B.start}
      bestMode={`${mode}:${base}`}
      bestMax={mode === 'calm' ? config.balloons.calmScreens * 10 : null}
      center="practice"
      centerLabel={strings.practice.back}
      againLabel={B.again}
      onStart={() => {
        setFinal(null);
        setCalmPoints([]);
        setRun((r) => r + 1);
      }}
      setup={
        <div className="flex flex-col gap-4">
          <fieldset>
            <legend className="mb-2 text-lg font-bold">{B.pickBase}</legend>
            <div className="math-ltr grid grid-cols-5 gap-2">
              {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
                <button key={n} type="button" aria-pressed={base === n} aria-label={B.baseLabel(n)} onClick={() => setBase(n)} className={`touch-target num rounded-2xl text-2xl font-bold ${base === n ? 'bg-accent text-accent-ink' : 'border border-line bg-surface-2'}`} data-testid={`base-${n}`}>
                  {n}
                </button>
              ))}
            </div>
          </fieldset>
          {base === 1 && <p className="text-base">{B.base1Note}</p>}
          <ModePicker value={mode} onChange={setMode} challengeSec={config.balloons.challengeSec} notes={{ calm: B.calmNote, challenge: B.challengeNote }} />
        </div>
      }
      endDetails={() =>
        mode === 'calm' ? (
          <ul className="flex flex-col gap-1 text-lg">
            {calmPoints.map((pts, i) => (
              <li key={i}>{B.perScreen(i + 1, pts)}</li>
            ))}
          </ul>
        ) : (
          final && (
            <div className="flex flex-col gap-2 text-lg" data-testid="balloons-summary">
              <p>{B.correctCount(final.correct)}</p>
              <h3 className="font-bold">{B.wrongSummary}</h3>
              {final.wrongValues.length === 0 ? (
                <p>{B.noWrong}</p>
              ) : (
                <ul className="flex list-disc flex-col gap-1 ps-5">
                  {final.wrongValues.map((v) => {
                    const w = whyNotMultiple(v, final.base);
                    return <li key={v}>{final.base === 1 ? B.notTarget(v) : B.wrongPick(v, final.base, w.lower, w.upper)}</li>;
                  })}
                </ul>
              )}
            </div>
          )
        )
      }
      endActions={(toIntro) => (
        <Button onClick={toIntro} data-testid="change-number">
          {txt(B.changeNumber, niqqud)}
        </Button>
      )}
    >
      {(api) =>
        mode === 'calm' ? (
          <CalmPlay
            key={run}
            base={base}
            niqqud={niqqud}
            onFinish={(pts) => {
              setCalmPoints(pts);
              api.finish({ score: pts.reduce((a, b) => a + b, 0), max: config.balloons.calmScreens * 10, mathTasks: pts.length, mode: `calm:${base}` });
            }}
          />
        ) : (
          <ChallengePlay
            key={run}
            base={base}
            paused={api.paused}
            onFinish={(s) => {
              setFinal(s);
              api.finish({ score: s.score, max: null, mathTasks: s.correct + s.wrong, mode: `challenge:${base}` });
            }}
          />
        )
      }
    </GameShell>
  );
}
