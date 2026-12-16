import { config } from '../domain/config';
import { strings } from '../content/strings';

/** בחירת כפולות (1–10) – כפתורי מתג נגישים */
export function MultiplierPicker({ value, onChange, label }: { value: number[]; onChange(v: number[]): void; label: string }) {
  const all = Array.from({ length: config.factorMax - config.factorMin + 1 }, (_, i) => i + config.factorMin);
  return (
    <fieldset>
      <legend className="sr-only">{label}</legend>
      <div className="math-ltr grid grid-cols-5 gap-2">
        {all.map((m) => {
          const on = value.includes(m);
          return (
            <button
              key={m}
              type="button"
              aria-pressed={on}
              aria-label={strings.home.multiplier(m)}
              onClick={() => onChange(on ? value.filter((x) => x !== m) : [...value, m].sort((a, b) => a - b))}
              className={`touch-target num rounded-2xl text-2xl font-bold ${on ? 'bg-accent text-accent-ink' : 'border border-line bg-surface-2'}`}
            >
              {m}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
