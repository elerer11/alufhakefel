import { useMemo, useState } from 'react';
import { Coffee, FlaskConical, Gamepad2, Globe, HelpCircle, Map as MapIcon, Settings, Ticket, Users } from 'lucide-react';
import { FACTS } from '../../domain/facts';
import { worldMeter } from '../../domain/kifli';
import { useApp } from '../appContext';
import { navigate } from '../router';
import { features } from '../features';
import { beginBuilt, buildFor } from '../sessionFlow';
import { strings, txt } from '../../content/strings';
import { joinHe, ltr } from '../../content/he';
import { KIFLI_LINES } from '../../content/feedback';
import { config } from '../../domain/config';
import { diffDays, toLocalDate } from '../../domain/clock';
import { kifliProgress } from '../../domain/scoring';
import { gradedChallengeAvailable, shouldSuggestStop } from '../../domain/sessionService';
import { needsMotorCalibration } from '../../domain/pedagogicalEngine';
import { normalizeTickets } from '../../domain/breakTickets';
import type { SessionMode } from '../../domain/types';
import type { BuildOptions, BuiltSession } from '../../domain/sessionService';
import { Button } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';
import { Kifli } from '../../ui/Kifli';
import { kifliLook } from '../../ui/kifliLook';
import { ProgressBar } from '../../ui/ProgressBar';
import { MultiplierPicker } from '../../ui/MultiplierPicker';
import { GuestSaveDialog } from './GuestSaveDialog';

type Picker = null | { mode: 'FOCUSED' | 'FREE' | 'ASSESSMENT_PARTIAL'; title: string };

const pairLabel = (a: number, b: number) => ltr(`${a} × ${b}`);

/** מסך הבית (MainMenu) */
export function HomeScreen() {
  const app = useApp();
  const { envelope, clock } = app;
  const [menuOpen, setMenuOpen] = useState(false);
  const [howOpen, setHowOpen] = useState(false);
  const [guestOpen, setGuestOpen] = useState(false);
  const [picker, setPicker] = useState<Picker>(null);
  const [picked, setPicked] = useState<number[]>([]);
  const [length, setLength] = useState<number>(config.freePracticeLengths[1] ?? 10);
  const [message, setMessage] = useState<string | null>(null);
  const [suggested, setSuggested] = useState<number | null>(null);

  // האימון המומלץ נבנה מראש מנתוני אמת – אותו סבב שיתחיל בלחיצה
  const recommended = useMemo(() => (envelope ? buildFor(envelope, 'NORMAL', {}, clock) : null), [envelope, clock]);
  if (!envelope || !recommended) return null;
  const p = envelope.profile;
  const meter = worldMeter(FACTS.filter((f) => envelope.pairs[f.key]!.masteryState === 'stable').length, FACTS.length);
  const niqqud = p.preferences.niqqud;
  const today = toLocalDate(clock.now());
  const kp = kifliProgress(p.kifli.evolutionPoints);
  const tickets = normalizeTickets(p.breakTickets, today).available;
  const active = p.activeSession;
  const stop = p.preferences.stopSuggestion && shouldSuggestStop(p.sessionsToday, today);
  // חזרה אחרי הפסקה של כמה ימים – משפט פתיחה של קיפלי
  const awayDays = p.lastActiveDate ? diffDays(p.lastActiveDate, today) : 0;
  const kifliLine = stop
    ? KIFLI_LINES.stopSuggestion[p.sessionsToday.count % 4]!
    : awayDays >= config.returnAfterBreakDays
      ? KIFLI_LINES.returnAfterBreak[awayDays % 4]!
      : null;
  const hasHistory = Object.values(envelope.pairs).some((x) => x.masteryState !== 'unseen');
  const lastAssessment = [...p.assessmentHistory].sort((x, y) => y.at - x.at)[0];

  const preview = (() => {
    const qs = recommended.questions;
    if (!hasHistory) return strings.home.previewFirst;
    const due = qs.filter((q) => q.reason === 'due_review' || q.reason === 'recall_after_difficulty').slice(0, 2);
    const fresh = qs.find((q) => q.reason === 'new');
    const reinforce = qs.find((q) => q.reason === 'reinforce');
    const parts: string[] = [];
    if (due.length) parts.push(strings.home.previewDue(joinHe(due.map((q) => pairLabel(q.displayA, q.displayB)))));
    else if (reinforce) parts.push(strings.home.previewReinforce(pairLabel(reinforce.displayA, reinforce.displayB)));
    if (fresh) parts.push(strings.home.previewNew(pairLabel(fresh.displayA, fresh.displayB)));
    return parts.length ? parts.join(' ') : strings.home.previewReinforce(joinHe(qs.slice(0, 2).map((q) => pairLabel(q.displayA, q.displayB))));
  })();

  /** כיול הקלדה: בכניסה הראשונה, פעם בחודש ובהחלפת סוג קלט (סעיף 5.6) */
  const calibrationDue = () => {
    const type = p.lastInputType ?? 'keyboard';
    return needsMotorCalibration(p.motorCalibratedAt[type], today);
  };

  const start = (built: BuiltSession) => {
    setMessage(null);
    setSuggested(null);
    if (built.issue === 'not_enough_known') {
      setMessage(strings.home.noKnownYet);
      if (built.suggestedLength) setSuggested(built.suggestedLength);
      return;
    }
    if (built.issue || !built.questions.length) {
      setMessage(strings.home.emptyPool);
      return;
    }
    beginBuilt(app, built, {}, calibrationDue() ? { name: 'calibrate', params: { next: 'session' } } : { name: 'session' });
  };
  const startMode = (mode: SessionMode, opts: BuildOptions = {}) => start(buildFor(envelope, mode, opts, clock));

  const openPicker = (mode: 'FOCUSED' | 'FREE' | 'ASSESSMENT_PARTIAL', title: string) => {
    setPicked([]);
    setPicker({ mode, title });
  };

  return (
    <main id="main" tabIndex={-1} className="safe-area relative z-10 mx-auto flex min-h-dvh w-full max-w-2xl flex-col gap-4 outline-none">
      <header className="glass flex flex-wrap items-center gap-x-4 gap-y-1 p-4">
        <h1 className="w-full text-2xl font-extrabold sm:w-auto sm:flex-1">
          <span aria-hidden="true">{p.avatar} </span>
          {strings.home.hello(p.nickname)}
        </h1>
        <p className="text-lg">
          <span className="text-ink-muted">{strings.home.totalPoints}: </span>
          <span className="num font-bold">{p.totalXp}</span>
        </p>
        <p className="flex items-center gap-1 text-lg">
          <Ticket aria-hidden="true" size={20} className="text-[color:var(--emerald)]" />
          <span>{strings.home.tickets(tickets)}</span>
        </p>
      </header>

      <section className="glass flex items-center gap-4 p-4" aria-label={strings.home.kifliGrowth}>
        <button type="button" className="touch-target rounded-3xl" onClick={() => navigate('kifli')} aria-label={strings.kifliPage.open} data-testid="open-kifli">
          <span className="float-slow block">
            <Kifli {...kifliLook(p)} pose="happy" size={80} decorative />
          </span>
        </button>
        <div className="flex flex-1 flex-col gap-2">
          <p className="text-base">{kifliLine ? txt(kifliLine, niqqud) : strings.home.growth(kp.remaining)}</p>
          <ProgressBar value={kp.percent} max={100} label={strings.home.kifliGrowth} color="var(--amber)" />
          <p className="num text-base" data-testid="world-meter">
            {strings.worlds.meterValue(strings.worlds.meters[p.currentTheme], meter)}
          </p>
          <ProgressBar value={meter} max={100} label={strings.worlds.meters[p.currentTheme]} color="var(--world)" />
        </div>
        <Button variant="ghost" onClick={() => setHowOpen(true)} aria-label={strings.home.howToProgress}>
          <HelpCircle aria-hidden="true" />
        </Button>
      </section>

      {active && (
        <section className="glass flex flex-wrap items-center gap-3 border-[color:var(--amber)] p-4" aria-label={strings.home.resume}>
          <p className="flex-1 text-lg">{strings.home.resumeBanner(strings.modes[active.mode], Math.min(active.index + 1, active.questions.length), active.questions.length)}</p>
          <Button variant="primary" onClick={() => navigate('session')}>
            {strings.home.resume}
          </Button>
        </section>
      )}

      <section className="flex flex-col gap-2">
        <button type="button" className="touch-target rounded-3xl bg-accent px-6 py-5 text-start text-accent-ink box-glow-cyan" onClick={() => setMenuOpen(true)} data-testid="my-training">
          <span className="block text-3xl font-extrabold">{txt(strings.home.myTraining, niqqud)}</span>
          <span className="mt-1 block text-lg font-semibold">{preview}</span>
        </button>
        {/* כשיש אימון פתוח – ממשיכים מהבאנר; החלפה רק מהתפריט, עם הודעה */}
        {!active && (
          <Button variant="secondary" onClick={() => start(recommended)} data-testid="start-recommended">
            {strings.home.recommended}
          </Button>
        )}
      </section>

      <nav className="grid grid-cols-2 gap-3" aria-label={strings.app.destinations}>
        {features.lab && (
          <Button className="flex items-center justify-center gap-2" onClick={() => navigate('lab')} data-testid="open-lab">
            <FlaskConical aria-hidden="true" />
            {txt(strings.home.learn, niqqud)}
          </Button>
        )}
        {features.games && (
          <Button className="flex items-center justify-center gap-2" onClick={() => navigate('practice')} data-testid="open-games">
            <Gamepad2 aria-hidden="true" />
            {txt(strings.home.games, niqqud)}
          </Button>
        )}
        {features.games && (
          <Button className="flex items-center justify-center gap-2" onClick={() => navigate('breaks')} data-testid="open-breaks">
            <Coffee aria-hidden="true" />
            {txt(strings.home.breaks, niqqud)}
          </Button>
        )}
        {features.worlds && (
          <Button className="flex items-center justify-center gap-2" onClick={() => navigate('worlds')}>
            <Globe aria-hidden="true" />
            {txt(strings.worlds.title, niqqud)}
          </Button>
        )}
        <Button className="flex items-center justify-center gap-2" onClick={() => navigate('map')}>
          <MapIcon aria-hidden="true" />
          {txt(strings.home.map, niqqud)}
        </Button>
        <Button
          className="flex items-center justify-center gap-2"
          onClick={() => {
            if (p.isGuest) setGuestOpen(true);
            else navigate('welcome', { step: 'choose' });
          }}
        >
          <Users aria-hidden="true" />
          {strings.home.profiles}
        </Button>
        <Button className="flex items-center justify-center gap-2" variant="ghost" onClick={() => navigate('parent', { next: 'parent-area' })}>
          <Settings aria-hidden="true" />
          {strings.home.settings}
        </Button>
      </nav>

      <Dialog open={menuOpen} onClose={() => setMenuOpen(false)} title={strings.home.menuTitle} wide>
        <div className="flex flex-col gap-4">
          {active && <p className="text-base text-ink-muted">{strings.home.replaceSessionNote}</p>}
          {message && (
            <div role="alert" className="rounded-2xl border-2 border-[color:var(--amber)] p-3">
              <p>{message}</p>
              {suggested && (
                <Button className="mt-2" variant="primary" onClick={() => startMode('RETRIEVAL_CHALLENGE', { length: suggested })}>
                  {strings.home.startSuggested(suggested)}
                </Button>
              )}
            </div>
          )}
          <section aria-labelledby="menu-training" className="flex flex-col gap-2">
            <h3 id="menu-training" className="text-lg font-bold">
              {strings.home.trainingSection}
            </h3>
            <div className="grid gap-2 sm:grid-cols-2">
              <Button variant="primary" onClick={() => start(recommended)}>
                {strings.home.recommended}
              </Button>
              <Button onClick={() => startMode('SHORT')}>{strings.home.short}</Button>
              <Button onClick={() => openPicker('FOCUSED', strings.home.pickFocus)}>{strings.home.focused}</Button>
              <Button onClick={() => openPicker('FREE', strings.home.pickFree)}>{strings.home.free}</Button>
              {lastAssessment && p.previousTestErrors.length > 0 && <Button onClick={() => startMode('TARGETED')}>{strings.home.targeted}</Button>}
            </div>
          </section>
          <section aria-labelledby="menu-challenge" className="flex flex-col gap-2">
            <h3 id="menu-challenge" className="text-lg font-bold">
              {strings.home.challengeSection}
            </h3>
            <div className="grid gap-2 sm:grid-cols-2">
              {gradedChallengeAvailable(envelope.pairs) ? (
                <Button onClick={() => startMode('GRADED_CHALLENGE')}>{strings.home.challenge}</Button>
              ) : (
                <p className="text-base text-ink-muted">{strings.home.challengeLocked}</p>
              )}
              {p.preferences.retrievalChallengeEnabled ? (
                <Button onClick={() => startMode('RETRIEVAL_CHALLENGE', { length: config.retrievalChallengeLengths[1] })}>{strings.home.retrieval}</Button>
              ) : (
                <p className="text-base text-ink-muted">{strings.home.retrievalOff}</p>
              )}
            </div>
          </section>
          <section aria-labelledby="menu-assessment" className="flex flex-col gap-2">
            <h3 id="menu-assessment" className="text-lg font-bold">
              {strings.home.assessmentSection}
            </h3>
            <div className="grid gap-2 sm:grid-cols-2">
              <Button variant="violet" onClick={() => navigate('test-intro', { type: 'full' })}>
                {strings.home.assessmentFull}
              </Button>
              <Button variant="violet" onClick={() => openPicker('ASSESSMENT_PARTIAL', strings.home.pickPartial)}>
                {strings.home.assessmentPartial}
              </Button>
            </div>
          </section>
          <Button variant="ghost" onClick={() => setMenuOpen(false)}>
            {strings.app.close}
          </Button>
        </div>
      </Dialog>

      <Dialog open={picker !== null} onClose={() => setPicker(null)} title={picker?.title ?? ''}>
        <div className="flex flex-col gap-4">
          <MultiplierPicker value={picked} onChange={setPicked} label={picker?.title ?? ''} />
          {picker?.mode === 'FREE' && (
            <fieldset>
              <legend className="mb-2 font-bold">{strings.home.length}</legend>
              <div className="flex gap-2">
                {config.freePracticeLengths.map((n) => (
                  <Button key={n} aria-pressed={length === n} variant={length === n ? 'primary' : 'secondary'} onClick={() => setLength(n)}>
                    {strings.home.lengthOption(n)}
                  </Button>
                ))}
              </div>
            </fieldset>
          )}
          <Button
            variant={picker?.mode === 'ASSESSMENT_PARTIAL' ? 'violet' : 'primary'}
            disabled={!picked.length}
            onClick={() => {
              if (!picker) return;
              const mode = picker.mode;
              setPicker(null);
              if (mode === 'ASSESSMENT_PARTIAL') navigate('test-intro', { type: 'partial', m: picked.join(',') });
              else startMode(mode, { multipliers: picked, length: mode === 'FREE' ? length : undefined });
            }}
          >
            {strings.home.startSession}
          </Button>
          <Button variant="ghost" onClick={() => setPicker(null)}>
            {strings.welcome.cancel}
          </Button>
        </div>
      </Dialog>

      <Dialog open={howOpen} onClose={() => setHowOpen(false)} title={strings.home.howToProgress}>
        <ul className="flex list-disc flex-col gap-2 ps-5 text-lg">
          {strings.home.howToProgressBody
            .filter((_, i) => (i === 1 ? features.lab : i === 2 ? features.games : true))
            .map((line) => (
              <li key={line}>{line}</li>
            ))}
        </ul>
        <Button className="mt-4 w-full" onClick={() => setHowOpen(false)}>
          {strings.app.close}
        </Button>
      </Dialog>

      <GuestSaveDialog open={guestOpen} onClose={() => setGuestOpen(false)} onDone={() => navigate('welcome', { step: 'choose' })} />
    </main>
  );
}
