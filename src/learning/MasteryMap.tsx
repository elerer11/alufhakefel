import { useState, useSyncExternalStore } from 'react';
import { useApp } from '../app/appContext';
import { navigate } from '../app/router';
import { beginBuilt, buildFor } from '../app/sessionFlow';
import { strings, txt } from '../content/strings';
import { ltr } from '../content/he';
import { config } from '../domain/config';
import { getFactFamily, pairKey } from '../domain/facts';
import type { PairRecord } from '../domain/types';
import { Button } from '../ui/Button';
import { Dialog } from '../ui/Dialog';
import { ArrayGrid } from '../ui/MathVisuals';

type Explorer = null | { kind: 'multiple'; m: number } | { kind: 'squares' } | { kind: 'even' } | { kind: 'units'; d: number };
type CellState = 'unseen' | 'learning' | 'independent' | 'stable' | 'refresh';

/** סמל + צבע (Okabe–Ito) – המצב לא מועבר בצבע בלבד */
const SYMBOL: Record<CellState, string> = { unseen: '·', learning: '◐', independent: '●', stable: '★', refresh: '↻' };
const COLOR: Record<CellState, string> = {
  unseen: 'var(--mastery-unseen)',
  learning: 'var(--mastery-learning)',
  independent: 'var(--mastery-independent)',
  stable: 'var(--mastery-stable)',
  refresh: 'var(--mastery-refresh)',
};
const stateOfPair = (p: PairRecord): CellState => (p.needsRefresh ? 'refresh' : p.masteryState);
const FACTORS = Array.from({ length: config.factorMax - config.factorMin + 1 }, (_, i) => i + config.factorMin);

function explorerHit(e: Explorer, a: number, b: number): boolean {
  if (!e) return false;
  const p = a * b;
  switch (e.kind) {
    case 'multiple':
      return a === e.m || b === e.m;
    case 'squares':
      return a === b;
    case 'even':
      return p % 2 === 0;
    case 'units':
      return p % 10 === e.d;
  }
}

const narrowQuery = '(max-width: 639px)';
function useNarrow() {
  return useSyncExternalStore(
    (l) => {
      const m = window.matchMedia(narrowQuery);
      m.addEventListener('change', l);
      return () => m.removeEventListener('change', l);
    },
    () => window.matchMedia(narrowQuery).matches,
  );
}

/** המפה שלי (סעיף 4ח) */
export function MasteryMap() {
  const app = useApp();
  const { envelope, clock } = app;
  const narrow = useNarrow();
  const [view, setView] = useState<'auto' | 'grid' | 'list'>('auto');
  const [sel, setSel] = useState<{ a: number; b: number } | null>(null);
  const [panel, setPanel] = useState<null | 'drawing' | 'family'>(null);
  const [explorer, setExplorer] = useState<Explorer>(null);
  const [explorerOn, setExplorerOn] = useState(false);
  if (!envelope) return null;
  const niqqud = envelope.profile.preferences.niqqud;
  const M = strings.map;
  const showList = view === 'list' || (view === 'auto' && narrow);
  const pair = (a: number, b: number) => envelope.pairs[pairKey(a, b)]!;
  const stateLabel = (s: CellState) => M.states[s];
  const hits = explorer ? FACTORS.flatMap((a) => FACTORS.filter((b) => explorerHit(explorer, a, b))).length : 0;

  const selPair = sel ? pair(sel.a, sel.b) : null;
  const history = selPair ? selPair.observations.filter((o) => o.independentOpportunity) : [];

  const cell = (a: number, b: number) => {
    const s = stateOfPair(pair(a, b));
    const isSel = sel && sel.a === a && sel.b === b;
    const isMirror = sel && sel.a === b && sel.b === a && a !== b;
    const hit = explorerOn && explorerHit(explorer, a, b);
    return (
      <td key={b} className="p-0.5">
        <button
          type="button"
          onClick={() => setSel({ a, b })}
          aria-label={explorerOn ? (hit ? M.explorerCell(a, b, a * b) : M.cellPlain(a, b)) : M.cellLabel(a, b, stateLabel(s))}
          aria-pressed={!!isSel}
          className={`num flex aspect-square w-full min-w-6 items-center justify-center rounded-md border text-sm font-bold sm:text-base ${isSel ? 'border-4 border-[color:var(--focus)]' : isMirror ? 'border-4 border-dashed border-[color:var(--focus)]' : 'border-line'}`}
          style={explorerOn ? (hit ? { background: 'var(--fuchsia)', color: 'var(--fuchsia-ink)' } : { background: 'var(--surface-2)' }) : { background: `color-mix(in srgb, ${COLOR[s]} 35%, var(--surface))` }}
        >
          {explorerOn ? (hit ? a * b : '') : <span aria-hidden="true">{SYMBOL[s]}</span>}
        </button>
      </td>
    );
  };

  return (
    <main id="main" tabIndex={-1} className="safe-area relative z-10 mx-auto flex min-h-dvh w-full max-w-3xl flex-col gap-4 outline-none">
      <header className="flex flex-wrap items-center gap-2">
        <h1 className="flex-1 text-3xl font-extrabold">{M.title}</h1>
        <Button variant="ghost" onClick={() => navigate('home')}>
          {txt(strings.app.home, niqqud)}
        </Button>
      </header>

      <div className="flex flex-wrap gap-2">
        <Button onClick={() => setView(showList ? 'grid' : 'list')}>{showList ? M.gridView : M.listView}</Button>
        <Button
          variant={explorerOn ? 'primary' : 'secondary'}
          aria-pressed={explorerOn}
          onClick={() => {
            setExplorerOn(!explorerOn);
            if (!explorerOn) setView('grid');
          }}
        >
          {explorerOn ? M.explorerOff : M.explorer}
        </Button>
      </div>

      {!explorerOn && (
        <section className="glass p-3" aria-labelledby="legend-title">
          <h2 id="legend-title" className="mb-2 text-lg font-bold">
            {M.legend}
          </h2>
          <ul className="flex flex-wrap gap-3">
            {(Object.keys(SYMBOL) as CellState[]).map((s) => (
              <li key={s} className="flex items-center gap-2">
                <span aria-hidden="true" className="flex h-7 w-7 items-center justify-center rounded-md border border-line font-bold" style={{ background: `color-mix(in srgb, ${COLOR[s]} 35%, var(--surface))` }}>
                  {SYMBOL[s]}
                </span>
                {stateLabel(s)}
              </li>
            ))}
          </ul>
        </section>
      )}

      {explorerOn && (
        <section className="glass flex flex-col gap-3 p-3" aria-label={M.explorer}>
          <p>{M.explorerPrompt}</p>
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label={M.pickMultiplier}>
            <span className="font-bold">{M.pickMultiplier}</span>
            {FACTORS.map((m) => (
              <Button key={m} className="num min-w-12" variant={explorer?.kind === 'multiple' && explorer.m === m ? 'primary' : 'secondary'} aria-pressed={explorer?.kind === 'multiple' && explorer.m === m} onClick={() => setExplorer({ kind: 'multiple', m })}>
                {m}
              </Button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant={explorer?.kind === 'squares' ? 'primary' : 'secondary'} aria-pressed={explorer?.kind === 'squares'} onClick={() => setExplorer({ kind: 'squares' })}>
              {M.patterns.squares}
            </Button>
            <Button variant={explorer?.kind === 'even' ? 'primary' : 'secondary'} aria-pressed={explorer?.kind === 'even'} onClick={() => setExplorer({ kind: 'even' })}>
              {M.patterns.even}
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label={M.pickUnits}>
            <span className="font-bold">{M.pickUnits}</span>
            {Array.from({ length: 10 }, (_, d) => (
              <Button key={d} className="num min-w-12" variant={explorer?.kind === 'units' && explorer.d === d ? 'primary' : 'secondary'} aria-pressed={explorer?.kind === 'units' && explorer.d === d} onClick={() => setExplorer({ kind: 'units', d })}>
                {d}
              </Button>
            ))}
          </div>
          {explorer && (
            <p aria-live="polite" className="font-bold">
              {explorer.kind === 'units' ? M.patterns.units(explorer.d) : explorer.kind === 'squares' ? M.patterns.squares : explorer.kind === 'even' ? M.patterns.even : strings.home.multiplier(explorer.m)}: {M.explorerCount(hits)}
            </p>
          )}
        </section>
      )}

      {!showList || explorerOn ? (
        <div className="glass overflow-x-auto p-2">
          <table className="math-ltr w-full table-fixed border-separate" style={{ borderSpacing: 0 }}>
            <caption className="sr-only">{M.title}</caption>
            <thead>
              <tr>
                <th scope="col" className="w-7">
                  <span className="sr-only">×</span>
                  <span aria-hidden="true">×</span>
                </th>
                {FACTORS.map((b) => (
                  <th key={b} scope="col" className="num text-sm">
                    {b}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {FACTORS.map((a) => (
                <tr key={a}>
                  <th scope="row" className="num text-sm">
                    {a}
                  </th>
                  {FACTORS.map((b) => cell(a, b))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {FACTORS.map((m) => (
            <section key={m} className="glass p-3" aria-labelledby={`mult-${m}`}>
              <h2 id={`mult-${m}`} className="mb-2 text-lg font-bold">
                {strings.home.multiplier(m)}
              </h2>
              <ul className="math-ltr grid grid-cols-5 gap-1">
                {FACTORS.map((b) => {
                  const s = stateOfPair(pair(m, b));
                  return (
                    <li key={b}>
                      <button
                        type="button"
                        onClick={() => setSel({ a: m, b })}
                        aria-label={M.cellLabel(m, b, stateLabel(s))}
                        className="touch-target num flex w-full flex-col items-center justify-center rounded-xl border border-line text-base"
                        style={{ background: `color-mix(in srgb, ${COLOR[s]} 35%, var(--surface))` }}
                      >
                        <span aria-hidden="true">{`${m}×${b}`}</span>
                        <span aria-hidden="true">{SYMBOL[s]}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}

      <section className="glass p-3" aria-labelledby="percent-title">
        <h2 id="percent-title" className="sr-only">
          {M.states.stable}
        </h2>
        <ul className="grid gap-1 sm:grid-cols-2">
          {FACTORS.map((m) => {
            const n = FACTORS.filter((b) => pair(m, b).masteryState === 'stable').length;
            return (
              <li key={m} className="text-base">
                {M.multiplierPercent(m, n)}
              </li>
            );
          })}
        </ul>
      </section>

      <section className="flex flex-wrap gap-2" aria-label={M.assessments}>
        <Button variant="violet" onClick={() => navigate('test-intro', { type: 'full' })}>
          {strings.home.assessmentFull}
        </Button>
        <Button variant="violet" onClick={() => navigate('test-intro', { type: 'partial' })}>
          {strings.home.assessmentPartial}
        </Button>
      </section>

      <Dialog open={sel !== null} onClose={() => (setSel(null), setPanel(null))} title={sel ? M.selected(sel.a, sel.b) : ''}>
        {sel && selPair && (
          <div className="flex flex-col gap-3">
            <p className="text-lg">{stateLabel(stateOfPair(selPair))}</p>
            {sel.a !== sel.b && <p className="text-base text-ink-muted">{M.reverseCell}</p>}
            <p>{M.nextReview(selPair.nextReviewLocalDate)}</p>
            <p>{M.history(history.filter((o) => o.firstCorrect).length, history.length)}</p>
            <div className="grid gap-2">
              <Button aria-pressed={panel === 'drawing'} onClick={() => setPanel(panel === 'drawing' ? null : 'drawing')}>
                {M.learnDrawing}
              </Button>
              <Button
                variant="primary"
                onClick={() => {
                  const key = pairKey(sel.a, sel.b);
                  setSel(null);
                  beginBuilt(app, buildFor(envelope, 'FOCUSED', { pairKeys: [key] }, clock));
                }}
              >
                {M.practicePair}
              </Button>
              <Button aria-pressed={panel === 'family'} onClick={() => setPanel(panel === 'family' ? null : 'family')}>
                {M.showFamily}
              </Button>
            </div>
            {panel === 'drawing' && <ArrayGrid rows={sel.a} cols={sel.b} label={M.drawingOf(sel.a, sel.b)} />}
            {panel === 'family' && (
              <section aria-label={M.family}>
                <ul className="math-ltr flex flex-col gap-1 text-xl">
                  {getFactFamily(pairKey(sel.a, sel.b)).map((f) => (
                    <li key={f.text} className="num">
                      {ltr(f.text)}
                    </li>
                  ))}
                </ul>
              </section>
            )}
            <Button variant="ghost" onClick={() => (setSel(null), setPanel(null))}>
              {M.close}
            </Button>
          </div>
        )}
      </Dialog>
    </main>
  );
}
