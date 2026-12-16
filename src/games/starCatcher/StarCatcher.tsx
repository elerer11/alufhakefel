import { useEffect, useRef, useState } from 'react';
import { useApp } from '../../app/appContext';
import { strings, txt } from '../../content/fullStrings';
import { toLocalDate } from '../../domain/clock';
import { config } from '../../domain/config';
import { createRng, type Rng } from '../../domain/rng';
import { audio } from '../../services/audioService';
import { Button } from '../../ui/Button';
import { reducedMotion } from '../../ui/motion';
import { breakLockReason } from '../breaks/lock';
import { useFrameLoop } from '../engine';
import { GameShell, type RoundSummary } from '../GameShell';
import { ModePicker, type PlayMode } from '../ModePicker';
import { calmChoose, calmMax, catchItem, createCalmStars, createStarRound, lowestInColumn, stepStars, type CalmStarState, type ItemKind, type StarState } from './logic';

const S = strings.stars;
const COLS = config.starCatcherPhysics.columns;
const MAX_SEC = config.breakRoundMaxMinutes * 60;

/** כוכב זהוב וענן כהה – שונים בצורה ובצבע */
function ItemArt({ kind, size }: { kind: ItemKind; size: number }) {
  return kind === 'star' ? (
    <svg width={size} height={size} viewBox="-14 -14 28 28" aria-hidden="true">
      <path d="M0-12 3.5-3.8 12.5-3.8 5.3 1.6 8 10.5 0 5.2-8 10.5-5.3 1.6-12.5-3.8-3.5-3.8Z" fill="#fbbf24" stroke="#fde68a" strokeWidth="1.2" strokeLinejoin="round" />
    </svg>
  ) : (
    <svg width={size} height={size} viewBox="0 0 32 24" aria-hidden="true">
      <path d="M8 20h17a6 6 0 0 0 0-12 8 8 0 0 0-15-2A6 6 0 0 0 8 20Z" fill="#334155" stroke="#64748b" strokeWidth="1.5" />
    </svg>
  );
}

interface View {
  items: StarState['items'];
  t: number;
  score: number;
  streak: number;
  last: StarState['last'];
}
const view = (s: StarState): View => ({ items: s.items.map((i) => ({ ...i })), t: s.t, score: s.score, streak: s.streak, last: s.last });

/** אתגר 30 שניות: פריטים נופלים בשלושה טורים, בחירה בלחיצה או במקשים 1–3 */
function ChallengePlay({ paused, still, onFinish }: { paused: boolean; still: boolean; onFinish(s: StarState): void }) {
  const [rng] = useState<Rng>(() => createRng());
  const [initial] = useState(createStarRound);
  const sRef = useRef<StarState>(initial);
  const [v, setV] = useState<View>(() => view(initial));
  const [msg, setMsg] = useState('');
  const [over, setOver] = useState(false);
  const finishRef = useRef(onFinish);
  useEffect(() => {
    finishRef.current = onFinish;
  });

  useFrameLoop(!paused && !over, (dt) => {
    const s = sRef.current;
    stepStars(s, dt, rng);
    setV(view(s));
    if (s.finished) {
      setOver(true);
      finishRef.current(s);
      return false;
    }
  });

  const pick = (id: number) => {
    if (paused) return;
    const k = catchItem(sRef.current, id);
    if (!k) return;
    audio.play(k === 'star' ? 'correct' : 'error');
    setMsg(k === 'star' ? S.caught : S.cloudHit);
    setV(view(sRef.current));
  };

  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (paused || e.altKey || e.ctrlKey || e.metaKey) return;
      const n = Number(e.key);
      if (n >= 1 && n <= COLS) {
        e.preventDefault();
        const it = lowestInColumn(sRef.current.items, n - 1);
        if (it) pick(it.id);
      }
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  });

  const marked = new Set(Array.from({ length: COLS }, (_, c) => lowestInColumn(v.items, c)?.id).filter((x): x is number => x !== undefined));
  const left = Math.ceil(config.starCatcher.challengeSec - v.t);
  return (
    <section className="flex flex-col gap-3" data-testid="stars-challenge" data-score={v.score}>
      <p className="num text-xl font-bold" data-testid="stars-hud">
        {S.hud(S.secondsLeft(left), v.score, v.streak)}
      </p>
      <div className="relative h-[56dvh] min-h-72 w-full overflow-hidden rounded-2xl border border-line bg-gradient-to-b from-[#0b1026] to-[#111a3a]" role="group" aria-label={S.area}>
        {Array.from({ length: COLS - 1 }, (_, i) => (
          <span key={i} className="absolute inset-y-0 w-px bg-white/10" style={{ left: `${((i + 1) / COLS) * 100}%` }} aria-hidden="true" />
        ))}
        {v.items.map((it) => (
          <button
            key={it.id}
            type="button"
            onClick={() => pick(it.id)}
            aria-label={S.itemLabel(it.kind, it.col, marked.has(it.id))}
            className={`absolute flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full p-2 ${marked.has(it.id) ? 'ring-2 ring-white/70' : ''}`}
            style={{ left: `${((it.col + 0.5) / COLS) * 100}%`, top: `${it.y * 100}%`, minWidth: 72, minHeight: 72 }}
            data-item={it.kind}
            data-col={it.col}
          >
            <ItemArt kind={it.kind} size={52} />
          </button>
        ))}
        {v.last?.kind === 'star' && !still && v.t - v.last.at < 0.4 && (
          <span className="sparkle absolute text-3xl" style={{ left: `${((v.last.col + 0.5) / COLS) * 100}%`, top: `${v.last.y * 100}%` }} aria-hidden="true">
            ✨
          </span>
        )}
      </div>
      <div className="math-ltr grid grid-cols-3 gap-2" aria-hidden="true">
        {Array.from({ length: COLS }, (_, c) => (
          <span key={c} className="num rounded-xl border border-line py-1 text-center text-lg">
            {c + 1}
          </span>
        ))}
      </div>
      <p role="status" className="min-h-7 text-lg">
        {msg}
      </p>
    </section>
  );
}

/** מצב רגוע: 15 פריטים בזה אחר זה, ״לאסוף״ או ״להעביר״ */
function CalmPlay({ paused, niqqud, onFinish }: { paused: boolean; niqqud: boolean; onFinish(s: CalmStarState, timeUp: boolean): void }) {
  const [s, setS] = useState<CalmStarState>(() => createCalmStars(createRng()));
  const [msg, setMsg] = useState('');
  const [elapsed, setElapsed] = useState(0);
  const done = useRef(false);
  const finishRef = useRef(onFinish);
  useEffect(() => {
    finishRef.current = onFinish;
  });

  // זמן פעיל בלבד – לסבב יש אורך מרבי
  useEffect(() => {
    if (paused) return;
    const t = window.setInterval(() => setElapsed((e) => e + 1), 1000);
    return () => window.clearInterval(t);
  }, [paused]);
  useEffect(() => {
    if (elapsed >= MAX_SEC && !done.current) {
      done.current = true;
      finishRef.current(s, true);
    }
  }, [elapsed, s]);

  const choose = (collect: boolean) => {
    if (paused || s.finished) return;
    const next = { ...s, items: s.items };
    const kind = calmChoose(next, collect)!;
    if (collect) audio.play(kind === 'star' ? 'correct' : 'error');
    setMsg(collect ? (kind === 'star' ? S.caught : S.cloudHit) : kind === 'star' ? S.passedStar : S.passedCloud);
    setS(next);
    if (next.finished && !done.current) {
      done.current = true;
      finishRef.current(next, false);
    }
  };

  const kind = s.items[Math.min(s.index, s.items.length - 1)]!;
  return (
    <section className="flex flex-col items-center gap-4" data-testid="stars-calm" data-index={s.index} data-kind={kind}>
      <p className="num text-xl font-bold">
        {S.calmItem(Math.min(s.index + 1, s.items.length), s.items.length)} · {S.hud(S.itemsLeft(s.items.length - s.index), s.score, s.streak)}
      </p>
      <div className="glass flex h-48 w-full items-center justify-center rounded-2xl" aria-live="polite">
        <span className="sr-only">{S.whatIs(kind)}</span>
        <ItemArt kind={kind} size={128} />
      </div>
      <div className="grid w-full grid-cols-2 gap-3">
        <Button variant="primary" onClick={() => choose(true)} data-testid="stars-collect">
          {txt(S.collect, niqqud)}
        </Button>
        <Button onClick={() => choose(false)} data-testid="stars-pass">
          {txt(S.pass, niqqud)}
        </Button>
      </div>
      <p role="status" className="min-h-7 text-lg">
        {msg}
      </p>
    </section>
  );
}

/** אוספים כוכבים (סעיף 9.5.9) */
export function StarCatcher() {
  const { envelope, clock } = useApp();
  const p = envelope!.profile;
  const niqqud = p.preferences.niqqud;
  const still = reducedMotion(p.preferences.calm, p.preferences.reducedMotion);
  const [mode, setMode] = useState<PlayMode>('calm');
  const [run, setRun] = useState(0);
  const [detail, setDetail] = useState('');
  const lock = breakLockReason('starCatcher', p, toLocalDate(clock.now()));

  return (
    <GameShell
      game="starCatcher"
      title={S.title}
      instructions={S.instructions}
      demo={S.demo.map((caption) => ({ caption }))}
      setup={<ModePicker value={mode} onChange={setMode} challengeSec={config.starCatcher.challengeSec} notes={{ calm: S.calm, challenge: S.challenge(config.starCatcher.challengeSec) }} />}
      startBlocked={lock}
      bestMode={mode}
      bestMax={null}
      center="breaks"
      centerLabel={strings.breaks.back}
      againLabel={strings.breaks.again}
      breakGame
      onStart={() => {
        setDetail('');
        setRun((r) => r + 1);
      }}
      endDetails={() => detail && <p className="text-lg">{detail}</p>}
    >
      {(api) =>
        mode === 'calm' ? (
          <CalmPlay
            key={run}
            paused={api.paused}
            niqqud={niqqud}
            onFinish={(s, timeUp) => {
              setDetail(S.summary(s.stars, s.clouds, s.bestStreak));
              const r: RoundSummary = { score: s.score, max: calmMax(s), mathTasks: 0, mode: 'calm', timeUp };
              api.finish(r);
            }}
          />
        ) : (
          <ChallengePlay
            key={run}
            paused={api.paused}
            still={still}
            onFinish={(s) => {
              setDetail(S.summary(s.stars, s.clouds, s.bestStreak));
              api.finish({ score: s.score, max: null, mathTasks: 0, mode: 'challenge' });
            }}
          />
        )
      }
    </GameShell>
  );
}
