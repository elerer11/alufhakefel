import type { ReactNode } from 'react';
import { Activity, Lock, TicketX } from 'lucide-react';
import { useApp } from '../../app/appContext';
import { navigate } from '../../app/router';
import { startShortTraining } from '../../app/sessionFlow';
import { strings, txt } from '../../content/fullStrings';
import type { Txt } from '../../content/he';
import { BREAK_GAMES, gameLockState, normalizeTickets, type BreakGameId } from '../../domain/breakTickets';
import { toLocalDate } from '../../domain/clock';
import { config } from '../../domain/config';
import { Button } from '../../ui/Button';
import { Kifli } from '../../ui/Kifli';
import { kifliLook } from '../../ui/kifliLook';
import { bestWithPrefix } from '../practice';

const TITLES: Record<BreakGameId, Txt> = {
  starCatcher: strings.stars.title,
  breakout: strings.breakout.title,
  snake: strings.snake.title,
  pong: strings.pong.title,
};

/** תמונות שער מקוריות ב־SVG – בלי קבצים חיצוניים */
const COVERS: Record<BreakGameId, ReactNode> = {
  starCatcher: (
    <svg viewBox="0 0 120 72" className="h-full w-full" aria-hidden="true">
      <rect width="120" height="72" rx="10" fill="#0b1026" />
      {[18, 60, 100].map((x, i) => (
        <path key={x} transform={`translate(${x} ${18 + i * 14}) scale(0.9)`} d="M0-12 3.5-3.8 12.5-3.8 5.3 1.6 8 10.5 0 5.2-8 10.5-5.3 1.6-12.5-3.8-3.5-3.8Z" fill="#fbbf24" />
      ))}
      <ellipse cx="40" cy="54" rx="14" ry="8" fill="#475569" />
      <ellipse cx="50" cy="50" rx="10" ry="8" fill="#475569" />
    </svg>
  ),
  breakout: (
    <svg viewBox="0 0 120 72" className="h-full w-full" aria-hidden="true">
      <rect width="120" height="72" rx="10" fill="#0b1026" />
      {['#f43f5e', '#f59e0b', '#10b981'].map((c, r) => [0, 1, 2, 3, 4, 5].map((k) => <rect key={`${r}-${k}`} x={6 + k * 18.5} y={8 + r * 9} width="16" height="6" rx="2" fill={c} />))}
      <circle cx="70" cy="46" r="4" fill="#fff" />
      <rect x="44" y="60" width="32" height="5" rx="2.5" fill="#06b6d4" />
    </svg>
  ),
  snake: (
    <svg viewBox="0 0 120 72" className="h-full w-full" aria-hidden="true">
      <rect width="120" height="72" rx="10" fill="#020617" />
      <path d="M20 54h30V30h30v14h16" stroke="#0e7490" strokeWidth="8" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="96" cy="44" r="5.5" fill="#22d3ee" />
      <circle cx="104" cy="22" r="4" fill="#ef4444" />
    </svg>
  ),
  pong: (
    <svg viewBox="0 0 120 72" className="h-full w-full" aria-hidden="true">
      <rect width="120" height="72" rx="10" fill="#020617" />
      <line x1="6" y1="36" x2="114" y2="36" stroke="#94a3b8" strokeDasharray="5 5" />
      <rect x="44" y="8" width="32" height="5" rx="2.5" fill="#f43f5e" />
      <rect x="40" y="59" width="32" height="5" rx="2.5" fill="#22d3ee" />
      <circle cx="74" cy="42" r="4" fill="#fff" />
    </svg>
  ),
};

/** השיא שמוצג בכרטיס, לפי המשחק */
function bestText(game: BreakGameId, scores: Record<string, number>): string | null {
  if (game === 'pong') {
    const wins = bestWithPrefix(scores, 'pong:wins:');
    return wins === undefined ? null : strings.pong.wins(wins);
  }
  const b = bestWithPrefix(scores, `${game}:`);
  return b === undefined ? null : String(b);
}

/** מרכז ההפסקות (`GameZone`, סעיף 9.1): 4 כרטיסים ברשת 2×2, וזמן הפסקה כחלק רגיל מהיום */
export function BreakZone() {
  const app = useApp();
  const { envelope, clock } = app;
  if (!envelope) return null;
  const p = envelope.profile;
  const niqqud = p.preferences.niqqud;
  const today = toLocalDate(clock.now());
  const tickets = normalizeTickets(p.breakTickets, today).available;
  const B = strings.breaks;
  const max = p.preferences.maxBreakTicketsPerDay;

  return (
    <main id="main" tabIndex={-1} className="safe-area relative z-10 mx-auto flex min-h-dvh w-full max-w-3xl flex-col gap-4 outline-none" data-testid="break-zone">
      <header className="flex items-center gap-3">
        <Kifli {...kifliLook(p)} pose="happy" size={64} />
        <h1 className="flex-1 text-3xl font-extrabold">{txt(B.title, niqqud)}</h1>
        <Button variant="ghost" onClick={() => navigate('home')}>
          {txt(strings.app.home, niqqud)}
        </Button>
      </header>
      <p className="text-lg">{B.intro}</p>
      <p className="glass p-3 text-lg font-bold" data-testid="tickets-today" data-tickets={tickets}>
        {B.ticketsToday(tickets)} <span className="font-normal">{max > 0 ? B.ticketsRule(max) : B.noTicketsRule}</span>
      </p>
      {tickets === 0 && max > 0 && (
        <Button variant="primary" onClick={() => startShortTraining(app)} data-testid="zone-short-training">
          {txt(B.shortTraining, niqqud)}
        </Button>
      )}

      <ul className="grid grid-cols-2 gap-2 sm:gap-3">
        {BREAK_GAMES.map((g) => {
          const st = gameLockState(g, p, today);
          const best = bestText(g, p.gameHighScores);
          const title = txt(TITLES[g], niqqud);
          const body = (
            <>
              <span className="block aspect-[5/3] w-full overflow-hidden rounded-xl">{COVERS[g]}</span>
              <span className="mt-2 flex items-center gap-1 text-lg font-extrabold sm:text-xl">
                {st.locked && (st.reason === 'xp' ? <Lock aria-hidden="true" size={20} /> : <TicketX aria-hidden="true" size={20} />)}
                {title}
              </span>
              <span className="block text-base text-ink-muted">{B.unlockAt(config.unlocks[g])}</span>
              <span className="block text-base">{best === null ? B.noBest : B.best(best)}</span>
              <span className="block text-base font-bold">{!st.locked ? B.open : st.reason === 'xp' ? B.lockedXpShort(st.remaining) : B.lockedTicketShort}</span>
            </>
          );
          return (
            <li key={g} data-testid={`break-card-${g}`} data-locked={st.locked ? st.reason : 'no'}>
              {st.locked ? (
                <div className="glass flex h-full flex-col p-3 opacity-80">{body}</div>
              ) : (
                <button type="button" onClick={() => navigate('play', { id: g })} className="touch-target glass flex h-full w-full flex-col p-3 text-start" aria-label={B.play(title)} data-testid={`open-${g}`}>
                  {body}
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {BREAK_GAMES.some((g) => {
        const st = gameLockState(g, p, today);
        return st.locked && st.reason === 'xp';
      }) && <p className="text-base">{B.earnHint}</p>}

      <button type="button" onClick={() => navigate('play', { id: 'movement', from: 'breaks' })} className="touch-target glass flex items-center gap-3 p-4 text-start text-lg font-bold" data-testid="zone-movement">
        <Activity aria-hidden="true" />
        {B.movement}
      </button>
    </main>
  );
}
