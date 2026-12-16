import { useId } from 'react';
import { strings } from '../content/fullStrings';

export type PlayMode = 'calm' | 'challenge';

/** בחירת מצב: ״בקצב שלי״ מסומן מראש (סעיף 9.1). אתגר זמן רק במרוץ ובבלונים */
export function ModePicker({ value, onChange, challengeSec, notes }: { value: PlayMode; onChange(m: PlayMode): void; challengeSec: number; notes: Record<PlayMode, string> }) {
  const M = strings.gameModes;
  const name = useId();
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 text-lg font-bold">{M.legend}</legend>
      {(['calm', 'challenge'] as const).map((m) => (
        <label key={m} className="flex items-start gap-3 rounded-2xl border border-line p-3 text-lg">
          <input type="radio" className="mt-1 h-6 w-6" name={name} checked={value === m} onChange={() => onChange(m)} data-testid={`mode-${m}`} />
          <span>
            <span className="font-bold">{m === 'calm' ? M.calm : M.challenge(challengeSec)}</span>
            <br />
            <span className="text-base text-ink-muted">{notes[m]}</span>
          </span>
        </label>
      ))}
    </fieldset>
  );
}
