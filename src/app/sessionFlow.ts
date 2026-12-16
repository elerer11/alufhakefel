import type { AppState } from './appContext';
import { navigate } from './router';
import { ACHIEVEMENT_TITLES } from '../content/feedback';
import { toLocalDate, type Clock } from '../domain/clock';
import { createRng } from '../domain/rng';
import { finishSession, startSession, type RuntimeCtx } from '../domain/sessionRuntime';
import { buildSession, type BuildOptions, type BuiltSession } from '../domain/sessionService';
import type { ProfileEnvelope, SessionMode } from '../domain/types';

export function runtimeCtx(clock: Clock): RuntimeCtx {
  const now = clock.now();
  return { now, today: toLocalDate(now), rng: createRng(), achievementTitle: (id) => ACHIEVEMENT_TITLES[id] };
}

export function buildFor(env: ProfileEnvelope, mode: SessionMode, opts: BuildOptions, clock: Clock): BuiltSession {
  return buildSession(mode, { profile: env.profile, pairs: env.pairs, today: toLocalDate(clock.now()), rng: createRng() }, opts);
}

/** במבדקים ובאתגרים – ספירה 3, 2, 1 שאפשר לדלג עליה. באימון רגיל אין ספירה (סעיף 5). */
export const COUNTDOWN_MODES: ReadonlySet<SessionMode> = new Set<SessionMode>(['ASSESSMENT_FULL', 'ASSESSMENT_PARTIAL', 'GRADED_CHALLENGE', 'RETRIEVAL_CHALLENGE']);

/**
 * מתחיל סבב שנבנה. אם יש סבב שמור, הוא מסתיים כחלקי (התשובות שנרשמו נשמרות).
 * מחזיר false אם לא נשמר.
 */
export function beginBuilt(app: Pick<AppState, 'update' | 'clock'>, built: BuiltSession, meta: Record<string, unknown> = {}, to: { name: string; params?: Record<string, string> } = { name: 'session' }): boolean {
  if (built.issue || !built.questions.length) return false;
  const r = app.update((env) => {
    const ctx = runtimeCtx(app.clock);
    if (env.profile.activeSession) finishSession(env, ctx, { completed: false });
    const s = startSession(env, built, ctx);
    Object.assign(s.meta, { countdown: COUNTDOWN_MODES.has(built.mode) }, meta);
  });
  if (r?.ok) navigate(to.name, to.params ?? {});
  return !!r?.ok;
}

/**
 * ״עוד סיבוב אחרי אימון קצר (5 שאלות)״ (סעיף 8.5): כשיש אימון פתוח – ממשיכים אותו (לא מוחקים אותו);
 * אחרת מתחילים אימון קצר. אם אי אפשר לבנות אימון קצר – חוזרים לבית, שם מוסבר למה.
 */
export function startShortTraining(app: Pick<AppState, 'update' | 'clock' | 'envelope'>): void {
  const env = app.envelope;
  if (!env) return;
  if (env.profile.activeSession) {
    navigate('session');
    return;
  }
  if (!beginBuilt(app, buildFor(env, 'SHORT', {}, app.clock))) navigate('home');
}
