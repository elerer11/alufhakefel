import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play, SkipBack, SkipForward } from 'lucide-react';
import { useApp } from '../app/appContext';
import { navigate, type Route } from '../app/router';
import { strings, txt } from '../content/fullStrings';
import { ACHIEVEMENT_TITLES } from '../content/feedback';
import { toLocalDate } from '../domain/clock';
import { config } from '../domain/config';
import { recordVerifiedDecomposition, splitDecomposition } from '../domain/decompositions';
import { completeLesson, isLessonId, STATIONS, tensBridgePairs, type LessonId } from '../domain/lab';
import { createRng } from '../domain/rng';
import { Button } from '../ui/Button';
import { Kifli } from '../ui/Kifli';
import { reducedMotion } from '../ui/motion';
import { kifliLook } from '../ui/kifliLook';
import { LESSONS, type Frame, type PartSpec } from './lessons';
import { BuildWidget, ChoiceAnswer, DistributeWidget, JumpsWidget, NumberAnswer, RotateWidget, SplitWidget, VisualView, type Help } from './parts';

type Phase = 'example' | 'guided' | 'try' | 'done';


/** דוגמה מונפשת שאפשר לעצור: תמונה אחר תמונה. בתנועה מופחתת או במצב רגוע – מתחילה עצורה. */
function ExamplePlayer({ frames, still }: { frames: Frame[]; still: boolean }) {
  const L = strings.lesson;
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(!still);
  useEffect(() => {
    if (!playing) return;
    const t = window.setInterval(() => {
      setI((v) => {
        if (v >= frames.length - 1) {
          setPlaying(false);
          return v;
        }
        return v + 1;
      });
    }, config.lab.exampleFrameMs);
    return () => window.clearInterval(t);
  }, [playing, frames.length]);
  const f = frames[i]!;
  return (
    <div className="flex flex-col gap-3" data-testid="example">
      <p className="text-base text-ink-muted" aria-live="polite">
        {L.frame(i + 1, frames.length)}
      </p>
      <p className="text-xl font-bold" aria-live="polite">
        {f.caption}
      </p>
      <VisualView v={f.visual} />
      <div className="flex flex-wrap justify-center gap-2">
        <Button onClick={() => setI((v) => Math.max(0, v - 1))} disabled={i === 0} aria-label={L.prevFrame}>
          <SkipForward aria-hidden="true" />
        </Button>
        <Button onClick={() => setPlaying((p) => !p)} aria-label={playing ? L.pause : L.play} aria-pressed={playing} data-testid="example-play">
          {playing ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
        </Button>
        <Button onClick={() => setI((v) => Math.min(frames.length - 1, v + 1))} disabled={i >= frames.length - 1} aria-label={L.nextFrame} data-testid="next-frame">
          <SkipBack aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}

function Part({ spec, onDone, niqqud }: { spec: PartSpec; onDone(h: Help, extra?: { split?: number; choice?: string }): void; niqqud: boolean }) {
  switch (spec.k) {
    case 'number':
      return <NumberAnswer {...spec} onDone={(h) => onDone(h)} niqqud={niqqud} />;
    case 'choice':
      return <ChoiceAnswer {...spec} onDone={(h, c) => onDone(h, { choice: c })} niqqud={niqqud} />;
    case 'distribute':
      return <DistributeWidget {...spec} onDone={(h) => onDone(h)} niqqud={niqqud} />;
    case 'jumps':
      return <JumpsWidget {...spec} onDone={(h) => onDone(h)} niqqud={niqqud} />;
    case 'build':
      return <BuildWidget {...spec} onDone={(h) => onDone(h)} niqqud={niqqud} />;
    case 'rotate':
      return <RotateWidget {...spec} onDone={(h) => onDone(h)} niqqud={niqqud} />;
    case 'split':
      return <SplitWidget {...spec} onDone={(h, split) => onDone(h, { split })} niqqud={niqqud} />;
  }
}

/** תחנת מעבדה / שיעור אפס / הרחבה (סעיף 7) */
export function LessonScreen({ route }: { route: Route }) {
  const { envelope, update, clock } = useApp();
  const id = route.params.id ?? '';
  const valid = isLessonId(id);
  if (!envelope) return null;
  const niqqud = envelope.profile.preferences.niqqud;
  if (!valid) {
    return (
      <main id="main" tabIndex={-1} className="safe-area relative z-10 mx-auto flex min-h-dvh w-full max-w-2xl flex-col gap-4 outline-none">
        <p className="text-xl">{strings.lesson.unknown}</p>
        <Button onClick={() => navigate('lab')}>{txt(strings.lesson.backToLab, niqqud)}</Button>
      </main>
    );
  }
  return <Lesson key={id} id={id} niqqud={niqqud} update={update} now={() => clock.now()} />;
}

function Lesson({ id, niqqud, update, now }: { id: LessonId; niqqud: boolean; update: ReturnType<typeof useApp>['update']; now(): number }) {
  const { envelope } = useApp();
  const L = strings.lesson;
  const def = useMemo(() => LESSONS[id](), [id]);
  const p = envelope!.profile;
  const still = reducedMotion(p.preferences.calm, p.preferences.reducedMotion);
  const ctx = useMemo(() => ({ knownPairs: tensBridgePairs(envelope!.pairs) }), [envelope]);
  const unavailable = def.unavailable?.(ctx) ?? null;
  const phases: Phase[] = def.guided.length ? ['example', 'guided', 'try', 'done'] : ['example', 'try', 'done'];
  const [phase, setPhase] = useState<Phase>('example');
  const [exampleIdx, setExampleIdx] = useState(0);
  const [replay, setReplay] = useState(0);
  const [partIdx, setPartIdx] = useState(0);
  const [doneParts, setDoneParts] = useState<Record<string, boolean>>({});
  const [skipped, setSkipped] = useState(false);
  const [tryParts, setTryParts] = useState<PartSpec[] | null>(null);
  const [attemptKey, setAttemptKey] = useState(0);
  const [result, setResult] = useState<{ completed: boolean; nextReview: string | null } | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const parts = phase === 'guided' ? def.guided : phase === 'try' ? (tryParts ?? []) : [];
  const partKey = `${phase}:${partIdx}`;
  const partDone = !!doneParts[partKey];

  useEffect(() => {
    headingRef.current?.focus({ preventScroll: false });
  }, [phase, partIdx]);

  const enterPhase = useCallback(
    (ph: Phase) => {
      if (ph === 'try') setTryParts(def.tryIt(createRng(), ctx));
      setPhase(ph);
      setPartIdx(0);
      setAttemptKey((k) => k + 1);
    },
    [def, ctx],
  );

  const finish = useCallback(
    (sk: boolean) => {
      if (sk) {
        setResult({ completed: false, nextReview: null });
        setPhase('done');
        return;
      }
      let next: string | null = null;
      update((e) => {
        const entry = completeLesson(e.profile.labProgress, id, toLocalDate(now()), null);
        next = entry.nextReview;
      });
      setResult({ completed: true, nextReview: next });
      setPhase('done');
    },
    [id, now, update],
  );

  const onPartDone = (h: Help, extra?: { split?: number; choice?: string }) => {
    void h;
    const spec = parts[partIdx];
    setDoneParts((d) => ({ ...d, [partKey]: true }));
    if (spec?.k === 'split' && extra?.split !== undefined) {
      const d = splitDecomposition(spec.rows, spec.cols, extra.split);
      update((e) => {
        recordVerifiedDecomposition(e, d, { now: now(), achievementTitle: (a) => ACHIEVEMENT_TITLES[a] });
      });
    }
    if (spec?.k === 'choice' && spec.record && extra?.choice) {
      update((e) => {
        const cur = e.profile.labProgress[id];
        if (cur) cur.choice = extra.choice!;
        else e.profile.labProgress[id] = { completions: 0, lastDate: toLocalDate(now()), nextReview: null, reviewStep: 0, choice: extra.choice! };
      });
    }
  };

  const advance = () => {
    if (phase === 'example') {
      enterPhase(phases[1]!);
      return;
    }
    if (partIdx < parts.length - 1) {
      setPartIdx((i) => i + 1);
      return;
    }
    if (phase === 'guided') enterPhase('try');
    else if (phase === 'try') finish(skipped);
  };

  const back = () => {
    if (phase === 'example') {
      navigate('lab');
      return;
    }
    if (partIdx > 0) {
      setDoneParts((d) => ({ ...d, [`${phase}:${partIdx - 1}`]: false }));
      setPartIdx((i) => i - 1);
      setAttemptKey((k) => k + 1);
      return;
    }
    const prev = phases[phases.indexOf(phase) - 1]!;
    if (prev === 'example') setPhase('example');
    else enterPhase(prev);
  };

  const skip = () => {
    if (phase === 'try') setSkipped(true);
    setDoneParts((d) => ({ ...d, [partKey]: true }));
    if (partIdx < parts.length - 1) setPartIdx((i) => i + 1);
    else if (phase === 'guided') enterPhase('try');
    else finish(true);
  };

  const stationIdx = (STATIONS as readonly string[]).indexOf(id);
  const nextStation = stationIdx >= 0 && stationIdx < STATIONS.length - 1 ? STATIONS[stationIdx + 1]! : null;
  const phaseNum = phases.indexOf(phase) + 1;

  return (
    <main id="main" tabIndex={-1} className="safe-area relative z-10 mx-auto flex min-h-dvh w-full max-w-2xl flex-col gap-4 outline-none" data-testid="lesson" data-lesson={id} data-phase={phase}>
      <header className="flex items-center gap-3">
        <Kifli {...kifliLook(p)} pose={phase === 'done' ? 'happy' : phase === 'example' ? 'pointing' : 'curious'} size={56} />
        <div className="flex-1">
          <p className="text-base text-ink-muted">{stationIdx >= 0 ? strings.lab.stationNumber(stationIdx + 1) : txt(strings.lab.title, niqqud)}</p>
          <h1 className="text-2xl font-extrabold sm:text-3xl">{def.title}</h1>
        </div>
        <Button variant="ghost" onClick={() => navigate('lab')}>
          {txt(L.backToLab, niqqud)}
        </Button>
      </header>
      <p className="text-lg">{def.goal}</p>

      <nav aria-label={L.phaseOf(phaseNum, phases.length)} className="flex flex-wrap gap-2 text-base">
        {phases.map((ph, i) => (
          <span key={ph} className={`rounded-full border px-3 py-1 ${ph === phase ? 'border-[color:var(--accent)] font-bold' : 'border-line text-ink-muted'}`} aria-current={ph === phase ? 'step' : undefined}>
            {i + 1}. {L.phases[ph]}
          </span>
        ))}
      </nav>

      <section className="glass flex flex-col gap-3 p-4" aria-labelledby="lesson-step">
        <h2 id="lesson-step" ref={headingRef} tabIndex={-1} className="text-xl font-extrabold outline-none">
          {L.phases[phase]}
          {(phase === 'guided' || phase === 'try') && parts.length > 1 ? ` · ${L.partOf(partIdx + 1, parts.length)}` : ''}
        </h2>

        {phase === 'example' && <ExamplePlayer key={`${exampleIdx}:${replay}`} frames={def.examples[exampleIdx]!} still={still} />}

        {(phase === 'guided' || phase === 'try') && phase === 'try' && unavailable && <p className="text-lg">{unavailable}</p>}

        {(phase === 'guided' || phase === 'try') && parts[partIdx] && <Part key={`${attemptKey}:${partKey}`} spec={parts[partIdx]!} onDone={onPartDone} niqqud={niqqud} />}

        {phase === 'done' && result && (
          <div className="flex flex-col gap-3" data-testid="lesson-done" data-completed={result.completed}>
            <p className="text-2xl font-extrabold text-glow-amber">{result.completed ? L.doneTitle : L.phases.done}</p>
            <p className="text-lg">{result.completed && result.nextReview ? L.doneText(result.nextReview) : L.skippedText}</p>
            <div className="flex flex-wrap gap-2">
              <Button variant="primary" onClick={() => navigate('lab')}>
                {txt(L.backToLab, niqqud)}
              </Button>
              {nextStation && (
                <Button onClick={() => navigate('lesson', { id: nextStation })} data-testid="next-station">
                  {L.nextStation}
                </Button>
              )}
            </div>
          </div>
        )}
      </section>

      {phase !== 'done' && (
        <nav className="grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label={def.title} data-testid="lesson-nav">
          <Button onClick={back} data-testid="lesson-prev">
            {txt(L.prev, niqqud)}
          </Button>
          <Button
            onClick={() => {
              if (phase === 'example') {
                setExampleIdx((i) => (i + 1) % def.examples.length);
                setReplay((r) => r + 1);
              } else setPhase('example');
            }}
            data-testid="lesson-again"
          >
            {txt(L.again, niqqud)}
          </Button>
          {phase === 'example' ? (
            <Button variant="primary" onClick={advance} data-testid="lesson-me">
              {txt(L.me, niqqud)}
            </Button>
          ) : (
            <Button variant="ghost" onClick={skip} data-testid="lesson-skip" disabled={partDone || (phase === 'try' && !!unavailable && !parts.length)}>
              {L.skip}
            </Button>
          )}
          <Button
            variant={phase === 'example' ? 'secondary' : 'primary'}
            onClick={phase === 'try' && !parts.length ? () => finish(true) : advance}
            disabled={phase !== 'example' && !partDone && !(phase === 'try' && !parts.length)}
            data-testid="lesson-next"
          >
            {txt(L.next, niqqud)}
          </Button>
        </nav>
      )}
    </main>
  );
}
