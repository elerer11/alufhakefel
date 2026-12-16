import { useMemo, useState } from 'react';
import { Printer, RefreshCw } from 'lucide-react';
import { useApp } from '../app/appContext';
import { navigate, type Route } from '../app/router';
import { strings } from '../content/fullStrings';
import { toLocalDate } from '../domain/clock';
import { parsePairKey } from '../domain/facts';
import { bingoSheet, buildParentReport, familyCards, weeklySummary } from '../domain/parentReport';
import { createRng } from '../domain/rng';
import { Button } from '../ui/Button';
import { MultiplierPicker } from '../ui/MultiplierPicker';
import { ParentNav } from './ParentArea';
import { useParentAccess } from './parentAccess';

const T = strings.parent;
const KINDS = ['weekly', 'families', 'bingo'] as const;
type Kind = (typeof KINDS)[number];

function Weekly() {
  const { envelope, clock } = useApp();
  const today = toLocalDate(clock.now());
  const env = envelope!;
  const w = weeklySummary(env, today);
  const r = buildParentReport(env, today);
  const act = r.homeActivity;
  return (
    <article className="print-sheet flex flex-col gap-4" data-testid="print-weekly">
      <header>
        <h2 className="text-2xl font-extrabold">{T.weeklyHeading(env.profile.nickname)}</h2>
        <p className="text-base">{T.weeklyRange(w.from, w.to)}</p>
      </header>
      <section className="flex flex-col gap-1">
        <h3 className="text-lg font-bold">{T.weeklyProgress}</h3>
        <p>{T.weeklyActive(w.activeDays)}</p>
        <p>{T.weeklyQuestions(w.questions, w.firstTryCorrect)}</p>
        <p>{T.weeklyStable(w.stableNow, w.stableChange)}</p>
        <p>
          {T.coverageTitle}: {T.coverage(r.coverage.seen, r.coverage.total)}
        </p>
      </section>
      <section className="flex flex-col gap-1">
        <h3 className="text-lg font-bold">{T.strengthenTitle}</h3>
        {r.strengthen.length ? (
          <ul className="flex flex-wrap gap-3 text-xl font-bold">
            {r.strengthen.map((k) => {
              const [a, b] = parsePairKey(k);
              return (
                <li key={k} className="num rounded-xl border border-line px-3 py-1">
                  {T.pair(a, b)}
                </li>
              );
            })}
          </ul>
        ) : (
          <p>{T.noStrengthen}</p>
        )}
      </section>
      <section className="flex flex-col gap-1">
        <h3 className="text-lg font-bold">{T.homeTitle}</h3>
        <p className="text-lg">{act.kind === 'buttons' ? T.homeButtons(act.total, act.rows) : T.homeSkip(act.step, act.to)}</p>
      </section>
      <p className="text-sm text-ink-muted">{T.weeklyFooter}</p>
    </article>
  );
}

function Families({ tables }: { tables: number[] }) {
  const cards = familyCards(tables);
  return (
    <article className="print-sheet flex flex-col gap-3" data-testid="print-families">
      <h2 className="text-2xl font-extrabold">{T.familiesHeading}</h2>
      <p className="no-print text-base">{T.familiesExplain}</p>
      {cards.length === 0 ? (
        <p className="text-lg">{T.familiesNone}</p>
      ) : (
        <ul className="grid grid-cols-2 gap-0 sm:grid-cols-3 print:grid-cols-3">
          {cards.map((c) => (
            <li key={c.key} className="family-card math-ltr flex flex-col items-center gap-1 border border-dashed border-line p-3" data-testid="family-card">
              {c.members.map((m) => (
                <span key={m.text} className="num text-xl font-bold">
                  {m.text}
                </span>
              ))}
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}

function Bingo({ tables, seed }: { tables: number[]; seed: number }) {
  const sheet = useMemo(() => bingoSheet(tables, createRng(seed)), [tables, seed]);
  return (
    <article className="print-sheet flex flex-col gap-4" data-testid="print-bingo">
      <h2 className="text-2xl font-extrabold">{T.bingoHeading}</h2>
      <p className="text-base">{T.bingoRules}</p>
      <div className="grid gap-4 sm:grid-cols-2 print:grid-cols-2">
        {sheet.boards.map((b, i) => (
          <section key={i} className="flex flex-col gap-2" data-testid="bingo-board">
            <h3 className="text-lg font-bold">{T.bingoPlayer(i + 1)}</h3>
            <table className="math-ltr w-full table-fixed border-collapse">
              <caption className="sr-only">{T.bingoPlayer(i + 1)}</caption>
              <tbody>
                {[0, 1, 2, 3].map((r) => (
                  <tr key={r}>
                    {b.slice(r * 4, r * 4 + 4).map((n) => (
                      <td key={n} className="num aspect-square border-2 border-line p-2 text-center text-2xl font-extrabold">
                        {n}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        ))}
      </div>
      <section className="flex flex-col gap-2 print:break-before-page">
        <h3 className="text-lg font-bold">{T.bingoCalls}</h3>
        <ul className="math-ltr grid grid-cols-3 gap-0 sm:grid-cols-4 print:grid-cols-4" data-testid="bingo-calls">
          {sheet.calls.map((c) => (
            <li key={`${c.a}x${c.b}`} className="num border border-dashed border-line p-2 text-center text-xl font-bold">
              {`${c.a} × ${c.b}`}
            </li>
          ))}
        </ul>
      </section>
    </article>
  );
}

/** דפים להדפסה (סעיף 4י): סיכום שבועי, קלפי משפחות עובדות ובינגו כפל */
export function PrintPages({ route }: { route: Route }) {
  const { envelope } = useApp();
  const allowed = useParentAccess('print');
  const kind: Kind = (KINDS as readonly string[]).includes(route.params.kind ?? '') ? (route.params.kind as Kind) : 'weekly';
  const initial = envelope?.profile.preferences.selectedMultipliers ?? [];
  const [tables, setTables] = useState<number[]>(initial.length ? initial : [2, 3]);
  const [bingoTables, setBingoTables] = useState<number[]>(initial);
  const [seed, setSeed] = useState(() => crypto.getRandomValues(new Uint32Array(1))[0]!);
  if (!allowed || !envelope) return null;
  return (
    <main id="main" tabIndex={-1} className="safe-area relative z-10 mx-auto flex min-h-dvh w-full max-w-4xl flex-col gap-4 outline-none" data-testid="print-pages">
      <header className="no-print flex flex-col gap-3">
        <h1 className="text-3xl font-extrabold">{T.printTitle}</h1>
        <ParentNav current="print" />
        <p className="text-lg">{T.printExplain}</p>
        <div className="flex flex-wrap gap-2" role="group" aria-label={T.printTitle}>
          {KINDS.map((k) => (
            <Button key={k} aria-pressed={kind === k} variant={kind === k ? 'primary' : 'secondary'} onClick={() => navigate('print', { kind: k }, { replace: true })} data-testid={`print-kind-${k}`}>
              {T.printKinds[k]}
            </Button>
          ))}
        </div>
        {kind === 'families' && (
          <div className="glass flex flex-col gap-2 p-3">
            <p className="text-lg">{T.pickTables}</p>
            <MultiplierPicker value={tables} onChange={setTables} label={T.pickTables} />
          </div>
        )}
        {kind === 'bingo' && (
          <div className="glass flex flex-col gap-2 p-3">
            <p className="text-lg">{T.pickBingo}</p>
            <MultiplierPicker value={bingoTables} onChange={setBingoTables} label={T.pickBingo} />
            <Button className="flex items-center justify-center gap-2" onClick={() => setSeed((s) => (s + 1) >>> 0)} data-testid="bingo-new">
              <RefreshCw aria-hidden="true" className="size-5" />
              {T.newBingo}
            </Button>
          </div>
        )}
        <Button variant="primary" className="flex items-center justify-center gap-2" onClick={() => window.print()} data-testid="print-now" disabled={kind === 'families' && tables.length === 0}>
          <Printer aria-hidden="true" className="size-5" />
          {T.print}
        </Button>
      </header>
      <div className="print-area glass p-4 print:p-0">
        {kind === 'weekly' && <Weekly />}
        {kind === 'families' && <Families tables={tables} />}
        {kind === 'bingo' && <Bingo tables={bingoTables} seed={seed} />}
      </div>
    </main>
  );
}
