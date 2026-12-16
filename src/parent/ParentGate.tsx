import { useId, useState } from 'react';
import { useApp } from '../app/appContext';
import { navigate, type Route } from '../app/router';
import { markGatePassed } from '../app/parentGateState';
import { strings } from '../content/strings';
import { config } from '../domain/config';
import { numberToHebrewWords } from '../domain/hebrew';
import { Button } from '../ui/Button';

const ALLOWED_NEXT = new Set(['settings', 'parent-area', 'print']);

function randomTask(): number {
  const { min, max } = config.parentGate;
  const r = crypto.getRandomValues(new Uint32Array(1))[0]!;
  return min + (r % (max - min + 1));
}

/**
 * שער הורים (סעיף 4ט): מספר תלת־ספרתי במילים, מקלידים אותו בספרות.
 * אחרי 3 טעויות – משימה חדשה. זו הגנת ניווט לילדים, לא אבטחה.
 */
export function ParentGate({ route }: { route: Route }) {
  const { clock, envelope } = useApp();
  const [target, setTarget] = useState(randomTask);
  const [value, setValue] = useState('');
  const [fails, setFails] = useState(0);
  const [msg, setMsg] = useState<string | null>(null);
  const id = useId();
  const msgId = useId();
  const G = strings.parentGate;
  const next = ALLOWED_NEXT.has(route.params.next ?? '') ? route.params.next! : 'parent-area';

  const submit = () => {
    if (Number(value.trim()) === target && /^\d{3}$/.test(value.trim())) {
      markGatePassed(clock.now());
      navigate(next, {}, { replace: true });
      return;
    }
    const f = fails + 1;
    setValue('');
    if (f >= config.parentGate.maxAttempts) {
      setTarget(randomTask());
      setFails(0);
      setMsg(G.newTask);
    } else {
      setFails(f);
      setMsg(G.wrong);
    }
  };

  return (
    <main id="main" tabIndex={-1} className="safe-area relative z-10 mx-auto flex min-h-dvh w-full max-w-xl flex-col justify-center gap-4 outline-none">
      <form
        className="glass flex flex-col gap-4 p-5"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <h1 className="text-3xl font-extrabold">{G.title}</h1>
        <p className="text-base text-ink-muted">{G.explain}</p>
        <label htmlFor={id} className="text-xl">
          {G.prompt} <strong data-testid="gate-words">{G.numberWords(numberToHebrewWords(target))}</strong>
        </label>
        <input
          id={id}
          value={value}
          onChange={(e) => setValue(e.target.value.replace(/\D/g, '').slice(0, 3))}
          inputMode="numeric"
          autoComplete="off"
          autoFocus
          aria-describedby={msg ? msgId : undefined}
          aria-label={G.inputLabel}
          className="touch-target num rounded-2xl border border-line bg-surface-2 px-4 py-3 text-2xl"
          dir="ltr"
        />
        {msg && (
          <p id={msgId} role="alert" className="font-bold">
            {msg}
          </p>
        )}
        <Button type="submit" variant="primary" disabled={!value}>
          {G.enter}
        </Button>
        <Button variant="ghost" onClick={() => navigate(envelope ? 'home' : 'welcome')}>
          {G.back}
        </Button>
      </form>
    </main>
  );
}
