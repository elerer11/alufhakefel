import { useEffect, useRef, useState } from 'react';
import { useApp } from '../app/appContext';
import { navigate, type Route } from '../app/router';
import { beginBuilt, buildFor } from '../app/sessionFlow';
import { strings, txt } from '../content/strings';
import { config } from '../domain/config';
import { toLocalDate } from '../domain/clock';
import { motorBaselineFrom } from '../domain/pedagogicalEngine';
import { createRng } from '../domain/rng';
import type { InputType } from '../domain/types';
import { Numpad } from '../ui/Numpad';
import { AnswerBox } from './HelpViews';

function targets(): number[] {
  const rng = createRng(crypto.getRandomValues(new Uint32Array(1))[0]!);
  const out: number[] = [];
  while (out.length < config.motorCalibration.samples) {
    const n = rng.int(10, 99);
    if (!out.includes(n)) out.push(n);
  }
  return out;
}

/**
 * כיול מהירות הקלדה (סעיף 5.6): 3 מספרים דו־ספרתיים. החציון נשמר כ־motorBaselineMs לסוג הקלט.
 * זמן מהצגת המספר ועד האישור. הקלדה שגויה – מקלידים שוב את אותו מספר (לא נמדדת).
 */
export function CalibrationScreen({ route }: { route: Route }) {
  const app = useApp();
  const { envelope, update, clock } = app;
  const [nums] = useState(targets);
  const [i, setI] = useState(0);
  const [entry, setEntry] = useState('');
  const [retype, setRetype] = useState(false);
  const [samples, setSamples] = useState<Array<{ ms: number; type: InputType }>>([]);
  const shownAt = useRef(0);
  const typeRef = useRef<InputType>('keyboard');
  const boxRef = useRef<HTMLSpanElement>(null);
  const niqqud = !!envelope?.profile.preferences.niqqud;
  const C = strings.calibration;

  useEffect(() => {
    shownAt.current = performance.now();
    boxRef.current?.focus({ preventScroll: true });
  }, [i, retype]);

  const done = (all: Array<{ ms: number; type: InputType }>) => {
    const counts = { numpad: 0, keyboard: 0 };
    all.forEach((x) => counts[x.type]++);
    const type: InputType = counts.numpad >= counts.keyboard ? 'numpad' : 'keyboard';
    const today = toLocalDate(clock.now());
    const r = update((e) => {
      e.profile.motorBaselineMs[type] = Math.round(motorBaselineFrom(all.map((x) => x.ms)));
      e.profile.motorCalibratedAt[type] = today;
      e.profile.lastInputType = type;
    });
    const next = route.params.next ?? 'home';
    if (next === 'intro' && r?.ok) {
      beginBuilt(app, buildFor(r.envelope, 'INTRO', {}, clock), {}, { name: 'session' });
      return;
    }
    navigate(next === 'session' ? 'session' : 'home', {}, { replace: true });
  };

  const submit = () => {
    if (!entry) return;
    const target = nums[i]!;
    if (Number(entry) !== target) {
      setEntry('');
      setRetype(true);
      return;
    }
    const all = [...samples, { ms: performance.now() - shownAt.current, type: typeRef.current }];
    setSamples(all);
    setEntry('');
    setRetype(false);
    if (all.length >= nums.length) done(all);
    else setI(i + 1);
  };

  const digit = (d: number, t: InputType) => {
    typeRef.current = t;
    setEntry((v) => (v.length >= 2 ? v : v + String(d)));
  };

  const keyRef = useRef<(e: KeyboardEvent) => void>(() => {});
  useEffect(() => {
    keyRef.current = (e) => {
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        digit(Number(e.key), 'keyboard');
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        setEntry((v) => v.slice(0, -1));
      } else if (e.key === 'Enter' && !(e.target as HTMLElement).closest('button')) {
        e.preventDefault();
        submit();
      }
    };
  });
  useEffect(() => {
    const h = (e: KeyboardEvent) => keyRef.current(e);
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);

  return (
    <main id="main" tabIndex={-1} className="safe-area relative z-10 mx-auto flex min-h-dvh w-full max-w-xl flex-col gap-4 outline-none">
      <section className="glass flex flex-col gap-2 p-4">
        <h1 className="text-2xl font-extrabold">{C.title}</h1>
        <p className="text-lg">{C.explain}</p>
        <p className="num text-base text-ink-muted">{C.progress(Math.min(i + 1, nums.length), nums.length)}</p>
      </section>
      <section className="glass flex flex-col items-center gap-3 p-4" aria-live="polite">
        <p className="text-xl">{C.typeThis}</p>
        <p className="num text-6xl font-extrabold" data-testid="calibration-target">
          {nums[i]}
        </p>
        <p className="text-5xl font-extrabold">
          <AnswerBox entry={entry} wrongMarked={false} boxRef={boxRef} />
        </p>
        {retype && (
          <p role="alert" className="text-lg font-bold">
            {C.retype}
          </p>
        )}
      </section>
      <Numpad niqqud={niqqud} onDigit={(d) => digit(d, 'numpad')} onBackspace={() => setEntry((v) => v.slice(0, -1))} onSubmit={submit} submitDisabled={!entry} />
      <p className="sr-only">{txt(strings.session.keyboardHelp, false)}</p>
    </main>
  );
}
