import { useState } from 'react';
import { Check, Lock } from 'lucide-react';
import { useApp } from '../app/appContext';
import { navigate } from '../app/router';
import { strings, txt } from '../content/strings';
import { config } from '../domain/config';
import { FACTS } from '../domain/facts';
import { THEME_ORDER, themeRemaining, worldMeter } from '../domain/kifli';
import { isThemeUnlocked } from '../domain/scoring';
import type { ThemeId } from '../domain/types';
import { audio } from '../services/audioService';
import { Button } from '../ui/Button';
import { ProgressBar } from '../ui/ProgressBar';
import { WorldScene } from '../ui/WorldScene';

const unlockAt = (t: ThemeId) => (t === 'default_bootcamp' ? 0 : config.unlocks[t]);

/** בחירת עולם (סעיף 8.2): ארבעה כרטיסי נוף, סף, כמה נשאר, תצוגה מקדימה, מד אווירה וסימון העולם הפעיל */
export function ThemeSelect() {
  const { envelope, update } = useApp();
  const [moved, setMoved] = useState<string | null>(null);
  if (!envelope) return null;
  const p = envelope.profile;
  const W = strings.worlds;
  const niqqud = p.preferences.niqqud;
  const stable = FACTS.filter((f) => envelope.pairs[f.key]!.masteryState === 'stable').length;
  const meter = worldMeter(stable, FACTS.length);

  const choose = (t: ThemeId) => {
    const r = update((e) => {
      if (!isThemeUnlocked(t, e.profile.totalXp)) return;
      if (!e.profile.unlockedThemes.includes(t)) e.profile.unlockedThemes.push(t);
      e.profile.currentTheme = t;
    });
    if (r?.ok) {
      if (p.preferences.effects && !p.preferences.calm) audio.play('world');
      setMoved(W.moved(txt(W.names[t], false)));
    }
  };

  return (
    <main id="main" tabIndex={-1} className="safe-area relative z-10 mx-auto flex min-h-dvh w-full max-w-4xl flex-col gap-4 outline-none">
      <header className="flex items-center gap-3">
        <h1 className="flex-1 text-3xl font-extrabold">{txt(W.title, niqqud)}</h1>
        <Button variant="ghost" onClick={() => navigate('home')}>
          {txt(strings.app.home, niqqud)}
        </Button>
      </header>
      <p className="sr-only" role="status">
        {moved ?? ''}
      </p>
      <p className="text-base text-ink-muted">{W.meterExplain}</p>
      <ul className="grid gap-4 sm:grid-cols-2">
        {THEME_ORDER.map((t) => {
          const open = isThemeUnlocked(t, p.totalXp);
          const active = p.currentTheme === t;
          const remaining = themeRemaining(t, p.totalXp);
          const name = txt(W.names[t], niqqud);
          return (
            <li key={t} data-world={t} data-testid={`world-${t}`} className={`glass flex flex-col overflow-hidden ${active ? 'border-2 border-[color:var(--world)]' : ''}`}>
              <div className={`relative h-36 ${open ? '' : 'opacity-50 grayscale'}`}>
                <WorldScene world={t} className="h-full w-full" />
                {active && (
                  <span className="absolute top-2 start-2 flex items-center gap-1 rounded-full bg-[color:var(--surface)] px-3 py-1 text-sm font-bold">
                    <Check aria-hidden="true" size={16} />
                    {W.active}
                  </span>
                )}
                {!open && (
                  <span className="absolute top-2 start-2 flex items-center gap-1 rounded-full bg-[color:var(--surface)] px-3 py-1 text-sm font-bold">
                    <Lock aria-hidden="true" size={16} />
                    {W.locked}
                  </span>
                )}
              </div>
              <div className="flex flex-1 flex-col gap-2 p-4">
                <h2 className="text-xl font-extrabold text-[color:var(--world)]">{name}</h2>
                <p className="text-base">{W.scenes[t]}</p>
                <p className="text-base text-ink-muted">{t === 'default_bootcamp' ? W.fromStart : W.threshold(unlockAt(t))}</p>
                {open ? (
                  <>
                    <p className="num text-base font-bold">{W.meterValue(W.meters[t], meter)}</p>
                    <ProgressBar value={meter} max={100} label={W.meters[t]} color="var(--world)" />
                  </>
                ) : (
                  <>
                    <p className="num text-base font-bold">{W.remaining(remaining)}</p>
                    <ProgressBar value={p.totalXp} max={unlockAt(t)} label={W.remaining(remaining)} color="var(--world)" />
                  </>
                )}
                <p className="text-base text-ink-muted">{strings.kifliPage.worldItem(W.items[t])}</p>
                <div className="mt-auto pt-2">
                  {open && !active && (
                    <Button variant="primary" className="w-full" onClick={() => choose(t)} aria-label={`${W.choose}: ${name}`}>
                      {W.choose}
                    </Button>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </main>
  );
}
