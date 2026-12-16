import { CheckCircle2, Clock3 } from 'lucide-react';
import { useApp } from '../app/appContext';
import { navigate, type Route } from '../app/router';
import { strings, txt } from '../content/fullStrings';
import { toLocalDate } from '../domain/clock';
import { config } from '../domain/config';
import { EXTENSIONS, recommendedStation, STATIONS, ZERO_LESSON, type LessonId } from '../domain/lab';
import { bestKey, maxRoundScore } from '../domain/structuredRound';
import { teachCandidates } from '../domain/teachKifli';
import type { LabEntry } from '../domain/types';
import { Button } from '../ui/Button';
import { Kifli } from '../ui/Kifli';
import { kifliLook } from '../ui/kifliLook';
import { LESSONS } from './lessons';

type Tab = 'stations' | 'extensions' | 'thinking';
const TABS: Tab[] = ['stations', 'extensions', 'thinking'];

function LessonCard({ id, index, entry, today, recommended }: { id: LessonId; index: number | null; entry: LabEntry | undefined; today: string; recommended: boolean }) {
  const L = strings.lab;
  const title = LESSONS[id]().title;
  const due = !!entry?.nextReview && entry.nextReview <= today;
  return (
    <li>
      <button
        type="button"
        onClick={() => navigate('lesson', { id })}
        className={`touch-target glass flex w-full flex-col items-start gap-1 p-4 text-start ${recommended ? 'border-2 border-[color:var(--accent)]' : ''}`}
        data-testid={`lesson-${id}`}
      >
        <span className="text-base text-ink-muted">{index !== null ? L.stationNumber(index) : L.zeroTitle}</span>
        <span className="text-xl font-extrabold">{title}</span>
        <span className="flex items-center gap-1 text-base">
          {entry?.completions ? (
            <>
              <CheckCircle2 aria-hidden="true" size={18} /> {L.doneTimes(entry.completions)}
              {due ? ` · ${L.reviewDue}` : entry.nextReview ? ` · ${L.reviewOn(entry.nextReview)}` : ''}
            </>
          ) : (
            <>
              <Clock3 aria-hidden="true" size={18} /> {L.notStarted}
            </>
          )}
        </span>
        {recommended && <span className="rounded-full bg-accent px-2 text-sm font-bold text-accent-ink">{L.recommended}</span>}
      </button>
    </li>
  );
}

/** המעבדה של קיפלי (סעיף 7): תחנות, הרחבות ומשחקי חשיבה */
export function LabHome({ route }: { route: Route }) {
  const { envelope, clock } = useApp();
  if (!envelope) return null;
  const p = envelope.profile;
  const niqqud = p.preferences.niqqud;
  const L = strings.lab;
  const tab: Tab = TABS.includes(route.params.tab as Tab) ? (route.params.tab as Tab) : 'stations';
  const today = toLocalDate(clock.now());
  const rec = recommendedStation(p.labProgress, envelope.pairs, today);
  const teach = teachCandidates(envelope.pairs, p.teachKifliStrategies);
  const max = maxRoundScore(config.thinkingGames.tasks);
  const games = [
    { id: 'arrayArchitects', title: strings.architects.title, text: strings.architects.instructions, route: 'game' },
    { id: 'bridgeBuilder', title: strings.bridge.title, text: strings.bridge.instructions, route: 'game' },
    { id: 'numberDetectives', title: strings.detectives.title, text: strings.detectives.instructions, route: 'game' },
    { id: 'kifliConsults', title: strings.consults.title, text: L.consultsCard, route: 'consults' },
  ] as const;

  return (
    <main id="main" tabIndex={-1} className="safe-area relative z-10 mx-auto flex min-h-dvh w-full max-w-3xl flex-col gap-4 outline-none" data-testid="lab-home">
      <header className="flex items-center gap-3">
        <Kifli {...kifliLook(p)} pose="curious" size={64} />
        <h1 className="flex-1 text-3xl font-extrabold">{txt(L.title, niqqud)}</h1>
        <Button variant="ghost" onClick={() => navigate('home')}>
          {txt(strings.app.home, niqqud)}
        </Button>
      </header>
      <p className="text-lg">{L.intro}</p>

      <div role="group" aria-label={L.tabsLabel} className="grid grid-cols-3 gap-2">
        {TABS.map((t) => (
          <Button key={t} variant={tab === t ? 'primary' : 'secondary'} aria-pressed={tab === t} onClick={() => navigate('lab', { tab: t }, { replace: true })} data-testid={`tab-${t}`}>
            {txt(L.tabs[t], niqqud)}
          </Button>
        ))}
      </div>

      {tab === 'stations' && (
        <section aria-label={txt(L.tabs.stations, niqqud)} className="flex flex-col gap-3">
          <p className="text-lg" data-testid="recommendation">
            {rec.reason === 'review' ? L.recommendReview : rec.reason === 'next' ? L.recommendNext : L.recommendAllDone}: <strong>{LESSONS[rec.id]().title}</strong>
          </p>
          <ul className="grid gap-3 sm:grid-cols-2">
            {STATIONS.map((s, i) => (
              <LessonCard key={s} id={s} index={i + 1} entry={p.labProgress[s]} today={today} recommended={rec.reason !== 'all_done' && rec.id === s} />
            ))}
          </ul>
          <p className="text-base text-ink-muted">{L.zeroNote}</p>
          <ul className="grid gap-3 sm:grid-cols-2">
            <LessonCard id={ZERO_LESSON} index={null} entry={p.labProgress[ZERO_LESSON]} today={today} recommended={false} />
          </ul>
        </section>
      )}

      {tab === 'extensions' && (
        <section aria-label={txt(L.tabs.extensions, niqqud)} className="flex flex-col gap-3">
          <p className="text-lg">{L.extensionsIntro}</p>
          <ul className="grid gap-3 sm:grid-cols-2">
            {EXTENSIONS.map((e) => (
              <li key={e}>
                <button type="button" onClick={() => navigate('lesson', { id: e })} className="touch-target glass flex w-full flex-col items-start gap-1 p-4 text-start" data-testid={`lesson-${e}`}>
                  <span className="text-xl font-extrabold">{LESSONS[e]().title}</span>
                  <span className="text-base">{LESSONS[e]().goal}</span>
                  {p.labProgress[e]?.completions ? <span className="text-base text-ink-muted">{L.doneTimes(p.labProgress[e]!.completions)}</span> : null}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {tab === 'thinking' && (
        <section aria-label={txt(L.tabs.thinking, niqqud)} className="flex flex-col gap-3">
          <p className="text-lg">{L.thinkingIntro}</p>
          <ul className="grid gap-3 sm:grid-cols-2">
            {games.map((g) => {
              const best = p.gameHighScores[bestKey(g.id)];
              return (
                <li key={g.id}>
                  <button type="button" onClick={() => navigate(g.route, g.route === 'game' ? { id: g.id } : {})} className="touch-target glass flex w-full flex-col items-start gap-1 p-4 text-start" data-testid={`open-${g.id}`}>
                    <span className="text-xl font-extrabold">{txt(g.title, niqqud)}</span>
                    <span className="text-base">{g.text}</span>
                    <span className="text-base text-ink-muted">{best !== undefined ? L.best(best, max) : L.noBest}</span>
                  </button>
                </li>
              );
            })}
            <li>
              {teach.length ? (
                <button type="button" onClick={() => navigate('teach', { d: teach[0]!.key })} className="touch-target glass flex w-full flex-col items-start gap-1 border-2 border-[color:var(--accent)] p-4 text-start" data-testid="open-teachKifli">
                  <span className="text-xl font-extrabold">{txt(strings.teach.title, niqqud)}</span>
                  <span className="text-base">{L.teachCard}</span>
                  <span className="text-base font-bold">{L.teachReady(`${teach[0]!.decomposition.rows} × ${teach[0]!.decomposition.cols}`)}</span>
                </button>
              ) : (
                <div className="glass flex flex-col gap-1 p-4" data-testid="teach-locked">
                  <span className="text-xl font-extrabold">{txt(strings.teach.title, niqqud)}</span>
                  <span className="text-base">{L.teachLocked(config.teachKifli.minUses)}</span>
                </div>
              )}
            </li>
          </ul>
        </section>
      )}
    </main>
  );
}
