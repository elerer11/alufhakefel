import { useId, useState } from 'react';
import { useApp } from '../appContext';
import { navigate } from '../router';
import { needsOnboarding } from '../onboarding';
import { strings, txt } from '../../content/strings';
import { config } from '../../domain/config';
import { Trophy } from '../../ui/Trophy';
import { Button } from '../../ui/Button';
import { Kifli } from '../../ui/Kifli';
import { MultiplierPicker } from '../../ui/MultiplierPicker';
import { FACTS } from '../../domain/facts';
import type { Preferences } from '../../domain/types';

const AVATARS = ['🦁', '🐯', '🦊', '🐼', '🐨', '🐸', '🦄', '🐙', '🦉', '🐢', '🚀', '⚽'];

type Step = 'intro' | 'create' | 'choose' | 'start' | 'pickKnown' | 'pickChoose';


export function WelcomeScreen({ initialStep }: { initialStep?: string }) {
  const { repo, envelope, selectProfile, pushNotice, update } = useApp();
  const niqqud = !!envelope?.profile.preferences.niqqud;
  const profiles = repo.listProfiles();
  const [step, setStep] = useState<Step>(() => {
    if (initialStep === 'choose' && profiles.length) return 'choose';
    if (initialStep === 'start' && envelope) return 'start';
    return envelope ? 'intro' : profiles.length ? 'choose' : 'intro';
  });
  const [picked, setPicked] = useState<number[]>([]);
  const [nickname, setNickname] = useState('');
  const [avatar, setAvatar] = useState(AVATARS[0]!);
  const [error, setError] = useState<string | null>(null);
  const nickId = useId();
  const errId = useId();

  const create = (guest: boolean) => {
    const nick = guest ? strings.app.guestName : nickname.trim();
    if (nick.length < config.nicknameLength.min || nick.length > config.nicknameLength.max) {
      setError(strings.welcome.nicknameError);
      return;
    }
    const r = repo.create({ nickname: nick, avatar, isGuest: guest });
    if (!r.ok) {
      pushNotice({ kind: 'error', text: r.reason === 'quota' ? 'saveFailedQuota' : 'saveFailed' });
      return;
    }
    selectProfile(r.envelope.profile.profileId);
    // בקשת אחסון קבוע – בתגובה ללחיצה, אחרי יצירת הפרופיל הראשון
    if (navigator.storage?.persist) {
      void navigator.storage.persist().then((persisted) => {
        repo.update(r.envelope.profile.profileId, (e) => void (e.profile.storage.persisted = persisted));
      });
    }
    setStep('start');
  };

  /** בחירת דרך ההתחלה – בלי מבחן (סעיף 4א). אחר כך כיול הקלדה. */
  const chooseStart = (track: Preferences['track'], multipliers: number[] = []) => {
    const r = update((e) => {
      e.profile.preferences.track = track;
      if (track === 'choose') e.profile.preferences.selectedMultipliers = multipliers;
      if (track === 'know_some') {
        // לא מסמנים שליטה – רק מבקשים לאמת את הזוגות האלה מוקדם
        for (const f of FACTS) {
          const pr = e.pairs[f.key]!;
          if (pr.masteryState === 'unseen' && (multipliers.includes(f.a) || multipliers.includes(f.b))) pr.legacyVerifiedPending = true;
        }
      }
      e.profile.onboardingDone = true;
    });
    if (r?.ok) navigate('calibrate', { next: track === 'intro' ? 'intro' : 'home' });
  };
  const goOn = () => (needsOnboarding(envelope) ? setStep('start') : navigate('home'));

  return (
    <main id="main" className="safe-area relative z-10 mx-auto flex min-h-dvh w-full max-w-xl flex-col items-center justify-center gap-6 text-center">
      <Trophy size={128} className="float-slow" />
      <div>
        <h1 className="text-4xl font-extrabold text-glow-amber sm:text-5xl">{txt(strings.app.name, niqqud)}</h1>
        <p className="mt-2 text-xl text-ink-muted">{txt(strings.app.tagline, niqqud)}</p>
      </div>

      {step === 'intro' && envelope && (
        <section className="glass flex w-full flex-col gap-3 p-5" aria-label={strings.welcome.continueWith(envelope.profile.nickname)}>
          <button type="button" className="touch-target rounded-2xl bg-accent px-6 py-4 text-xl font-extrabold text-accent-ink box-glow-cyan" onClick={goOn}>
            <span aria-hidden="true">{envelope.profile.avatar} </span>
            {strings.welcome.continueWith(envelope.profile.nickname)}
          </button>
          <p className="text-base text-ink-muted">
            {strings.welcome.points(envelope.profile.totalXp)}
            {envelope.profile.activeSession ? ` · ${strings.welcome.savedActivity}` : ''}
          </p>
          <button type="button" className="touch-target rounded-2xl border border-line px-4 py-3 font-bold" onClick={() => setStep('choose')}>
            {strings.welcome.switchPlayer}
          </button>
        </section>
      )}

      {step === 'intro' && !envelope && <Kifli stage={1} pose="curious" size={88} />}
      {step === 'intro' && !envelope && (
        <button type="button" className="touch-target rounded-2xl bg-accent px-10 py-4 text-2xl font-extrabold text-accent-ink box-glow-cyan" onClick={() => setStep('create')}>
          {txt(strings.welcome.start, niqqud)}
        </button>
      )}

      {step === 'choose' && (
        <section className="glass flex w-full flex-col gap-3 p-5" aria-label={strings.welcome.switchPlayer}>
          <ul className="flex flex-col gap-2">
            {profiles.map((p) => (
              <li key={p.profileId}>
                <button
                  type="button"
                  className="touch-target flex w-full items-center justify-between rounded-2xl bg-surface-2 px-4 py-3 text-lg font-bold"
                  onClick={() => {
                    selectProfile(p.profileId);
                    const env = repo.load(p.profileId);
                    if (needsOnboarding(env)) setStep('start');
                    else navigate('home');
                  }}
                >
                  <span>
                    <span aria-hidden="true">{p.avatar} </span>
                    {p.nickname}
                  </span>
                  <span className="text-base font-normal text-ink-muted">{strings.welcome.points(p.totalXp)}</span>
                </button>
              </li>
            ))}
          </ul>
          <button type="button" className="touch-target rounded-2xl border border-line px-4 py-3 font-bold" onClick={() => setStep('create')}>
            {strings.welcome.newPlayer}
          </button>
        </section>
      )}

      {step === 'create' && (
        <form
          className="glass flex w-full flex-col gap-4 p-5 text-start"
          onSubmit={(e) => {
            e.preventDefault();
            create(false);
          }}
          noValidate
        >
          <label htmlFor={nickId} className="text-2xl font-bold">
            {txt(strings.welcome.nicknameQuestion, niqqud)}
          </label>
          <p className="text-base text-ink-muted">{strings.welcome.nicknameHint}</p>
          <input
            id={nickId}
            value={nickname}
            onChange={(e) => {
              setNickname(e.target.value);
              setError(null);
            }}
            maxLength={40}
            autoComplete="off"
            aria-invalid={!!error}
            aria-describedby={error ? errId : undefined}
            className="touch-target rounded-2xl border border-line bg-surface-2 px-4 py-3 text-xl"
          />
          {error && (
            <p id={errId} role="alert" className="font-bold text-[color:var(--rose)]">
              {error}
            </p>
          )}
          <fieldset>
            <legend className="mb-2 text-lg font-bold">{strings.welcome.avatarLabel}</legend>
            <div className="grid grid-cols-6 gap-2">
              {AVATARS.map((a) => (
                <button
                  key={a}
                  type="button"
                  aria-pressed={a === avatar}
                  aria-label={strings.app.avatarLabel(a)}
                  onClick={() => setAvatar(a)}
                  className={`touch-target rounded-2xl text-3xl ${a === avatar ? 'bg-accent/30 ring-2 ring-[color:var(--accent)]' : 'bg-surface-2'}`}
                >
                  {a}
                </button>
              ))}
            </div>
          </fieldset>
          <button type="submit" className="touch-target rounded-2xl bg-accent px-6 py-3 text-xl font-extrabold text-accent-ink">
            {strings.welcome.create}
          </button>
          <button type="button" className="touch-target rounded-2xl border border-line px-4 py-3 font-bold" onClick={() => create(true)}>
            {strings.welcome.guest}
          </button>
          <p className="text-sm text-ink-muted">{strings.welcome.guestExplain}</p>
        </form>
      )}
      {step === 'start' && envelope && (
        <section className="glass flex w-full flex-col gap-3 p-5 text-start" aria-labelledby="start-title">
          <div className="flex items-center gap-3">
            <Kifli stage={1} pose="curious" size={64} />
            <h2 id="start-title" className="text-2xl font-extrabold">
              {txt(strings.welcome.howToStart, niqqud)}
            </h2>
          </div>
          {(
            [
              ['learn_together', strings.welcome.startLearnTogether, strings.welcome.startLearnTogetherHint],
              ['know_some', strings.welcome.startKnowSome, strings.welcome.startKnowSomeHint],
              ['choose', strings.welcome.startChoose, strings.welcome.startChooseHint],
              ['intro', strings.welcome.startIntro, strings.welcome.startIntroHint],
            ] as const
          ).map(([track, label, hint]) => (
            <button
              key={track}
              type="button"
              className="touch-target flex flex-col rounded-2xl border border-line bg-surface-2 px-4 py-3 text-start"
              onClick={() => {
                setPicked([]);
                if (track === 'know_some') setStep('pickKnown');
                else if (track === 'choose') setStep('pickChoose');
                else chooseStart(track);
              }}
            >
              <span className="text-xl font-extrabold">{txt(label, niqqud)}</span>
              <span className="text-base text-ink-muted">{hint}</span>
            </button>
          ))}
        </section>
      )}

      {(step === 'pickKnown' || step === 'pickChoose') && (
        <section className="glass flex w-full flex-col gap-4 p-5 text-start" aria-labelledby="pick-title">
          <h2 id="pick-title" className="text-2xl font-extrabold">
            {step === 'pickKnown' ? strings.welcome.pickKnown : strings.welcome.pickMultipliers}
          </h2>
          <MultiplierPicker value={picked} onChange={setPicked} label={step === 'pickKnown' ? strings.welcome.pickKnown : strings.welcome.pickMultipliers} />
          <Button variant="primary" disabled={!picked.length} onClick={() => chooseStart(step === 'pickKnown' ? 'know_some' : 'choose', picked)}>
            {strings.welcome.confirm}
          </Button>
          <Button variant="ghost" onClick={() => setStep('start')}>
            {txt(strings.app.back, niqqud)}
          </Button>
        </section>
      )}

      <p className="text-sm text-ink-muted">{strings.storage.privacy}</p>
    </main>
  );
}
