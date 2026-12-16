import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { AppContext, type AppState, type Notice } from './appContext';
import { createClock } from '../domain/clock';
import type { ProfileEnvelope } from '../domain/types';
import { createProfileRepository } from '../data/profileRepository';
import { createLocalStorageAdapter, createMemoryStorage } from '../data/storageAdapter';
import { audio } from '../services/audioService';
import { speech } from '../services/speechService';

/**
 * מזהה לשונית: נשמר ב־sessionStorage (פר־לשונית, שורד רענון), כך שרענון לא נראה כ״לשונית אחרת״
 * שמחזיקה את הסבב. אם sessionStorage חסום – מזהה חדש לכל טעינה.
 */
function stableTabId(): string {
  const key = 'aluf_hakefel_tab_id';
  try {
    const existing = sessionStorage.getItem(key);
    if (existing) return existing;
    const id = `tab_${crypto.randomUUID()}`;
    sessionStorage.setItem(key, id);
    return id;
  } catch {
    return `tab_${crypto.randomUUID()}`;
  }
}

function boot() {
  const clock = createClock();
  const ls = createLocalStorageAdapter();
  const repo = createProfileRepository(ls ?? createMemoryStorage(), clock, { persistent: ls !== null });
  const { issues, migration } = repo.init();
  return { clock, repo, issues, migration };
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [{ repo, clock, issues, migration }] = useState(boot);
  const [tabId] = useState(stableTabId);
  const [activeId, setActiveId] = useState<string | null>(() => repo.getIndex().activeProfileId);
  const [envelope, setEnvelope] = useState<ProfileEnvelope | null>(() => (activeId ? repo.load(activeId) : null));
  const [notices, setNotices] = useState<Notice[]>(() => {
    const out: Notice[] = [];
    if (!repo.persistent) out.push({ id: 'memory', kind: 'error', text: 'memoryOnly' });
    if (issues.some((i) => i.kind !== 'migration_warning')) out.push({ id: 'corrupt', kind: 'error', text: 'corrupt' });
    if (migration.migratedFromV2 > 0 || migration.importedLegacyProfile) out.push({ id: 'migrated', kind: 'info', text: 'migrated' });
    return out;
  });

  const pushNotice = useCallback((n: Omit<Notice, 'id'>) => {
    setNotices((prev) => (prev.some((p) => p.text === n.text) ? prev : [...prev, { ...n, id: `${Date.now()}_${prev.length}` }]));
  }, []);
  const dismissNotice = useCallback((id: string) => setNotices((prev) => prev.filter((n) => n.id !== id)), []);

  const refresh = useCallback(() => {
    const id = repo.getIndex().activeProfileId;
    setActiveId(id);
    setEnvelope(id ? repo.load(id) : null);
  }, [repo]);

  const selectProfile = useCallback(
    (profileId: string | null) => {
      repo.setActive(profileId);
      refresh();
    },
    [repo, refresh],
  );

  const update = useCallback(
    (mutate: (env: ProfileEnvelope) => void, opts?: { eventId?: string }) => {
      if (!activeId) return null;
      const r = repo.update(activeId, mutate, opts);
      if (r.ok) setEnvelope(r.envelope);
      else pushNotice({ kind: 'error', text: r.reason === 'quota' ? 'saveFailedQuota' : 'saveFailed' });
      return r;
    },
    [activeId, repo, pushNotice],
  );

  // שמע והקראה: ההקשר נפתח רק מתוך מחוות משתמש
  useEffect(() => {
    speech.init();
    const unlock = () => audio.unlock();
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);
  const p0 = envelope?.profile.preferences;
  useEffect(() => {
    if (p0) audio.setPrefs({ effects: p0.effects, errorSound: p0.errorSound, music: p0.music, calm: p0.calm });
  }, [p0?.effects, p0?.errorSound, p0?.music, p0?.calm, p0]);

  // סנכרון בין לשוניות: אירוע storage → קריאה מחדש
  useEffect(() => repo.subscribe(() => refresh()), [repo, refresh]);

  // ערכת נושא על <html>
  const prefs = envelope?.profile.preferences;
  const world = envelope?.profile.currentTheme ?? 'default_bootcamp';
  useEffect(() => {
    const el = document.documentElement;
    const mode = prefs?.displayMode ?? 'dark';
    el.classList.toggle('dark', mode === 'dark');
    el.classList.toggle('light', mode === 'light');
    el.classList.toggle('calm', !!prefs?.calm);
    el.classList.toggle('reduce-motion', !!prefs?.reducedMotion || window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    el.dataset.world = world;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', mode === 'light' ? '#f1f5f9' : '#020617');
  }, [prefs?.displayMode, prefs?.calm, prefs?.reducedMotion, world]);

  const value: AppState = { repo, clock, tabId, envelope, issues, migration, notices, dismissNotice, pushNotice, selectProfile, update, refresh };
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

