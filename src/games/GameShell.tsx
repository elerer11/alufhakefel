import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Pause, Volume2, X } from 'lucide-react';
import { useApp } from '../app/appContext';
import { startShortTraining } from '../app/sessionFlow';
import { navigate } from '../app/router';
import { strings, txt } from '../content/fullStrings';
import type { Txt } from '../content/he';
import { config } from '../domain/config';
import { toLocalDate } from '../domain/clock';
import { consumeTicketOnFinishedRound, normalizeTickets } from '../domain/breakTickets';
import type { ProfileEnvelope } from '../domain/types';
import { createId } from '../domain/rng';
import { bestKey, finishStructuredRound, type RoundResult } from '../domain/structuredRound';
import { UnlockCelebration } from '../kifli/LazyUnlock';
import { reducedMotion } from '../ui/motion';
import { VisualView, type Visual } from '../lab/parts';
import { audio } from '../services/audioService';
import { speech } from '../services/speechService';
import { Button } from '../ui/Button';
import { Dialog } from '../ui/Dialog';
import { Kifli } from '../ui/Kifli';
import { kifliLook } from '../ui/kifliLook';

export interface DemoFrame {
  caption: string;
  visual?: Visual;
}

/** הדגמה קצרה שאפשר לדלג עליה. בתנועה מופחתת – תמונות בלחיצה בלבד. */
function Demo({ frames, still, onSkip }: { frames: DemoFrame[]; still: boolean; onSkip(): void }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (still || i >= frames.length - 1) return;
    const t = window.setTimeout(() => setI((v) => v + 1), config.lab.exampleFrameMs);
    return () => window.clearTimeout(t);
  }, [i, still, frames.length]);
  const f = frames[i]!;
  return (
    <section className="flex flex-col gap-2 rounded-2xl border border-line p-3" aria-label={strings.games.demoTitle} data-testid="game-demo">
      <h2 className="text-lg font-bold">{strings.games.demoTitle}</h2>
      <p className="text-lg" aria-live="polite">
        {f.caption}
      </p>
      {f.visual && <VisualView v={f.visual} />}
      <div className="flex flex-wrap gap-2">
        {i < frames.length - 1 && (
          <Button onClick={() => setI((v) => v + 1)} aria-label={strings.lesson.nextFrame}>
            {strings.lesson.frame(i + 1, frames.length)}
          </Button>
        )}
        <Button variant="ghost" onClick={onSkip} data-testid="skip-demo">
          {strings.games.skipDemo}
        </Button>
      </div>
    </section>
  );
}

export interface RoundSummary {
  score: number;
  /** ניקוד מרבי, או null במשחק בלי תקרה (אתגר זמן) */
  max: number | null;
  /** משימות מתמטיות שהושלמו (5 נקודות רק מ־3 ומעלה) */
  mathTasks: number;
  /** מפתח השיא: מצב וקושי */
  mode?: string;
  /** הסבב נגמר כי עבר הזמן המרבי של הפסקה (`breakRoundMaxMinutes`) */
  timeUp?: boolean;
  /** ניצחון בסבב (פונג): נרשם במונה הניצחונות */
  won?: boolean;
}

export interface ShellApi {
  /** מספר הסבב בביקור הזה (0 – הראשון) */
  round: number;
  pair: boolean;
  paused: boolean;
  /** סיום הסבב: נקודות לפי סעיף 8.1, שיא, ומסך סיום */
  finish(s: RoundSummary): void;
}

export interface ShellProps {
  game: string;
  title: Txt;
  instructions: string;
  demo: DemoFrame[];
  /** אפשרויות בפתיחה (בחירת כפולות, מצב) */
  setup?: ReactNode;
  /** סיבה לכך שאי אפשר להתחיל (למשל: לא נבחרה כפולה) – הכפתור מושבת וההסבר מוצג */
  startBlocked?: string | null;
  startLabel?: Txt;
  /** השיא שמוצג בפתיחה */
  bestMode?: string;
  bestMax?: number | null;
  supportsPair?: boolean;
  pairLabel?: string;
  pairNote?: string;
  center: string;
  centerLabel: Txt;
  endTitle?: Txt;
  /** מוצג בכותרת בזמן משחק (ניקוד, זמן) */
  hud?: ReactNode;
  /** פירוט במסך הסיום */
  endDetails?(r: RoundSummary): ReactNode;
  /** כפתורים נוספים בסיום (״שנה מספר״) – מקבל פונקציה שמחזירה לפתיחה */
  endActions?(toIntro: () => void): ReactNode;
  againLabel?: Txt;
  /** נקרא בכל התחלה (גם ״שוב״) – המשחק מאפס את המצב שלו */
  onStart?(round: number, pair: boolean): void;
  /** משחק בלי ניקוד (הפסקת תנועה): אין שיא ואין נקודות */
  noScore?: boolean;
  /** תוכן מסך הסיום במשחק בלי ניקוד */
  endNote?: string;
  /** משחק הפסקה (סעיף 8.5): סבב שהסתיים שורף כרטיס אחד, בלי נקודות התקדמות; ״שוב״ רק כשנשאר כרטיס */
  breakGame?: boolean;
  /** רישום נוסף באותה שמירה של סיום הסבב (למשל מספר ניצחונות בפונג) */
  onRecord?(env: ProfileEnvelope, s: RoundSummary): void;
  /** תצוגת ניקוד מותאמת (למשל הפרש נקודות) ותווית שלו */
  formatScore?(n: number): string;
  scoreLabel?: string;
  children(api: ShellApi): ReactNode;
}

/**
 * עטיפה אחידה (סעיף 9.1): ✕ יציאה, פתיחה (כותרת, הוראה, הדגמה, ״לחצו כשאתם מוכנים להתחיל״), השהיה
 * (כפתור, Escape לחזרה, והסתרת הדף), ומסך סיום (״כל הכבוד!״, ניקוד, שיא, ״שוב״, חזרה למרכז ולאימון).
 * ביציאה ההקראה מבוטלת; כל משחק מנקה את הטיימרים והלולאות שלו כשהוא יוצא מהמסך.
 */
export function GameShell(props: ShellProps) {
  const { game, title, instructions, demo, setup, startBlocked, startLabel, bestMode, bestMax, supportsPair, pairLabel, pairNote, center, centerLabel, endTitle, hud, endDetails, endActions, againLabel, onStart, noScore, endNote, breakGame, onRecord, formatScore, scoreLabel, children } = props;
  const app = useApp();
  const { envelope, update, clock } = app;
  const G = strings.games;
  const p = envelope!.profile;
  const niqqud = p.preferences.niqqud;
  const still = reducedMotion(p.preferences.calm, p.preferences.reducedMotion);
  const [phase, setPhase] = useState<'intro' | 'play' | 'end'>('intro');
  const [demoOpen, setDemoOpen] = useState(true);
  const [pair, setPair] = useState(false);
  const [paused, setPaused] = useState(false);
  const [round, setRound] = useState(0);
  const [roundId, setRoundId] = useState(() => createId('round'));
  const [result, setResult] = useState<RoundResult | null>(null);
  const [summary, setSummary] = useState<RoundSummary | null>(null);
  const [ticketUsed, setTicketUsed] = useState(false);
  const endRef = useRef<HTMLHeadingElement>(null);
  const canSpeak = useSyncExternalStore(
    (l) => speech.subscribe(l),
    () => speech.available,
    () => false,
  );
  const prevBest = p.gameHighScores[bestKey(game, bestMode)];

  useEffect(() => () => speech.cancel(), []);

  useEffect(() => {
    if (phase !== 'play') return;
    const on = () => {
      if (document.hidden) setPaused(true);
    };
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, [phase]);

  useEffect(() => {
    if (phase === 'end') endRef.current?.focus();
  }, [phase]);

  const finish = useCallback(
    (s: RoundSummary) => {
      let res: RoundResult = { xp: 0, celebrations: [], best: null, newBest: false };
      let used = false;
      if (!noScore) {
        update(
          (e) => {
            res = finishStructuredRound(e, { game, mathTasks: breakGame ? 0 : s.mathTasks, score: s.score, pair, mode: s.mode });
            if (breakGame) {
              const t = consumeTicketOnFinishedRound(e.profile.breakTickets, toLocalDate(clock.now()));
              e.profile.breakTickets = t.tickets;
              used = t.ok;
            }
            onRecord?.(e, s);
          },
          { eventId: roundId },
        );
        if (res.xp > 0) audio.play('level_up');
      }
      setTicketUsed(used);
      setResult(res);
      setSummary(s);
      setPaused(false);
      setPhase('end');
    },
    [update, game, pair, roundId, noScore, breakGame, onRecord, clock],
  );

  const begin = (r: number) => {
    speech.cancel();
    onStart?.(r, pair);
    setPaused(false);
    setPhase('play');
  };

  const again = () => {
    const r = round + 1;
    setRound(r);
    setRoundId(createId('round'));
    setResult(null);
    setSummary(null);
    begin(r);
  };

  const toIntro = () => {
    setRound((r) => r + 1);
    setRoundId(createId('round'));
    setResult(null);
    setSummary(null);
    setPhase('intro');
  };

  const exit = () => {
    speech.cancel();
    navigate(center);
  };

  const api = useMemo<ShellApi>(() => ({ round, pair, paused, finish }), [round, pair, paused, finish]);
  const maxText = (n: number, max: number | null) => (formatScore ? formatScore(n) : max === null ? String(n) : G.score(n, max));
  const ticketsLeft = normalizeTickets(p.breakTickets, toLocalDate(clock.now())).available;
  const canAgain = !breakGame || ticketsLeft > 0;

  return (
    <main id="main" tabIndex={-1} className="safe-area relative z-10 mx-auto flex min-h-dvh w-full max-w-3xl flex-col gap-4 outline-none" data-testid="minigame" data-game={game} data-phase={phase}>
      <header className="flex flex-wrap items-center gap-2">
        <h1 className="flex-1 text-2xl font-extrabold sm:text-3xl">{txt(title, niqqud)}</h1>
        {phase === 'play' && (
          <>
            {hud}
            <Button variant="ghost" onClick={() => setPaused(true)} aria-label={txt(G.pause, niqqud)} data-testid="pause">
              <Pause aria-hidden="true" />
            </Button>
          </>
        )}
        <Button variant="ghost" onClick={exit} aria-label={G.exit} data-testid="exit">
          <X aria-hidden="true" />
        </Button>
      </header>

      {phase === 'intro' && (
        <section className="glass flex flex-col gap-4 p-5" data-testid="game-intro">
          <div className="flex items-start gap-3">
            <Kifli {...kifliLook(p)} pose="pointing" size={72} />
            <div className="flex-1">
              <h2 className="text-lg font-bold">{G.instructionsTitle}</h2>
              <p className="text-xl">{instructions}</p>
            </div>
            {canSpeak && !audio.muted && (
              <Button variant="ghost" onClick={() => speech.speak(instructions)} aria-label={G.speak}>
                <Volume2 aria-hidden="true" />
              </Button>
            )}
          </div>
          {demoOpen && demo.length > 0 && <Demo frames={demo} still={still} onSkip={() => setDemoOpen(false)} />}
          {setup}
          {supportsPair && (
            <label className="flex items-start gap-3 text-lg">
              <input type="checkbox" className="mt-1 h-6 w-6" checked={pair} onChange={(e) => setPair(e.target.checked)} data-testid="pair-mode" />
              <span>
                <span className="font-bold">{pairLabel ?? G.pairMode}</span>
                <br />
                <span className="text-base text-ink-muted">{pairNote ?? G.pairModeNote}</span>
              </span>
            </label>
          )}
          <p className="text-lg">{txt(G.readyPrompt, niqqud)}</p>
          <Button variant="primary" onClick={() => begin(round)} disabled={!!startBlocked} aria-describedby={startBlocked ? 'start-blocked' : undefined} data-testid="game-start">
            {txt(startLabel ?? G.start, niqqud)}
          </Button>
          {startBlocked && (
            <p id="start-blocked" className="text-base text-ink-muted" data-testid="start-blocked">
              {startBlocked}
            </p>
          )}
          {!noScore && <p className="text-base text-ink-muted">{prevBest !== undefined ? G.bestShort(maxText(prevBest, bestMax ?? null)) : strings.lab.noBest}</p>}
        </section>
      )}

      {phase === 'play' && (
        <div aria-hidden={paused} className={paused ? 'pointer-events-none opacity-30' : ''}>
          {children(api)}
        </div>
      )}

      {phase === 'end' && result && summary && (
        <section className="glass flex flex-col gap-3 p-5" data-testid="game-end">
          <div className="flex items-center gap-3">
            <Kifli {...kifliLook(p)} pose="happy" size={80} />
            <h2 ref={endRef} tabIndex={-1} className="text-3xl font-extrabold text-glow-amber outline-none">
              {txt(endTitle ?? G.endTitle, niqqud)}
            </h2>
          </div>
          {noScore ? (
            endNote && <p className="text-xl">{endNote}</p>
          ) : (
            <p className="num text-2xl font-extrabold" data-testid="final-score">
              {scoreLabel ?? G.scoreLabel}: {maxText(summary.score, summary.max)}
            </p>
          )}
          {endDetails?.(summary)}
          {!noScore && (
            <>
              {result.newBest && <p className="text-xl font-bold text-glow-amber">{G.newBest}</p>}
              {!pair && result.best !== null && (
                <p className="text-lg" data-testid="best">
                  {G.bestShort(maxText(result.best, summary.max))}
                </p>
              )}
              {summary.timeUp && <p className="text-lg">{strings.breaks.timeUp(config.breakRoundMaxMinutes)}</p>}
              {breakGame ? (
                <p className="text-lg" data-testid="ticket-line">
                  {ticketUsed ? strings.breaks.ticketUsed(ticketsLeft) : strings.breaks.ticketNotUsed}
                </p>
              ) : (
                <p className="text-lg" data-testid="xp-line">
                  {pair ? G.xpPair : result.xp > 0 ? G.xpEarned(result.xp) : G.xpNone}
                </p>
              )}
            </>
          )}
          <div className="flex flex-wrap gap-2">
            {canAgain ? (
              <Button variant="primary" onClick={again} data-testid="again">
                {txt(againLabel ?? G.again, niqqud)}
              </Button>
            ) : (
              <Button variant="primary" onClick={() => startShortTraining(app)} data-testid="short-training">
                {txt(strings.breaks.shortTraining, niqqud)}
              </Button>
            )}
            {endActions?.(toIntro)}
            <Button onClick={() => navigate(center)} data-testid="back-center">
              {txt(centerLabel, niqqud)}
            </Button>
            <Button variant="ghost" onClick={() => navigate('home')}>
              {txt(G.backToTraining, niqqud)}
            </Button>
          </div>
          {!noScore && <UnlockCelebration sessionId={roundId} celebrations={result.celebrations} />}
        </section>
      )}

      <Dialog open={paused && phase === 'play'} onClose={() => setPaused(false)} title={G.paused}>
        <Button variant="primary" autoFocus onClick={() => setPaused(false)} data-testid="resume">
          {txt(G.resume, niqqud)}
        </Button>
      </Dialog>
    </main>
  );
}
