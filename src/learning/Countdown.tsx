import { useEffect, useRef, useState } from 'react';
import { strings } from '../content/strings';
import { config } from '../domain/config';
import { Button } from '../ui/Button';

/** ספירה 3, 2, 1 – בלי הבהוב (רק החלפת מספר), וניתנת לדילוג. המדידה מתחילה רק אחריה. */
export function Countdown({ onDone }: { onDone(): void }) {
  const [n, setN] = useState<number>(config.countdownFrom);
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });
  useEffect(() => {
    if (n <= 0) {
      done.current();
      return;
    }
    const t = window.setTimeout(() => setN((v) => v - 1), config.countdownStepMs);
    return () => window.clearTimeout(t);
  }, [n]);
  return (
    <section className="flex flex-1 flex-col items-center justify-center gap-6" aria-label={strings.countdown.label}>
      <p className="text-xl text-ink-muted">{strings.countdown.label}</p>
      <p className="num text-8xl font-extrabold text-glow-cyan" aria-live="polite" aria-atomic="true">
        {Math.max(n, 1)}
      </p>
      <Button variant="ghost" autoFocus onClick={() => done.current()}>
        {strings.countdown.skip}
      </Button>
    </section>
  );
}
