import { ChevronDown } from 'lucide-react';
import { useApp } from '../app/appContext';
import { navigate } from '../app/router';
import { loadResult } from '../app/lastResult';
import { beginBuilt, buildFor } from '../app/sessionFlow';
import { strings, txt } from '../content/strings';
import { joinHe, ltr } from '../content/he';
import { expressionText } from './questionText';
import { ACHIEVEMENT_ICONS } from '../domain/achievements';
import { KIFLI_LINES } from '../content/feedback';
import { FACTS } from '../domain/facts';
import { kifliProgress } from '../domain/scoring';
import { Button } from '../ui/Button';
import { Kifli } from '../ui/Kifli';
import { UnlockCelebration } from '../kifli/LazyUnlock';
import { kifliLook } from '../ui/kifliLook';
import { ProgressBar } from '../ui/ProgressBar';


/** מסך סיכום מאוחד (סעיף 4ו) – רק מנתוני אמת */
export function SummaryScreen() {
  const app = useApp();
  const { envelope, clock } = app;
  if (!envelope) return null;
  const result = loadResult(envelope.profile.profileId);
  const p = envelope.profile;
  const niqqud = p.preferences.niqqud;
  const U = strings.summary;
  if (!result) {
    return (
      <main id="main" tabIndex={-1} className="safe-area relative z-10 mx-auto flex min-h-dvh w-full max-w-xl flex-col justify-center gap-4 outline-none">
        <h1 className="text-2xl font-extrabold">{U.title}</h1>
        <p>{U.noResult}</p>
        <Button variant="primary" onClick={() => navigate('home')}>
          {txt(strings.app.home, niqqud)}
        </Button>
      </main>
    );
  }
  const f = result.finish;
  const outcomes = f.outcomes;
  const total = outcomes.length;
  const solo = outcomes.filter((o) => o.independentCorrect).length;
  const corrections = outcomes.filter((o) => !o.skipped && o.firstAnswer !== null && o.correctedAnswers.length > 0 && o.finalCorrect).length;
  const errors = outcomes.filter((o) => !o.skipped && !o.finalCorrect).length;
  const skips = outcomes.filter((o) => o.skipped).length;
  const drawingHelped = outcomes.filter((o) => o.help === 'drawing' && o.finalCorrect).length;
  const tryPair = result.reinforce[0];
  const tryLabel = tryPair
    ? (() => {
        const q = result.questions.find((x) => x.pairKey === tryPair);
        return q ? ltr(`${q.displayA} × ${q.displayB}`) : null;
      })()
    : null;
  const kp = kifliProgress(p.kifli.evolutionPoints);
  const pairs = FACTS.map((x) => envelope.pairs[x.key]!);
  const counts = strings.summary.journeyCounts(
    pairs.filter((x) => x.masteryState === 'learning').length,
    pairs.filter((x) => x.masteryState === 'independent').length,
    pairs.filter((x) => x.masteryState === 'stable').length,
  );
  const intro = result.mode === 'INTRO';

  const practiceTogether = () => {
    const built = buildFor(envelope, 'FOCUSED', { pairKeys: result.reinforce.slice(0, 7) }, clock);
    beginBuilt(app, built);
  };
  const nextPractice = () => {
    const built = buildFor(envelope, 'NORMAL', intro && result.introSuggestion ? { multipliers: result.introSuggestion } : {}, clock);
    beginBuilt(app, built);
  };

  return (
    <main id="main" tabIndex={-1} className="safe-area relative z-10 mx-auto flex min-h-dvh w-full max-w-2xl flex-col gap-4 outline-none">
      <h1 className="text-3xl font-extrabold">{U.title}</h1>
      <UnlockCelebration sessionId={result.sessionId} celebrations={result.celebrations} />
      {!f.completed && <p className="glass p-3 text-lg">{U.partial}</p>}

      <section className="glass flex items-center gap-4 p-4" aria-label={strings.home.kifliGrowth}>
        <Kifli {...kifliLook(p)} pose="happy" size={88} />
        <div className="flex flex-1 flex-col gap-2">
          <p className="text-lg font-bold">{txt(KIFLI_LINES.endOfRound[total % 4]!, niqqud)}</p>
          <ProgressBar value={kp.percent} max={100} label={strings.home.kifliGrowth} color="var(--amber)" />
          <p className="text-base text-ink-muted">{strings.home.growth(kp.remaining)}</p>
        </div>
      </section>

      {result.mode === 'RETRIEVAL_CHALLENGE' && (
        <div className="glass p-3 text-xl" data-testid="retrieval-result">
          {f.retrieval && <p className="font-extrabold">{U.retrievalInTime(f.retrieval.inTime, f.retrieval.total, f.retrieval.targetMs / 1000)}</p>}
          {f.retrieval?.best && <p className="font-extrabold text-glow-amber">{U.retrievalBest}</p>}
          <p className="text-lg">{U.retrievalNote}</p>
        </div>
      )}
      {f.personalBest && <p className="glass p-3 text-xl font-extrabold text-glow-amber">{U.personalBest}</p>}

      {intro ? (
        <section className="glass flex flex-col gap-2 p-4">
          <p className="text-lg">{U.introDone}</p>
          {result.introSuggestion && <p className="text-lg font-bold">{U.introSuggestion(joinHe(result.introSuggestion.map((m) => strings.home.multiplier(m))))}</p>}
        </section>
      ) : (
        <>
          <ol className="grid grid-cols-3 gap-2" aria-label={U.journey.join(', ')}>
            {U.journey.map((name, i) => (
              <li key={name} className="glass flex flex-col items-center p-2 text-center">
                <span className="text-lg font-bold">{name}</span>
                <span className="text-sm text-ink-muted">{counts[i]}</span>
              </li>
            ))}
          </ol>

          <dl className="grid grid-cols-2 gap-3">
            {(
              [
                [U.roundPoints, String(f.xpEarned)],
                [U.totalPoints, String(p.totalXp)],
                [U.independent, U.outOf(solo, total)],
                [U.corrections, String(corrections)],
              ] as const
            ).map(([k, v]) => (
              <div key={k} className="glass flex flex-col items-center p-3 text-center" data-testid="summary-tile">
                <dt className="text-base text-ink-muted">{k}</dt>
                <dd className="num text-3xl font-extrabold">{v}</dd>
              </div>
            ))}
          </dl>
          <p className="text-base text-ink-muted">{U.errorsSkips(errors, skips)}</p>
          <p className="glass p-4 text-xl" data-testid="summary-sentence">
            {U.sentence(solo, total, drawingHelped)}
            {tryLabel ? U.tryAgain(tryLabel) : ''}
          </p>
        </>
      )}

      {total > 0 && (
        <details className="group glass p-4" data-testid="practiced-list">
          <summary className="touch-target flex cursor-pointer items-center text-lg font-bold">
            {U.practicedList}
            <ChevronDown aria-hidden="true" className="ms-auto shrink-0 transition-transform group-open:rotate-180 motion-reduce:transition-none" />
          </summary>
          <ul className="mt-2 flex flex-col gap-1 text-lg">
            {outcomes.map((o) => {
              const q = result.questions.find((x) => x.questionId === o.questionId);
              if (!q) return null;
              // עקבי עם ״טעויות״ ו״תיקונים״ שלמעלה: טעות שתוקנה נספרת כתיקון
              const firstWrong = o.firstAnswer !== null && o.firstAnswer !== q.answer;
              const status = o.skipped ? U.outcomeSkip : o.independentCorrect ? U.outcomeSolo : !o.finalCorrect ? U.outcomeError : firstWrong ? U.outcomeCorrected : U.outcomeHelped;
              return (
                <li key={o.questionId} className="flex flex-wrap justify-between gap-2">
                  <span className="math-ltr">{ltr(expressionText(q, q.answer))}</span>
                  <span className="text-ink-muted">
                    {status}
                    {q.reason !== 'fill' ? ` · ${strings.reasons[q.reason]}` : ''}
                  </span>
                </li>
              );
            })}
          </ul>
        </details>
      )}

      {(result.achievements.length > 0 || f.gift || f.ticketEarned) && (
        <section className="glass flex flex-col gap-2 p-4" aria-labelledby="ach-title">
          <h2 id="ach-title" className="text-xl font-bold">
            {U.achievements}
          </h2>
          <ul className="flex flex-col gap-1 text-lg">
            {[...new Set(result.achievements)].map((id) => {
              const a = p.achievements.find((x) => x.id === id);
              return (
                <li key={id}>
                  <span aria-hidden="true">{ACHIEVEMENT_ICONS[id]} </span>
                  {a?.title ?? id}
                </li>
              );
            })}
            {f.gift && <li>{f.gift.kind === 'accessory' ? `${U.gift} ${U.accessories[f.gift.id]}` : U.stickerGift}</li>}
            {f.ticketEarned && <li>{U.ticket}</li>}
          </ul>
        </section>
      )}
      {f.completed && !f.ticketEarned && !intro && p.breakTickets.earnedToday >= p.preferences.maxBreakTicketsPerDay && p.preferences.maxBreakTicketsPerDay > 0 && <p className="text-base text-ink-muted">{U.ticketMax}</p>}
      {f.suggestStop && <p className="glass p-3 text-lg">{txt(KIFLI_LINES.stopSuggestion[p.sessionsToday.count % 4]!, niqqud)}</p>}

      <nav className="grid gap-2 sm:grid-cols-2" aria-label={U.title}>
        {!intro && result.reinforce.length > 0 && (
          <Button variant="primary" onClick={practiceTogether}>
            {txt(U.practiceTogether, niqqud)}
          </Button>
        )}
        <Button variant={intro || !result.reinforce.length ? 'primary' : 'secondary'} onClick={nextPractice} autoFocus>
          {txt(U.nextPractice, niqqud)}
        </Button>
        <Button onClick={() => navigate('map')}>{txt(U.map, niqqud)}</Button>
        <Button variant="ghost" onClick={() => navigate('home')}>
          {txt(strings.app.home, niqqud)}
        </Button>
      </nav>
    </main>
  );
}
