import { useEffect, useRef, useState } from 'react';
import { useApp } from '../../app/appContext';
import { strings } from '../../content/fullStrings';
import { config } from '../../domain/config';
import { speech } from '../../services/speechService';
import { Kifli } from '../../ui/Kifli';
import { kifliLook } from '../../ui/kifliLook';
import { reducedMotion } from '../../ui/motion';
import { GameShell, type ShellApi } from '../GameShell';
import { moveAt, MOVES, type MoveId } from './logic';

const V = strings.move;

/** איור סטטי לכל תנועה (דמות קווית) – מוצג תמיד, וגם במקום האנימציה בתנועה מופחתת */
function MoveFigure({ id }: { id: MoveId }) {
  const s = { stroke: 'var(--ink)', strokeWidth: 4, strokeLinecap: 'round' as const, fill: 'none' };
  const body: Record<MoveId, React.ReactNode> = {
    jump: (
      <>
        <path d="M40 30 L40 62 M40 40 L24 30 M40 40 L56 30 M40 62 L30 80 M40 62 L50 80" {...s} />
        <path d="M18 92 L62 92" stroke="var(--cyan-2)" strokeWidth={3} strokeDasharray="4 6" />
        <path d="M40 4 L34 12 M40 4 L46 12" {...s} stroke="var(--amber)" />
      </>
    ),
    stretch: <path d="M40 30 L40 66 M40 36 L28 6 M40 36 L52 6 M40 66 L32 92 M40 66 L48 92" {...s} />,
    arms: (
      <>
        <path d="M40 30 L40 66 M40 38 L14 38 M40 38 L66 38 M40 66 L32 92 M40 66 L48 92" {...s} />
        <circle cx={14} cy={38} r={8} {...s} stroke="var(--amber)" strokeWidth={2} />
        <circle cx={66} cy={38} r={8} {...s} stroke="var(--amber)" strokeWidth={2} />
      </>
    ),
    one_leg: <path d="M40 30 L40 66 M40 40 L22 50 M40 40 L58 50 M40 66 L40 92 M40 66 L56 74 L46 82" {...s} />,
    toes: <path d="M20 40 L46 56 M30 46 L26 84 M38 51 L38 84 M46 56 L40 92 M46 56 L56 92" {...s} />,
    breathe: (
      <>
        <path d="M40 30 L40 66 M40 40 L26 56 M40 40 L54 56 M40 66 L32 92 M40 66 L48 92" {...s} />
        <path d="M56 18 Q64 14 70 18 M58 24 Q66 20 72 24" {...s} stroke="var(--cyan-2)" strokeWidth={2.5} />
      </>
    ),
  };
  return (
    <svg viewBox="0 0 80 100" width={96} height={120} aria-hidden="true">
      {id !== 'toes' && <circle cx={40} cy={20} r={9} {...s} />}
      {id === 'toes' && <circle cx={14} cy={36} r={9} {...s} />}
      {body[id]}
    </svg>
  );
}

function Moving({ api }: { api: ShellApi }) {
  const { envelope } = useApp();
  const p = envelope!.profile;
  const still = reducedMotion(p.preferences.calm, p.preferences.reducedMotion);
  const sec = config.movementBreak.moveSec;
  const [elapsed, setElapsed] = useState(0);
  const lastSpoken = useRef(-1);
  const doneRef = useRef(false);
  const finishRef = useRef(api.finish);
  useEffect(() => {
    finishRef.current = api.finish;
  });
  const m = moveAt(elapsed, sec);
  const id = MOVES[m.index]!;

  // שעון עדין: עוצר בהשהיה, ממשיך מאותה נקודה
  useEffect(() => {
    if (api.paused || doneRef.current) return;
    let last = performance.now();
    const t = window.setInterval(() => {
      const now = performance.now();
      const dt = Math.min(1, (now - last) / 1000);
      last = now;
      setElapsed((e) => e + dt);
    }, 250);
    return () => window.clearInterval(t);
  }, [api.paused]);

  useEffect(() => {
    if (m.done && !doneRef.current) {
      doneRef.current = true;
      finishRef.current({ score: 0, max: null, mathTasks: 0 });
    }
  }, [m.done]);

  // הוראה בהקראה בתחילת כל תנועה (כשההקראה זמינה ומופעלת)
  useEffect(() => {
    if (api.paused || m.done || lastSpoken.current === m.index) return;
    lastSpoken.current = m.index;
    if (p.preferences.speech) speech.speak(V.moves[id]);
  }, [m.index, m.done, api.paused, id, p.preferences.speech]);

  useEffect(() => {
    if (api.paused) speech.cancel();
  }, [api.paused]);

  const progress = 1 - m.left / sec;
  const next = MOVES[m.index + 1];
  return (
    <section className="glass flex flex-col items-center gap-4 p-5 text-center" data-testid="movement" data-move={id} data-index={m.index}>
      <p className="text-base font-bold">{V.moveOf(m.index + 1, MOVES.length)}</p>
      <h2 className="text-3xl font-extrabold" aria-live="polite">
        {V.moves[id]}
      </h2>
      <div className="flex items-end justify-center gap-6" role="img" aria-label={V.illustration(V.moves[id])}>
        <div className={still ? '' : `mv-${id}`}>
          <Kifli {...kifliLook(p)} pose="happy" size={120} />
        </div>
        <MoveFigure id={id} />
      </div>
      <div className="flex items-center gap-3">
        <svg viewBox="0 0 40 40" width={56} height={56} aria-hidden="true">
          <circle cx={20} cy={20} r={16} stroke="var(--line)" strokeWidth={4} fill="none" />
          <circle cx={20} cy={20} r={16} stroke="var(--cyan-2)" strokeWidth={4} fill="none" strokeDasharray={`${progress * 100.5} 100.5`} transform="rotate(-90 20 20)" strokeLinecap="round" />
        </svg>
        <p className="num text-2xl font-bold" data-testid="move-left">
          {V.left(m.left)}
        </p>
      </div>
      <p className="text-base text-ink-muted" data-testid="move-total">
        {V.totalLeft(m.totalLeft)}
      </p>
      {next && (
        <p className="text-base">
          {V.next} {V.moves[next]}
        </p>
      )}
    </section>
  );
}

/** זזים עם קיפלי (סעיף 9.4): 60 שניות, 6 תנועות, בלי ניקוד ובלי כרטיס */
export function MovementBreak({ from }: { from?: string }) {
  const [run, setRun] = useState(0);
  return (
    <GameShell
      game="movement"
      title={V.title}
      instructions={V.instructions}
      demo={[]}
      startLabel={V.start}
      noScore
      endTitle={V.endTitle}
      endNote={V.endNote}
      againLabel={V.again}
      center={from === 'breaks' ? 'breaks' : 'practice'}
      centerLabel={from === 'breaks' ? strings.breaks.back : strings.practice.back}
      onStart={() => setRun((r) => r + 1)}
    >
      {(api) => <Moving key={run} api={api} />}
    </GameShell>
  );
}
