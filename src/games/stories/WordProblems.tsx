import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Volume2 } from 'lucide-react';
import { useApp } from '../../app/appContext';
import type { Route } from '../../app/router';
import { strings, txt } from '../../content/fullStrings';
import { ltr } from '../../content/format';
import type { Story } from '../../content/stories';
import { config } from '../../domain/config';
import { formatHebrewCount } from '../../domain/hebrew';
import { createRng, type Rng } from '../../domain/rng';
import { audio } from '../../services/audioService';
import { speech } from '../../services/speechService';
import { Button } from '../../ui/Button';
import { GameShell } from '../GameShell';
import { initialMultipliers } from '../practice';
import { answerChoices, expressionOptions, gameStory, soughtOf, SOUGHT_OPTIONS, storyScore, unitOptions, type Sought } from './logic';

const S = strings.stories;
type StoryMode = 'guided' | 'independent';

function Items({ n, label }: { n: number; label: string }) {
  return (
    <div className="flex flex-wrap justify-center gap-1" role="img" aria-label={label}>
      {Array.from({ length: n }, (_, i) => (
        <span key={i} className="block h-4 w-4 rounded-full bg-[color:var(--emerald)]" />
      ))}
    </div>
  );
}

/**
 * ציור הסיפור: עד ארבע כרטיסיות קבוצה בשורה, בכל אחת מספר העצמים הנכון.
 * כשמחפשים גורם חסר הציור לא מגלה אותו: ״?״ בכל קבוצה, או קבוצה אחת וערימה לחלוקה.
 */
function StoryDrawing({ story, reveal }: { story: Story; reveal: boolean }) {
  const { groups, perGroup, item, hidden } = story.visual;
  const label = (k: number) => formatHebrewCount(k, item);
  const mode = reveal ? 'none' : hidden;
  return (
    <figure className="flex flex-col gap-2" aria-label={S.drawing} data-testid="story-drawing" data-hidden={mode}>
      {mode === 'groups' ? (
        <div className="flex flex-wrap items-start gap-3">
          <div className="glass flex w-32 flex-col items-center gap-2 p-2">
            <span className="text-sm text-ink-muted">{S.group(1)}</span>
            <Items n={perGroup} label={label(perGroup)} />
          </div>
          <div className="glass flex flex-1 flex-col items-center gap-2 p-2">
            <span className="text-sm text-ink-muted">{S.pile(story.n, item.plural)}</span>
            <Items n={story.n} label={label(story.n)} />
          </div>
          <p className="w-full text-base font-bold">{S.unknownGroups}</p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {Array.from({ length: groups }, (_, g) => (
              <div key={g} className="glass flex flex-col items-center gap-2 p-2">
                <span className="text-sm text-ink-muted">{S.group(g + 1)}</span>
                {mode === 'perGroup' ? <span className="text-3xl font-extrabold">?</span> : <Items n={perGroup} label={label(perGroup)} />}
              </div>
            ))}
          </div>
          {mode === 'perGroup' && (
            <div className="glass flex flex-col items-center gap-2 p-2">
              <span className="text-sm text-ink-muted">{S.pile(story.n, item.plural)}</span>
              <Items n={story.n} label={label(story.n)} />
            </div>
          )}
        </>
      )}
      {!reveal && hidden !== 'none' && <figcaption className="text-base text-ink-muted">{S.drawingHidden}</figcaption>}
    </figure>
  );
}

interface Choice {
  id: string;
  label: string;
  correct: boolean;
}

function Choices({ items, onPick, wrong, cols = 1, testId }: { items: Choice[]; onPick(c: Choice): void; wrong: string[]; cols?: 1 | 2; testId: string }) {
  return (
    <div className={`grid gap-2 ${cols === 2 ? 'grid-cols-2' : 'grid-cols-1'}`} data-testid={testId} data-correct={items.find((c) => c.correct)?.id}>
      {items.map((c) => (
        <Button key={c.id} className={`text-xl ${wrong.includes(c.id) ? 'line-through opacity-60' : ''}`} disabled={wrong.includes(c.id)} onClick={() => onPick(c)} data-choice={c.id}>
          {c.label}
        </Button>
      ))}
    </div>
  );
}

type Step = 'sought' | 'expr' | 'solve' | 'unit' | 'done';

/** סיפור אחד: במצב מודרך – מה מחפשים, ביטוי, פתרון ויחידה; במצב עצמאי – פתרון, והציור רק בעזרה */
function StoryCard({ story, index, mode, rng, niqqud, onDone }: { story: Story; index: number; mode: StoryMode; rng: Rng; niqqud: boolean; onDone(points: number): void }) {
  const { envelope } = useApp();
  const p = envelope!.profile;
  const canSpeak = useSyncExternalStore(
    (l) => speech.subscribe(l),
    () => speech.available,
    () => false,
  );
  const [useAlt] = useState(() => rng.next() < 0.5);
  const text = useAlt ? story.altText : story.text;
  const spoken = useAlt ? story.altSpeech : story.speech;
  const sought = soughtOf(story.kind);
  const opts = useMemo(() => {
    const soughtIds: Sought[] = sought === 'times' ? [...SOUGHT_OPTIONS, 'times'] : [...SOUGHT_OPTIONS];
    return {
      sought: soughtIds.map((id) => ({ id, label: S.sought[id], correct: id === sought })),
      expr: expressionOptions(story, rng).map((o) => ({ id: o.id, label: o.text, correct: o.correct })),
      answers: answerChoices(story, rng).map((v) => ({ id: String(v), label: String(v), correct: v === story.answer })),
      units: unitOptions(story, rng).map((u) => ({ id: u.id, label: u.label, correct: u.correct })),
    };
  }, [story, rng, sought]);
  const [step, setStep] = useState<Step>(mode === 'guided' ? 'sought' : 'solve');
  const [errors, setErrors] = useState(0);
  const [help, setHelp] = useState(false);
  const [viewed, setViewed] = useState(false);
  const [wrong, setWrong] = useState<string[]>([]);
  const [fb, setFb] = useState('');
  const [typing, setTyping] = useState(false);
  const [typed, setTyped] = useState('');
  const nextRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (step === 'done') nextRef.current?.focus();
  }, [step]);

  const advance = (from: Step) => {
    setWrong([]);
    const order: Step[] = mode === 'guided' ? ['sought', 'expr', 'solve', 'unit', 'done'] : ['solve', 'done'];
    setStep(order[order.indexOf(from) + 1]!);
  };

  const pick = (c: Choice, wrongText: string) => {
    if (c.correct) {
      audio.play('correct');
      setFb(S.right);
      advance(step);
    } else {
      setErrors((e) => e + 1);
      setWrong((w) => [...w, c.id]);
      setFb(wrongText);
    }
  };

  const submitTyped = () => {
    if (typed === '') return;
    const v = Number(typed);
    pick({ id: `typed-${v}`, label: typed, correct: v === story.answer }, S.wrongAnswer);
    if (v !== story.answer) setTyped('');
  };

  // במצב מודרך הציור מופיע אחרי ״מה מחפשים?״, כדי שסימן השאלה בציור לא יענה על השלב הזה; במצב עצמאי – רק בעזרה
  const drawingShown = (mode === 'guided' && step !== 'sought') || help || step === 'done';
  const points = storyScore({ errors, help, viewed });

  return (
    <article className="glass flex flex-col gap-4 p-4" data-testid="story" data-template={story.templateId} data-step={step} data-answer={story.answer}>
      <div className="flex items-center justify-between gap-2">
        <span className="rounded-full border border-line px-3 py-1 text-base font-bold" data-testid="story-of">
          {S.storyOf(index + 1, config.stories.perRound)}
        </span>
        {canSpeak && p.preferences.speech && (
          <Button variant="ghost" onClick={() => speech.speak(spoken)} aria-label={S.read}>
            <Volume2 aria-hidden="true" />
          </Button>
        )}
      </div>
      <p className="text-2xl leading-relaxed" data-testid="story-text">
        {text}
      </p>
      {drawingShown ? <StoryDrawing story={story} reveal={step === 'done'} /> : null}

      {step === 'sought' && (
        <section className="flex flex-col gap-2">
          <p className="text-lg">{S.knownNumbers([story.expression.left, story.expression.right, story.expression.result].filter((v): v is number => v !== null).join(', '))}</p>
          <h3 className="text-xl font-bold">{S.stepKnown}</h3>
          <Choices items={opts.sought} wrong={wrong} onPick={(c) => pick(c, S.wrongSought)} testId="story-sought" />
        </section>
      )}
      {step === 'expr' && (
        <section className="flex flex-col gap-2">
          <h3 className="text-xl font-bold">{S.stepExpr}</h3>
          <Choices items={opts.expr.map((o) => ({ ...o, label: ltr(o.label) }))} wrong={wrong} onPick={(c) => pick(c, S.wrongExpr(opts.expr.find((o) => o.id === c.id)!.label.includes('+') ? '+' : 'x'))} testId="story-expr" />
        </section>
      )}
      {step === 'solve' && (
        <section className="flex flex-col gap-2">
          <h3 className="text-xl font-bold">{S.stepSolve}</h3>
          {!typing ? (
            <Choices items={opts.answers} cols={2} wrong={wrong} onPick={(c) => pick(c, S.wrongAnswer)} testId="story-answers" />
          ) : (
            <form
              className="flex items-end gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                submitTyped();
              }}
            >
              <label className="flex flex-1 flex-col gap-1 text-base">
                {S.answerLabel}
                <input autoFocus inputMode="numeric" className="num rounded-2xl border border-line bg-surface-2 p-3 text-2xl" value={typed} onChange={(e) => setTyped(e.target.value.replace(/\D/g, '').slice(0, 3))} data-testid="story-typed" />
              </label>
              <Button type="submit" variant="primary">
                {S.check}
              </Button>
            </form>
          )}
          <div className="flex flex-wrap gap-2">
            <Button variant="ghost" onClick={() => setTyping((t) => !t)} data-testid="story-toggle-typing">
              {typing ? S.chooseInstead : S.typeInstead}
            </Button>
            {mode === 'independent' && !help && (
              <Button variant="ghost" onClick={() => setHelp(true)} data-testid="story-help">
                {S.help}
              </Button>
            )}
          </div>
        </section>
      )}
      {step === 'unit' && (
        <section className="flex flex-col gap-2">
          <h3 className="text-xl font-bold">{S.stepUnit}</h3>
          <Choices items={opts.units} wrong={wrong} onPick={(c) => pick(c, S.wrongUnit)} testId="story-units" />
        </section>
      )}

      <p role="status" className="min-h-7 text-lg font-bold" data-testid="story-feedback">
        {step === 'done' ? '' : fb}
      </p>

      {step !== 'done' && (
        <Button
          variant="ghost"
          onClick={() => {
            setViewed(true);
            setStep('done');
          }}
          data-testid="story-solution"
        >
          {S.showSolution}
        </Button>
      )}
      {step === 'done' && (
        <section className="flex flex-col gap-2" data-testid="story-done">
          <p className="text-2xl font-extrabold">{S.final(story.answerText)}</p>
          <p className="text-lg">{story.explanation.replace(/(\d+ [×÷] \d+ = \d+)/g, (m) => ltr(m))}</p>
          <p className="text-lg">{S.storyLine(index + 1, points)}</p>
          <Button ref={nextRef} variant="primary" onClick={() => onDone(points)} data-testid="story-next">
            {index + 1 >= config.stories.perRound ? txt(S.finish, niqqud) : txt(S.next, niqqud)}
          </Button>
        </section>
      )}
    </article>
  );
}

/** סיפורי כפל (סעיף 9.2.3): 5 סיפורים, בלי מגבלת זמן, עם הקראה וניקוד */
export function WordProblems({ route }: { route: Route }) {
  const { envelope } = useApp();
  const p = envelope!.profile;
  const niqqud = p.preferences.niqqud;
  const factors = useMemo(() => initialMultipliers(route.params.m, p.preferences.selectedMultipliers), [route.params.m, p.preferences.selectedMultipliers]);
  const [mode, setMode] = useState<StoryMode>('guided');
  const [rng, setRng] = useState<Rng>(() => createRng());
  const [stories, setStories] = useState<Story[]>([]);
  const [index, setIndex] = useState(0);
  const [points, setPoints] = useState<number[]>([]);

  /** 5 תבניות שונות בכל סבב; הגורמים מהכפולות שנבחרו, כשיש (1 נשאר לתרגול באימון) */
  const newRound = () => {
    const r = createRng();
    const ids = r.shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]).slice(0, config.stories.perRound);
    setRng(r);
    setStories(ids.map((id) => gameStory(r, id, factors)));
    setIndex(0);
    setPoints([]);
  };

  return (
    <GameShell
      game="stories"
      title={S.title}
      instructions={S.instructions}
      demo={S.demo.map((caption) => ({ caption }))}
      bestMode={mode}
      bestMax={config.stories.perRound * 10}
      center="practice"
      centerLabel={strings.practice.back}
      onStart={newRound}
      setup={
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-lg font-bold">{S.modeLegend}</legend>
          {(['guided', 'independent'] as const).map((m) => (
            <label key={m} className="flex items-start gap-3 rounded-2xl border border-line p-3 text-lg">
              <input type="radio" name="story-mode" className="mt-1 h-6 w-6" checked={mode === m} onChange={() => setMode(m)} data-testid={`story-mode-${m}`} />
              <span>{S[m]}</span>
            </label>
          ))}
        </fieldset>
      }
      endDetails={() => (
        <ul className="flex flex-col gap-1 text-lg">
          {points.map((pts, i) => (
            <li key={i}>{S.storyLine(i + 1, pts)}</li>
          ))}
        </ul>
      )}
    >
      {(api) =>
        stories[index] && (
          <StoryCard
            key={`${api.round}-${index}`}
            story={stories[index]!}
            index={index}
            mode={mode}
            rng={rng}
            niqqud={niqqud}
            onDone={(pts) => {
              const all = [...points, pts];
              setPoints(all);
              if (all.length >= config.stories.perRound) api.finish({ score: all.reduce((a, b) => a + b, 0), max: config.stories.perRound * 10, mathTasks: all.length, mode });
              else setIndex(index + 1);
            }}
          />
        )
      }
    </GameShell>
  );
}
