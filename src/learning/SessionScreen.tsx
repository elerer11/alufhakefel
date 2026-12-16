import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Pause, Volume2 } from 'lucide-react';
import { useApp } from '../app/appContext';
import { navigate, parseHash } from '../app/router';
import { runtimeCtx } from '../app/sessionFlow';
import { saveResult } from '../app/lastResult';
import { strings, txt } from '../content/strings';
import { KIFLI_LINES } from '../content/feedback';
import { config } from '../domain/config';
import { diagnoseAnswer, type Diagnosis } from '../domain/diagnosis';
import { generateMathDistractors } from '../domain/distractors';
import { expressionToSpeech } from '../domain/hebrew';
import { createRng } from '../domain/rng';
import type { Milestone } from '../domain/scoring';
import { answerQuestion, finishSession, insertAnchorQuestion, isAssessment, isTrainingMode, type AnswerEvents, type FinishEvents } from '../domain/sessionRuntime';
import { introLevelOf, introSuggestion, nextIntroQuestion, INTRO_LENGTH, type IntroAnswer } from '../domain/sessionService';
import type { AchievementId } from '../domain/achievements';
import type { ActiveSession, HelpKind, InputType, PairKey, ProfileEnvelope, SessionQuestion } from '../domain/types';
import { ActiveTimer } from '../services/activeTimer';
import { audio, vibrateSuccess } from '../services/audioService';
import { speech } from '../services/speechService';
import { Button } from '../ui/Button';
import { Dialog } from '../ui/Dialog';
import { Kifli } from '../ui/Kifli';
import { kifliLook } from '../ui/kifliLook';
import { Numpad } from '../ui/Numpad';
import { ProgressBar } from '../ui/ProgressBar';
import { EqualGroups, NumberLine } from '../ui/MathVisuals';
import { Countdown } from './Countdown';
import { AnswerBox, DiagnosisView, Expression, FullDrawing, LadderHelp, SolvedSteps } from './HelpViews';
import { expressionText, productOf } from './questionText';

const HELP_RANK: Record<HelpKind, number> = { none: 0, demo: 1, hint: 1, drawing: 2, reveal: 3 };
const maxHelp = (a: HelpKind, b: HelpKind): HelpKind => (HELP_RANK[b] > HELP_RANK[a] ? b : a);

interface Attempt {
  first: number | null;
  corrections: number[];
  help: HelpKind;
  helpBefore: boolean;
  revealed: boolean;
  ladder: 0 | 1 | 2 | 3;
  diag: Diagnosis | null;
  addedRow: boolean;
  timing: { ms: number; valid: boolean } | null;
}
const freshAttempt = (): Attempt => ({ first: null, corrections: [], help: 'none', helpBefore: false, revealed: false, ladder: 0, diag: null, addedRow: false, timing: null });

type Phase = 'countdown' | 'predemo' | 'question' | 'success' | 'review' | 'worked';

type Meta = {
  first?: Record<string, number>;
  intro?: IntroAnswer[];
  cel?: Milestone[];
  ach?: AchievementId[];
  countdown?: boolean;
  countdownDone?: boolean;
};
const metaOf = (s: ActiveSession) => s.meta as Meta;

function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** עטיפה: מחליפה מופע כשהסבב מתחלף או כשלוקחים אותו מלשונית אחרת */
export function SessionScreen() {
  const { envelope } = useApp();
  const [runKey, setRunKey] = useState(0);
  const s = envelope?.profile.activeSession ?? null;
  useEffect(() => {
    // אחרי סיום כבר עברנו לסיכום – לא דורסים את הניווט
    if (!s && parseHash(location.hash).name === 'session') navigate('home', {}, { replace: true });
  }, [s]);
  if (!envelope || !s) return null;
  return <SessionRun key={`${s.sessionId}:${runKey}`} onTakeOver={() => setRunKey((k) => k + 1)} />;
}

function SessionRun({ onTakeOver }: { onTakeOver(): void }) {
  const app = useApp();
  const { update, clock, repo, tabId, refresh } = app;
  const env = app.envelope!;
  const s = env.profile.activeSession!;
  const prefs = env.profile.preferences;
  const niqqud = prefs.niqqud;
  const pid = env.profile.profileId;
  const assessment = isAssessment(s.mode);
  const training = isTrainingMode(s.mode);
  const S = strings.session;

  const [qid, setQid] = useState<string | null>(() => s.questions[s.index]?.questionId ?? null);
  const [attempt, setAttempt] = useState<Attempt>(() => {
    const id = s.questions[s.index]?.questionId;
    const q = s.questions[s.index];
    const first = id ? metaOf(s).first?.[id] : undefined;
    if (first === undefined || !q) return freshAttempt();
    return { ...freshAttempt(), first, diag: q.kind === 'multiply' && first !== q.answer ? diagnoseAnswer(q.displayA, q.displayB, first) : null, timing: { ms: 0, valid: false } };
  });
  const [entry, setEntry] = useState(() => {
    const id = s.questions[s.index]?.questionId;
    const first = id ? metaOf(s).first?.[id] : undefined;
    return first === undefined ? '' : String(first);
  });
  const [wrongMarked, setWrongMarked] = useState(() => {
    const q = s.questions[s.index];
    const first = q ? metaOf(s).first?.[q.questionId] : undefined;
    return first !== undefined && q !== undefined && first !== q.answer;
  });
  const [phase, setPhase] = useState<Phase>(() => {
    const m = metaOf(s);
    if (m.countdown && !m.countdownDone && s.outcomes.length === 0) return 'countdown';
    const q = s.questions[s.index];
    return q?.showPreDemo && m.first?.[q.questionId] === undefined ? 'predemo' : 'question';
  });
  const [ev, setEv] = useState<AnswerEvents | null>(null);
  const [paused, setPaused] = useState(false);
  const [lockLost, setLockLost] = useState(() => !repo.acquireSessionLock(pid, tabId).ok);
  const [anchorNote, setAnchorNote] = useState(false);
  const [workedQ, setWorkedQ] = useState<SessionQuestion | null>(null);
  const [timer] = useState(() => new ActiveTimer());
  const boxRef = useRef<HTMLSpanElement>(null);
  const lockUntil = useRef(0);
  const [ready, setReady] = useState(true);
  const lockInput = useCallback(() => {
    lockUntil.current = performance.now() + config.minQuestionLockMs;
    setReady(false);
    window.setTimeout(() => setReady(true), config.minQuestionLockMs);
  }, []);
  const busy = useRef(false);
  const inputType = useRef<InputType>(env.profile.lastInputType ?? 'keyboard');
  const sRef = useRef(s);
  const envRef = useRef(env);
  useEffect(() => {
    sRef.current = s;
    envRef.current = env;
  });

  const q = useMemo(() => (qid ? (s.questions.find((x) => x.questionId === qid) ?? null) : null), [qid, s.questions]);
  const isChoice = q?.responseKind === 'choice';
  const stateOf = useCallback((k: PairKey) => env.pairs[k]!.masteryState, [env.pairs]);
  const speechAvailable = useSyncExternalStore(
    (l) => speech.subscribe(l),
    () => speech.available,
  );
  // הקראה – רק באימון (לא במבדק ולא בהיכרות)
  const canSpeak = speechAvailable && prefs.speech && isTrainingMode(s.mode);

  const choiceOptions = useMemo(() => {
    if (!q || q.responseKind !== 'choice') return [];
    return generateMathDistractors({ a: q.displayA, b: q.displayB, answer: q.answer, count: config.choiceOptions - 1 }, createRng(hashSeed(q.questionId))).options;
  }, [q]);

  /* ---------- שעון פעיל ---------- */
  // המדידה רצה רק כשהתרגיל גלוי והקלט פעיל, עד האישור הראשון
  const inputActive = phase === 'question' && !paused && !lockLost && attempt.first === null && attempt.ladder === 0;
  const inputActiveRef = useRef(inputActive);
  const startedFor = useRef<string | null>(null);
  useEffect(() => {
    inputActiveRef.current = inputActive;
    if (!inputActive) {
      timer.pause();
      return;
    }
    if (startedFor.current !== qid) {
      startedFor.current = qid;
      timer.start();
      // שאלה שכבר הוצגה לפני רענון – המדידה שלה לא תקפה
      if (sRef.current.currentRevealed) timer.invalidate();
      else update((e) => void (e.profile.activeSession && (e.profile.activeSession.currentRevealed = true)));
    } else timer.resume();
  }, [inputActive, qid, timer, update]);

  useEffect(() => {
    const onVis = () => {
      if (document.hidden) timer.pause();
      else if (inputActiveRef.current) timer.resume();
    };
    document.addEventListener('visibilitychange', onVis);
    const off = speech.onSpeaking((on) => {
      if (on) timer.pause();
      else if (inputActiveRef.current) timer.resume();
    });
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      off();
      speech.cancel();
    };
  }, [timer]);

  /* ---------- נעילת לשונית ---------- */
  useEffect(() => {
    const t = window.setInterval(() => {
      if (!repo.heartbeatSessionLock(pid, tabId)) setLockLost(true);
    }, config.tabLockHeartbeatMs);
    const release = () => repo.releaseSessionLock(pid, tabId);
    window.addEventListener('pagehide', release);
    return () => {
      window.clearInterval(t);
      window.removeEventListener('pagehide', release);
      release();
    };
  }, [repo, pid, tabId]);

  /* ---------- מיקוד ---------- */
  useEffect(() => {
    if (phase === 'question' && !isChoice) boxRef.current?.focus({ preventScroll: true });
  }, [phase, qid, isChoice]);

  /* ---------- סיום ---------- */
  const finish = useCallback(
    (completed: boolean) => {
      let fin: FinishEvents | null = null;
      let snapshot: ActiveSession | null = null;
      const r = update(
        (e) => {
          const cur = e.profile.activeSession;
          if (!cur) return;
          snapshot = structuredClone(cur);
          fin = finishSession(e, runtimeCtx(clock), { completed });
        },
        { eventId: `${s.sessionId}:finish` },
      );
      repo.releaseSessionLock(pid, tabId);
      const snap = snapshot as ActiveSession | null;
      const f = fin as FinishEvents | null;
      if (!r?.ok || !snap || !f) {
        navigate('home');
        return;
      }
      const m = metaOf(snap);
      const diagnoses = f.outcomes.flatMap((o) => {
        const qq = snap.questions.find((x) => x.questionId === o.questionId);
        if (!qq || qq.kind !== 'multiply' || o.skipped || o.firstAnswer === null || o.firstAnswer === qq.answer) return [];
        return [{ questionId: o.questionId, diagnosis: diagnoseAnswer(qq.displayA, qq.displayB, o.firstAnswer) }];
      });
      const reinforce = [
        ...new Set(
          f.outcomes
            .filter((o) => !o.independentCorrect)
            .map((o) => snap.questions.find((x) => x.questionId === o.questionId)?.pairKey)
            .filter((k): k is PairKey => !!k),
        ),
      ];
      saveResult({
        profileId: pid,
        sessionId: snap.sessionId,
        mode: snap.mode,
        finish: f,
        questions: snap.questions,
        celebrations: [...(m.cel ?? [])],
        achievements: [...(m.ach ?? []), ...f.achievements],
        diagnoses,
        introSuggestion: snap.mode === 'INTRO' ? introSuggestion(m.intro ?? []) : null,
        reinforce,
      });
      navigate(isAssessment(snap.mode) ? 'assessment-feedback' : 'summary');
    },
    [update, clock, repo, pid, tabId, s.sessionId],
  );

  // סבב שכל שאלותיו נענו (למשל רענון לפני הסיום) – מסיימים
  useEffect(() => {
    if (!qid && s.index >= s.questions.length) finish(true);
  }, [qid, s.index, s.questions.length, finish]);

  /* ---------- מעבר לשאלה הבאה ---------- */
  const goNext = useCallback(() => {
    const cur = sRef.current;
    if (cur.index >= cur.questions.length) {
      finish(true);
      return;
    }
    const next = cur.questions[cur.index]!;
    setQid(next.questionId);
    setAttempt(freshAttempt());
    setEntry('');
    setWrongMarked(false);
    setEv(null);
    lockInput();
    busy.current = false;
    setPhase(next.showPreDemo ? 'predemo' : 'question');
  }, [finish, lockInput]);

  const advance = useCallback(
    (events: AnswerEvents | null) => {
      if (events?.needsConfidenceBoost && q) {
        setWorkedQ(q);
        setPhase('worked');
        return;
      }
      setAnchorNote(false);
      goNext();
    },
    [goNext, q],
  );

  /* ---------- רישום תשובה ---------- */
  const record = useCallback(
    (a: Attempt, opts: { skipped?: boolean; notLearned?: boolean } = {}): AnswerEvents | null => {
      if (!q) return null;
      let out: AnswerEvents | null = null;
      const timing = a.timing ?? timer.stop();
      const r = update(
        (e: ProfileEnvelope) => {
          const cur = e.profile.activeSession;
          if (!cur) return;
          const ctx = runtimeCtx(clock);
          const res = answerQuestion(
            e,
            {
              questionId: q.questionId,
              firstAnswer: opts.skipped ? null : a.first,
              correctedAnswers: a.corrections,
              help: a.help,
              helpBeforeAttempt: a.helpBefore,
              skipped: !!opts.skipped,
              revealed: a.revealed,
              activeMs: timing.ms,
              timingValid: timing.valid && a.help === 'none' && !a.helpBefore,
              inputType: inputType.current,
            },
            ctx,
          );
          out = res;
          const m = metaOf(cur);
          if (res.celebrations.length) m.cel = [...(m.cel ?? []), ...res.celebrations];
          if (res.achievements.length) m.ach = [...(m.ach ?? []), ...res.achievements];
          e.profile.lastInputType = inputType.current;
          if (cur.mode === 'INTRO') {
            const hist = [...(m.intro ?? []), { level: introLevelOf(q), correct: !opts.skipped && a.first === q.answer, notLearned: !!opts.notLearned }];
            m.intro = hist;
            if (cur.questions.length < INTRO_LENGTH) cur.questions.push(nextIntroQuestion(hist, ctx.rng));
          }
        },
        { eventId: `${s.sessionId}:${q.questionId}` },
      );
      if (!r?.ok) {
        busy.current = false;
        return null;
      }
      if (r.envelope.profile.activeSession) sRef.current = r.envelope.profile.activeSession;
      if (r.duplicate) {
        // כבר נרשם (למשל בלשונית אחרת) – ממשיכים הלאה
        queueMicrotask(goNext);
        return null;
      }
      return out;
    },
    [q, timer, update, clock, s.sessionId, goNext],
  );

  /* ---------- קלט ---------- */
  const typeDigit = useCallback(
    (d: number, src: InputType) => {
      if (performance.now() < lockUntil.current || phase !== 'question' || busy.current) return;
      inputType.current = src;
      if (wrongMarked) {
        setWrongMarked(false);
        setEntry(String(d));
        return;
      }
      setEntry((v) => (v === '0' ? String(d) : v.length >= config.answerMaxDigits ? v : v + String(d)));
    },
    [phase, wrongMarked],
  );
  const backspace = useCallback(() => {
    if (phase !== 'question') return;
    setWrongMarked(false);
    setEntry((v) => v.slice(0, -1));
  }, [phase]);
  const clear = useCallback(() => {
    if (phase !== 'question') return;
    setWrongMarked(false);
    setEntry('');
  }, [phase]);

  const submitValue = useCallback(
    (v: number) => {
      if (!q || busy.current || performance.now() < lockUntil.current || phase !== 'question') return;
      busy.current = true;
      // מבדק / היכרות: עונים פעם אחת, בלי לחשוף נכונות
      if (!training) {
        const a = { ...attempt, first: v };
        const res = record(a);
        if (res) advance(null);
        return;
      }
      if (attempt.first === null) {
        const timing = timer.stop();
        const a: Attempt = { ...attempt, first: v, timing };
        // התשובה הראשונה נשמרת מיד – רענון לא יהפוך אותה לניסיון ראשון חדש
        update((e) => {
          const cur = e.profile.activeSession;
          if (!cur) return;
          const m = metaOf(cur);
          m.first = { ...(m.first ?? {}), [q.questionId]: v };
          e.profile.lastInputType = inputType.current;
        });
        if (v === q.answer) {
          setAttempt(a);
          const res = record(a);
          if (!res) return;
          setEv(res);
          const solo = a.help === 'none' && !a.helpBefore;
          if (prefs.effects) audio.play(res.withinTarget ? 'fluent' : solo ? 'correct' : 'pop');
          vibrateSuccess(prefs.vibration);
          setPhase(solo && !res.goldChain ? 'success' : 'review');
          return;
        }
        // טעות: התשובה נשארת, מסומנת להחלפה, ומוצג הסבר שמתאים לה
        if (prefs.errorSound) audio.play('error');
        setAttempt({ ...a, diag: q.kind === 'multiply' ? diagnoseAnswer(q.displayA, q.displayB, v) : null });
        setWrongMarked(true);
        busy.current = false;
        return;
      }
      // תיקון
      const a: Attempt = { ...attempt, corrections: [...attempt.corrections, v] };
      if (v === q.answer) {
        setAttempt(a);
        const res = record(a);
        if (!res) return;
        setEv(res);
        if (prefs.effects) audio.play('pop');
        setPhase('review');
        return;
      }
      setAttempt(a);
      setWrongMarked(true);
      busy.current = false;
    },
    [q, phase, training, attempt, record, advance, timer, update, prefs.effects, prefs.errorSound, prefs.vibration],
  );

  // הצלחה ראשונה: סימון שקט של כ־420ms, ואז מעבר אוטומטי (אפשר גם ידנית)
  useEffect(() => {
    if (phase !== 'success') return;
    const t = window.setTimeout(() => advance(ev), config.correctFeedbackMs);
    return () => window.clearTimeout(t);
  }, [phase, advance, ev]);

  const submit = useCallback(() => {
    if (!entry) return;
    submitValue(Number(entry));
  }, [entry, submitValue]);

  const openHelp = (level: 1 | 2 | 3) => {
    if (!q) return;
    timer.pause();
    setAttempt((a) => ({
      ...a,
      ladder: Math.max(a.ladder, level) as Attempt['ladder'],
      help: maxHelp(a.help, level === 1 ? 'hint' : level === 2 ? 'drawing' : 'reveal'),
      revealed: a.revealed || level === 3,
      helpBefore: a.helpBefore || a.first === null,
    }));
  };

  const skip = (notLearned = false) => {
    if (!q || busy.current) return;
    busy.current = true;
    const res = record(attempt, { skipped: true, notLearned });
    if (res) advance(null);
  };

  /** אחרי חשיפת הפתרון: ״הבנתי, נמשיך!״ רושם את השאלה (לא כהצלחה עצמאית) */
  const finishRevealed = () => {
    if (!q || busy.current) return;
    busy.current = true;
    const a = { ...attempt, revealed: true, help: 'reveal' as HelpKind };
    const res = record(a);
    if (!res) return;
    setEv(res);
    advance(res);
  };

  /* ---------- מקלדת פיזית ---------- */
  const keyHandler = useRef<(e: KeyboardEvent) => void>(() => {});
  useEffect(() => {
    keyHandler.current = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (document.querySelector('dialog[open]')) return;
      const t = e.target as HTMLElement | null;
      const onControl = !!t?.closest('button, a, input, select, textarea, summary');
      if (e.key === 'Escape') {
        e.preventDefault();
        setPaused(true);
        return;
      }
      if (phase !== 'question' || isChoice) return;
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        // הקלדה מחזירה את המיקוד לתיבת התשובה, כדי ש־Enter יאשר ולא ילחץ על כפתור עזרה
        if (onControl) boxRef.current?.focus({ preventScroll: true });
        typeDigit(Number(e.key), 'keyboard');
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        backspace();
      } else if (e.key === 'Delete') {
        e.preventDefault();
        clear();
      } else if (e.key === 'Enter' && !onControl) {
        e.preventDefault();
        submit();
      }
    };
  });
  useEffect(() => {
    const h = (e: KeyboardEvent) => keyHandler.current(e);
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);

  /* ---------- תצוגה ---------- */
  const position = Math.min(s.index + (phase === 'question' || phase === 'predemo' || phase === 'countdown' ? 1 : 0), s.questions.length);
  const total = s.mode === 'INTRO' ? INTRO_LENGTH : s.questions.length;
  const shownIndex = q ? s.questions.findIndex((x) => x.questionId === q.questionId) + 1 : position;
  const lineIdx = (s.outcomes.length + (q?.displayA ?? 0)) % 4;
  const chain = ev?.goldChain ? s.outcomes.slice(-config.goldChainAfter) : [];

  const header = (
    <header className="glass flex items-center gap-3 px-3 py-2">
      <div className="min-w-0 flex-1">
        <p className="truncate text-base font-bold">
          {strings.modes[s.mode]}
          {training && <span className="font-normal text-ink-muted"> · {S.trainingNumber(env.profile.sessionsCompleted + 1)}</span>}
        </p>
        <div className="flex items-center gap-2">
          <span className="num text-sm">
            <span className="sr-only">{strings.app.questionOf(shownIndex, total)}</span>
            <span aria-hidden="true">{S.position(shownIndex, total)}</span>
          </span>
          <div className="flex-1">
            <ProgressBar value={s.outcomes.length} max={total} label={strings.app.progressOf(s.outcomes.length, total)} color={assessment ? 'var(--violet)' : 'var(--accent)'} />
          </div>
        </div>
      </div>
      {training && <Kifli {...kifliLook(env.profile)} pose={phase === 'success' || phase === 'review' ? 'happy' : wrongMarked ? 'pointing' : attempt.help !== 'none' || attempt.ladder > 0 ? 'thinking' : 'curious'} size={44} />}
      <button type="button" className="touch-target flex items-center gap-1 rounded-2xl border border-line px-3 font-bold" onClick={() => setPaused(true)} aria-label={S.pause}>
        <Pause aria-hidden="true" size={22} />
        <span className="hidden sm:inline">{S.pause}</span>
      </button>
    </header>
  );

  let body: React.ReactNode;
  if (phase === 'countdown') {
    body = (
      <Countdown
        onDone={() => {
          update((e) => {
            const cur = e.profile.activeSession;
            if (cur) metaOf(cur).countdownDone = true;
          });
          lockInput();
          setPhase('question');
        }}
      />
    );
  } else if (!q) {
    body = null;
  } else if (phase === 'predemo') {
    body = (
      <section className="glass flex flex-col items-center gap-4 p-4 text-center" aria-labelledby="predemo-title">
        <h2 id="predemo-title" className="text-2xl font-extrabold">
          {S.preDemoTitle}
        </h2>
        <FullDrawing q={q} />
        <p className="text-xl">{strings.help.repeated(q.displayA, q.displayB)}</p>
        <p className="num math-ltr text-3xl font-extrabold">{`${q.displayA} × ${q.displayB} = ${productOf(q)}`}</p>
        <Button
          variant="primary"
          autoFocus
          onClick={() => {
            setAttempt((a) => ({ ...a, help: 'demo', helpBefore: true }));
            lockInput();
            setPhase('question');
          }}
        >
          {S.preDemoGo}
        </Button>
      </section>
    );
  } else if (phase === 'worked' && workedQ) {
    body = (
      <section className="glass flex flex-col items-center gap-4 p-4 text-center" aria-labelledby="worked-title">
        <Kifli {...kifliLook(env.profile)} pose="pointing" size={72} />
        <h2 id="worked-title" className="text-2xl font-extrabold">
          {S.workedExampleTitle}
        </h2>
        <FullDrawing q={workedQ} />
        <SolvedSteps q={workedQ} stateOf={stateOf} />
        <Button
          variant="primary"
          autoFocus
          onClick={() => {
            let inserted = false;
            const r = update((e) => {
              inserted = insertAnchorQuestion(e, createRng(hashSeed(workedQ.questionId))) !== null;
            });
            if (r?.ok && r.envelope.profile.activeSession) sRef.current = r.envelope.profile.activeSession;
            setAnchorNote(inserted);
            setWorkedQ(null);
            goNext();
          }}
        >
          {txt(S.gotIt, niqqud)}
        </Button>
      </section>
    );
  } else {
    const solved = phase === 'success' || phase === 'review';
    const box = <AnswerBox entry={solved ? String(q.answer) : entry} wrongMarked={wrongMarked} boxRef={boxRef} solved={solved} />;
    body = (
      <>
        <section className="glass flex flex-col items-center gap-3 p-4 text-center" aria-label={S.question} data-testid="question-card" data-qid={q.questionId} data-phase={phase} data-ready={ready}>
          {anchorNote && phase === 'question' && <p className="text-lg text-ink-muted">{S.anchorNote}</p>}
          {q.representation === 'groups' && <EqualGroups groups={q.displayA} perGroup={q.displayB} label={strings.help.groupsOf(q.displayA, q.displayB)} />}
          {q.representation === 'array' && <FullDrawing q={q} />}
          {q.representation === 'number_line' && <NumberLine jumps={q.displayA} size={q.displayB} label={strings.help.jumpsOf(q.displayA, q.displayB)} />}
          <Expression q={q} box={box} />
          {phase === 'success' && (
            <p className="text-2xl font-extrabold text-[color:var(--emerald)]" role="status">
              <span aria-hidden="true">✓ </span>
              {S.correctShort} {ev?.points ? <span className="num">{S.points(ev.points)}</span> : null}
            </p>
          )}
          {wrongMarked && phase === 'question' && <p className="text-lg font-bold">{S.tryAgainEdit}</p>}
          {!isChoice && phase === 'question' && (
            <button type="button" className="touch-target rounded-2xl border-2 border-[color:var(--amber)] px-4 font-bold" onPointerDown={(e) => e.preventDefault()} onClick={clear} data-numpad>
              {txt(S.clear, niqqud)}
            </button>
          )}
        </section>

        {phase === 'question' && isChoice && (
          <div className="math-ltr grid grid-cols-2 gap-3" role="group" aria-label={S.choiceLabel}>
            {choiceOptions.map((o) => (
              <Button key={o} variant="secondary" className="num h-16 text-3xl" onClick={() => submitValue(o)}>
                {o}
              </Button>
            ))}
          </div>
        )}

        {training && phase === 'question' && attempt.first !== null && (
          <section className="glass flex flex-col gap-3 p-4" aria-live="polite">
            <p className="text-lg font-bold">{txt(KIFLI_LINES.error[lineIdx]!, niqqud)}</p>
            <DiagnosisView q={q} diag={attempt.diag} addedRow={attempt.addedRow} onAddRow={() => setAttempt((a) => ({ ...a, addedRow: true, help: maxHelp(a.help, 'drawing') }))} />
            {attempt.ladder < 3 && (
              <Button variant="ghost" onClick={() => openHelp(3)}>
                {strings.help.revealAnswer}
              </Button>
            )}
          </section>
        )}

        {training && phase === 'question' && attempt.ladder > 0 && (
          <section className="glass flex flex-col gap-3 p-4" aria-live="polite" aria-label={attempt.ladder === 1 ? strings.help.hintTitle : attempt.ladder === 2 ? strings.help.drawingTitle : strings.help.stepsTitle}>
            <LadderHelp q={q} level={attempt.ladder as 1 | 2 | 3} stateOf={stateOf} />
            {attempt.ladder === 3 && (
              <>
                <p className="text-lg">{strings.help.similarTry}</p>
                <Button variant="primary" autoFocus onClick={finishRevealed}>
                  {txt(S.gotIt, niqqud)}
                </Button>
              </>
            )}
          </section>
        )}

        {phase === 'review' && (
          <section className="glass flex flex-col items-center gap-3 p-4 text-center" aria-live="polite">
            {chain.length > 0 && (
              <div className="flex flex-col items-center gap-2">
                <p className="text-2xl font-extrabold text-glow-amber">{S.goldChain}</p>
                <ul className="math-ltr flex flex-wrap justify-center gap-2" aria-label={S.solvedChain}>
                  {chain.map((o) => {
                    const qq = s.questions.find((x) => x.questionId === o.questionId);
                    return qq ? (
                      <li key={o.questionId} className="num rounded-full border-2 border-[color:var(--amber)] px-3 py-1 font-bold box-glow-amber">
                        {expressionText(qq, qq.answer)}
                      </li>
                    ) : null;
                  })}
                </ul>
              </div>
            )}
            {chain.length === 0 && <p className="text-lg font-bold">{txt((attempt.help === 'drawing' ? KIFLI_LINES.afterDrawing : attempt.help === 'hint' || attempt.helpBefore ? KIFLI_LINES.afterHelp : KIFLI_LINES.corrected)[lineIdx]!, niqqud)}</p>}
            {ev?.points ? <p className="num text-lg">{S.points(ev.points)}</p> : null}
            {ev?.recallDeferred && <p className="text-base text-ink-muted">{S.lastQuestionDeferred}</p>}
            <Button variant="primary" autoFocus onClick={() => advance(ev)}>
              {chain.length ? S.next : txt(S.gotIt, niqqud)}
            </Button>
          </section>
        )}
        {phase === 'success' && (
          <Button variant="ghost" className="self-center" onClick={() => advance(ev)}>
            {S.next}
          </Button>
        )}

        {phase === 'question' && (
          <div className="flex flex-wrap justify-center gap-2">
            {training && attempt.ladder < 3 && (
              <>
                <Button variant="ghost" onClick={() => openHelp(1)} aria-pressed={attempt.ladder >= 1}>
                  {txt(S.hint, niqqud)}
                </Button>
                <Button variant="ghost" onClick={() => openHelp(2)} aria-pressed={attempt.ladder >= 2}>
                  {txt(S.drawing, niqqud)}
                </Button>
                <Button variant="ghost" onClick={() => openHelp(Math.min(3, attempt.ladder + 1) as 1 | 2 | 3)}>
                  {txt(S.unsure, niqqud)}
                </Button>
              </>
            )}
            {assessment && (
              <Button variant="ghost" onClick={() => skip()}>
                {txt(S.skipAssessment, niqqud)}
              </Button>
            )}
            {s.mode === 'INTRO' && (
              <Button variant="ghost" onClick={() => skip(true)}>
                {txt(S.notLearnedYet, niqqud)}
              </Button>
            )}
            {canSpeak && (
              <Button
                variant="ghost"
                aria-label={S.speakQuestion}
                onClick={() => {
                  timer.pause();
                  speech.speak(q.kind === 'divide' ? expressionToSpeech(productOf(q), '÷', q.displayA, null) : expressionToSpeech(q.displayA, '×', q.displayB, null));
                }}
              >
                <Volume2 aria-hidden="true" />
              </Button>
            )}
          </div>
        )}

        {phase === 'question' && !isChoice && (
          <Numpad
            niqqud={niqqud}
            onDigit={(d) => typeDigit(d, 'numpad')}
            onBackspace={backspace}
            onSubmit={() => {
              inputType.current = 'numpad';
              submit();
            }}
            submitDisabled={!entry || wrongMarked}
          />
        )}
      </>
    );
  }

  return (
    <main id="main" tabIndex={-1} className="safe-area relative z-10 mx-auto flex min-h-dvh w-full max-w-2xl flex-col gap-3 outline-none">
      {header}
      {body}
      <Dialog open={paused} onClose={() => setPaused(false)} title={S.paused}>
        <div className="flex flex-col gap-3">
          <Button variant="primary" autoFocus onClick={() => setPaused(false)}>
            {txt(S.continue, niqqud)}
          </Button>
          <Button
            onClick={() => {
              speech.cancel();
              setPaused(false);
              navigate('home');
            }}
          >
            {txt(S.saveExit, niqqud)}
          </Button>
          <Button
            variant="danger"
            onClick={() => {
              setPaused(false);
              finish(false);
            }}
          >
            {txt(S.endIncomplete, niqqud)}
          </Button>
          <p className="text-base text-ink-muted">{S.endIncompleteNote}</p>
        </div>
      </Dialog>
      <Dialog open={lockLost} onClose={() => navigate('home')} title={S.otherTab}>
        <p className="mb-3 text-lg">{S.lockLost}</p>
        <div className="flex flex-col gap-3">
          <Button
            variant="primary"
            onClick={() => {
              repo.takeOverSessionLock(pid, tabId);
              refresh();
              setLockLost(false);
              onTakeOver();
            }}
          >
            {S.takeOver}
          </Button>
          <Button onClick={() => navigate('home')}>{txt(strings.app.home, niqqud)}</Button>
        </div>
      </Dialog>
    </main>
  );
}
