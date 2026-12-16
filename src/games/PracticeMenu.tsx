import { Activity, Balloon, BookOpen, Car, Grid3x3, Layers } from 'lucide-react';
import type { ComponentType } from 'react';
import { useApp } from '../app/appContext';
import { navigate } from '../app/router';
import { strings, txt } from '../content/fullStrings';
import type { Txt } from '../content/he';
import { toLocalDate } from '../domain/clock';
import { config } from '../domain/config';
import { Button } from '../ui/Button';
import { Kifli } from '../ui/Kifli';
import { kifliLook } from '../ui/kifliLook';
import { bestWithPrefix, recommendedMultipliers } from './practice';

export type LearningGameId = 'raceway' | 'balloons' | 'stories' | 'memory' | 'hundred';

interface Card {
  id: LearningGameId;
  title: Txt;
  text: string;
  icon: ComponentType<{ 'aria-hidden'?: boolean | 'true'; size?: number }>;
  bests: Array<{ label: string; key: string; max: number | null }>;
}

/** לוח התרגול (סעיף 9.1): חמשת משחקי הלמידה פתוחים לכולם, עם שיאים, וגישה לחזרות מומלצות */
export function PracticeMenu() {
  const { envelope, clock } = useApp();
  if (!envelope) return null;
  const p = envelope.profile;
  const niqqud = p.preferences.niqqud;
  const P = strings.practice;
  const M = strings.gameModes;
  const rec = recommendedMultipliers(envelope.pairs, toLocalDate(clock.now()));
  const recParam: Record<string, string> = rec.length ? { m: rec.join(',') } : {};
  const cards: Card[] = [
    { id: 'raceway', title: strings.race.title, text: P.desc.raceway, icon: Car, bests: [{ label: M.calm, key: 'raceway:calm', max: config.raceway.calmGates * 10 }, { label: M.challenge(config.raceway.challengeSec), key: 'raceway:challenge', max: null }] },
    { id: 'balloons', title: strings.balloons.title, text: P.desc.balloons, icon: Balloon, bests: [{ label: M.calm, key: 'balloons:calm', max: config.balloons.calmScreens * 10 }, { label: M.challenge(config.balloons.challengeSec), key: 'balloons:challenge', max: null }] },
    { id: 'stories', title: strings.stories.title, text: P.desc.stories, icon: BookOpen, bests: [{ label: strings.stories.guided.split(' – ')[0]!, key: 'stories:guided', max: config.stories.perRound * 10 }, { label: strings.stories.independent.split(' – ')[0]!, key: 'stories:independent', max: config.stories.perRound * 10 }] },
    { id: 'memory', title: strings.memory.title, text: P.desc.memory, icon: Layers, bests: [{ label: '', key: 'memory:solo', max: null }] },
    { id: 'hundred', title: strings.hundred.title, text: P.desc.hundred, icon: Grid3x3, bests: [{ label: '', key: 'hundred:solo', max: config.thinkingGames.tasks * 10 }] },
  ];

  return (
    <main id="main" tabIndex={-1} className="safe-area relative z-10 mx-auto flex min-h-dvh w-full max-w-3xl flex-col gap-4 outline-none" data-testid="practice-menu">
      <header className="flex items-center gap-3">
        <Kifli {...kifliLook(p)} pose="happy" size={64} />
        <h1 className="flex-1 text-3xl font-extrabold">{txt(P.title, niqqud)}</h1>
        <Button variant="ghost" onClick={() => navigate('home')}>
          {txt(strings.app.home, niqqud)}
        </Button>
      </header>
      <p className="text-lg">{P.intro}</p>
      <p className="glass p-3 text-lg" data-testid="practice-recommended">
        {rec.length ? P.recommended(rec.join(', ')) : P.noRecommended}
      </p>
      <p className="text-base text-ink-muted">{P.calmDefault}</p>

      <section aria-labelledby="learning-games" className="flex flex-col gap-3">
        <h2 id="learning-games" className="text-2xl font-bold">
          {P.learningGames}
        </h2>
        <ul className="grid gap-3 sm:grid-cols-2">
          {cards.map((c) => {
            const Icon = c.icon;
            return (
              <li key={c.id}>
                <button type="button" onClick={() => navigate('play', { id: c.id, ...recParam })} className="touch-target glass flex w-full flex-col items-start gap-1 p-4 text-start" data-testid={`open-${c.id}`}>
                  <span className="flex items-center gap-2 text-xl font-extrabold">
                    <Icon aria-hidden="true" size={24} />
                    {txt(c.title, niqqud)}
                  </span>
                  <span className="text-base">{c.text}</span>
                  {c.bests.map((b) => {
                    const v = bestWithPrefix(p.gameHighScores, b.key);
                    const value = v === undefined ? P.noBest : P.best(b.max === null ? String(v) : strings.games.score(v, b.max));
                    return (
                      <span key={b.key} className="text-base text-ink-muted">
                        {b.label ? `${b.label} – ${value}` : value}
                      </span>
                    );
                  })}
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-labelledby="movement" className="flex flex-col gap-3">
        <h2 id="movement" className="text-2xl font-bold">
          {P.movement}
        </h2>
        <button type="button" onClick={() => navigate('play', { id: 'movement' })} className="touch-target glass flex w-full flex-col items-start gap-1 p-4 text-start" data-testid="open-movement">
          <span className="flex items-center gap-2 text-xl font-extrabold">
            <Activity aria-hidden="true" size={24} />
            {txt(strings.move.title, niqqud)}
          </span>
          <span className="text-base">{P.desc.movement}</span>
        </button>
      </section>
    </main>
  );
}
