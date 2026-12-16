import { useEffect, useId, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useApp } from '../app/appContext';
import { navigate } from '../app/router';
import { gatePassed } from '../app/parentGateState';
import { strings } from '../content/strings';
import { config } from '../domain/config';
import { toLocalDate } from '../domain/clock';
import { exportProfile, parseBackup, type ImportResult } from '../data/backup';
import { createDefaultProfile, createPairRecords } from '../data/defaults';
import type { Preferences } from '../domain/types';
import { speech } from '../services/speechService';
import { Button } from '../ui/Button';
import { Dialog } from '../ui/Dialog';
import { MultiplierPicker } from '../ui/MultiplierPicker';

function Toggle({ label, checked, onChange, note }: { label: string; checked: boolean; onChange(v: boolean): void; note?: string }) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between gap-3">
        <span id={id} className="text-lg">
          {label}
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={checked}
          aria-labelledby={id}
          onClick={() => onChange(!checked)}
          className={`touch-target min-w-20 rounded-full px-3 font-bold ${checked ? 'bg-accent text-accent-ink' : 'border border-line bg-surface-2'}`}
        >
          {checked ? strings.settings.on : strings.settings.off}
        </button>
      </div>
      {note && <p className="text-sm text-ink-muted">{note}</p>}
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <section className="glass flex flex-col gap-3 p-4" aria-labelledby={id}>
      <h2 id={id} className="text-xl font-extrabold">
        {title}
      </h2>
      {children}
    </section>
  );
}

/** הגדרות ואזור הורים בסיסי – מאחורי שער ההורים */
export function SettingsScreen() {
  const { envelope, update, clock, repo, selectProfile, refresh } = useApp();
  const allowed = gatePassed(clock.now());
  useEffect(() => {
    if (!allowed) navigate('parent', { next: 'settings' }, { replace: true });
  }, [allowed]);
  const speechAvailable = useSyncExternalStore(
    (l) => speech.subscribe(l),
    () => speech.available,
  );
  const [confirm, setConfirm] = useState<null | { kind: 'delete' | 'reset'; id: string; nick: string; step: 1 | 2 }>(null);
  const [importRes, setImportRes] = useState<ImportResult | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  if (!allowed || !envelope) return null;
  const p = envelope.profile;
  const prefs = p.preferences;
  const T = strings.settings;
  const setPref = <K extends keyof Preferences>(k: K, v: Preferences[K]) =>
    update((e) => {
      e.profile.preferences[k] = v;
    });
  const profiles = repo.listProfiles();
  const vibrationSupported = typeof navigator !== 'undefined' && 'vibrate' in navigator;

  const doExport = () => {
    const now = clock.now();
    const { fileName, json } = exportProfile(envelope, now);
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
    update((e) => {
      e.profile.storage.lastBackupDate = toLocalDate(now);
    });
    setNote(T.exportDone);
  };

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    if (f.size > config.importMaxBytes) {
      setImportRes({ ok: false, error: 'too_large', details: [] });
      return;
    }
    setImportRes(parseBackup(await f.text(), { now: clock.now() }));
  };

  const confirmAction = () => {
    if (!confirm) return;
    if (confirm.step === 1) {
      setConfirm({ ...confirm, step: 2 });
      return;
    }
    if (confirm.kind === 'delete') {
      repo.remove(confirm.id);
      setConfirm(null);
      if (confirm.id === p.profileId) {
        selectProfile(null);
        navigate('welcome');
      } else {
        refresh();
        setNote(T.deleted);
      }
      return;
    }
    // איפוס: אותו מזהה, כינוי, דמות והגדרות – כל ההתקדמות מתאפסת
    repo.update(confirm.id, (e) => {
      const fresh = createDefaultProfile({ profileId: e.profile.profileId, nickname: e.profile.nickname, avatar: e.profile.avatar, isGuest: e.profile.isGuest, now: clock.now() });
      fresh.preferences = e.profile.preferences;
      fresh.onboardingDone = true;
      fresh.storage = e.profile.storage;
      e.profile = fresh;
      e.pairs = createPairRecords();
    });
    refresh();
    setConfirm(null);
    setNote(T.resetDone);
  };

  return (
    <main id="main" tabIndex={-1} className="safe-area relative z-10 mx-auto flex min-h-dvh w-full max-w-2xl flex-col gap-4 outline-none">
      <header className="flex items-center gap-2">
        <h1 className="flex-1 text-3xl font-extrabold">{T.title}</h1>
        <Button variant="secondary" onClick={() => navigate('parent-area')} data-testid="settings-parent-area">
          {T.parentArea}
        </Button>
        <Button variant="ghost" onClick={() => navigate('home')}>
          {strings.app.home.t}
        </Button>
      </header>
      {note && (
        <p role="status" className="glass p-3 text-lg">
          {note}
        </p>
      )}

      <Section title={T.display}>
        <div className="flex gap-2" role="group" aria-label={T.display}>
          {(['dark', 'light'] as const).map((m) => (
            <Button key={m} aria-pressed={prefs.displayMode === m} variant={prefs.displayMode === m ? 'primary' : 'secondary'} onClick={() => setPref('displayMode', m)}>
              {m === 'dark' ? T.dark : T.light}
            </Button>
          ))}
        </div>
        <Toggle label={T.calm} checked={prefs.calm} onChange={(v) => setPref('calm', v)} />
        <Toggle label={T.reducedMotion} checked={prefs.reducedMotion} onChange={(v) => setPref('reducedMotion', v)} />
        <Toggle label={T.niqqud} checked={prefs.niqqud} onChange={(v) => setPref('niqqud', v)} />
      </Section>

      <Section title={T.sound}>
        <Toggle label={T.effects} checked={prefs.effects} onChange={(v) => setPref('effects', v)} />
        <Toggle label={T.errorSound} checked={prefs.errorSound} onChange={(v) => setPref('errorSound', v)} />
        <Toggle label={T.music} checked={prefs.music} onChange={(v) => setPref('music', v)} />
        {speechAvailable ? <Toggle label={T.speech} checked={prefs.speech} onChange={(v) => setPref('speech', v)} /> : <p className="text-base">{T.speechUnavailable}</p>}
        {vibrationSupported ? <Toggle label={T.vibration} checked={prefs.vibration} onChange={(v) => setPref('vibration', v)} /> : <p className="text-base text-ink-muted">{T.vibrationUnsupported}</p>}
      </Section>

      <Section title={T.learning}>
        <Toggle label={T.divisionTrack} checked={prefs.divisionTrack} onChange={(v) => setPref('divisionTrack', v)} />
        <p className="text-lg">{T.multipliers}</p>
        <MultiplierPicker value={prefs.selectedMultipliers} onChange={(v) => setPref('selectedMultipliers', v)} label={T.multipliers} />
        <Toggle label={T.retrieval} checked={prefs.retrievalChallengeEnabled} onChange={(v) => setPref('retrievalChallengeEnabled', v)} />
        {prefs.retrievalChallengeEnabled && (
          <div className="flex flex-wrap gap-2" role="group" aria-label={T.retrievalTarget}>
            <span className="w-full text-lg">{T.retrievalTarget}</span>
            {config.retrievalTargetOptionsSec.map((sec) => (
              <Button key={sec} aria-pressed={prefs.retrievalChallengeTargetMs === sec * 1000} variant={prefs.retrievalChallengeTargetMs === sec * 1000 ? 'primary' : 'secondary'} onClick={() => setPref('retrievalChallengeTargetMs', sec * 1000)}>
                {T.seconds(sec)}
              </Button>
            ))}
            <Button aria-pressed={prefs.retrievalChallengeTargetMs === null} variant={prefs.retrievalChallengeTargetMs === null ? 'primary' : 'secondary'} onClick={() => setPref('retrievalChallengeTargetMs', null)}>
              {T.retrievalNoTarget}
            </Button>
          </div>
        )}
        <Toggle label={T.stopSuggestion} checked={prefs.stopSuggestion} onChange={(v) => setPref('stopSuggestion', v)} />
        <Button onClick={() => navigate('calibrate', { next: 'home' })}>{T.learnAgain}</Button>
      </Section>

      <Section title={T.tickets}>
        <div className="math-ltr flex flex-wrap gap-2" role="group" aria-label={T.tickets}>
          {Array.from({ length: config.maxBreakTicketsPerDayRange[1] - config.maxBreakTicketsPerDayRange[0] + 1 }, (_, i) => i + config.maxBreakTicketsPerDayRange[0]).map((n) => (
            <Button key={n} className="num min-w-12" aria-pressed={prefs.maxBreakTicketsPerDay === n} variant={prefs.maxBreakTicketsPerDay === n ? 'primary' : 'secondary'} onClick={() => setPref('maxBreakTicketsPerDay', n)}>
              {n}
            </Button>
          ))}
        </div>
      </Section>

      <Section title={T.profiles}>
        <ul className="flex flex-col gap-2">
          {profiles.map((x) => (
            <li key={x.profileId} className="flex flex-wrap items-center gap-2 rounded-2xl border border-line p-2">
              <span className="flex-1 text-lg">
                <span aria-hidden="true">{x.avatar} </span>
                {x.nickname}
                {x.profileId === p.profileId && <span className="text-base text-ink-muted"> · {T.active}</span>}
              </span>
              <Button variant="ghost" onClick={() => setConfirm({ kind: 'reset', id: x.profileId, nick: x.nickname, step: 1 })}>
                {T.reset}
              </Button>
              <Button variant="danger" onClick={() => setConfirm({ kind: 'delete', id: x.profileId, nick: x.nickname, step: 1 })}>
                {T.deleteProfile}
              </Button>
            </li>
          ))}
        </ul>
      </Section>

      <Section title={T.backup}>
        <p>{T.lastBackup(p.storage.lastBackupDate)}</p>
        <Button variant="primary" onClick={doExport}>
          {T.exportNow}
        </Button>
        <label className="touch-target flex cursor-pointer items-center justify-center rounded-2xl border border-line bg-surface-2 px-4 py-3 font-bold focus-within:outline focus-within:outline-2">
          {T.importFile}
          <input ref={fileRef} type="file" accept="application/json,.json" className="sr-only" onChange={(e) => void onFile(e.target.files?.[0])} />
        </label>
        {importRes && !importRes.ok && (
          <p role="alert" className="font-bold">
            {T.importErrors[importRes.error]}
          </p>
        )}
        {importRes?.ok && (
          <div className="flex flex-col gap-2 rounded-2xl border border-line p-3">
            <p>{T.importPreview(importRes.preview.nickname, importRes.preview.totalXp, importRes.preview.stableCount)}</p>
            <div className="flex gap-2">
              <Button
                variant="primary"
                onClick={() => {
                  const r = repo.put(importRes.envelope);
                  setImportRes(null);
                  if (fileRef.current) fileRef.current.value = '';
                  if (r.ok) {
                    refresh();
                    setNote(T.imported);
                  } else setNote(strings.storage.saveFailed);
                }}
              >
                {T.importDo}
              </Button>
              <Button variant="ghost" onClick={() => setImportRes(null)}>
                {T.importCancel}
              </Button>
            </div>
          </div>
        )}
      </Section>

      <Section title={T.storage}>
        <p>{T.persisted(p.storage.persisted)}</p>
        <p>{T.storageNote}</p>
        <p className="font-bold">{T.privacy}</p>
      </Section>

      <Dialog open={confirm !== null} onClose={() => setConfirm(null)} title={confirm?.kind === 'delete' ? T.deleteProfile : T.reset}>
        {confirm && (
          <div className="flex flex-col gap-3">
            <p className="text-lg">{confirm.step === 1 ? (confirm.kind === 'delete' ? T.deleteConfirm1(confirm.nick) : T.resetConfirm1(confirm.nick)) : confirm.kind === 'delete' ? T.deleteConfirm2 : T.resetConfirm2}</p>
            <Button variant="danger" onClick={confirmAction}>
              {confirm.step === 1 ? T.yes : T.yesSure}
            </Button>
            <Button variant="ghost" autoFocus onClick={() => setConfirm(null)}>
              {T.cancel}
            </Button>
          </div>
        )}
      </Dialog>
    </main>
  );
}
