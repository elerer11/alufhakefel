import { useId, useMemo, useState, type ReactNode } from 'react';
import { BarChart3, Home, Printer, Settings, Table2 } from 'lucide-react';
import { useApp } from '../app/appContext';
import { navigate } from '../app/router';
import { useParentAccess } from './parentAccess';
import { strings } from '../content/fullStrings';
import { toLocalDate } from '../domain/clock';
import { buildParentReport, type DayPoint } from '../domain/parentReport';
import { storageNotices } from '../domain/storageNotices';
import { parsePairKey } from '../domain/facts';
import { Button } from '../ui/Button';

const T = strings.parent;

export function ParentNav({ current }: { current: 'data' | 'print' | 'settings' }) {
  const items = [
    { id: 'data', route: 'parent-area', label: T.tabs.data, Icon: BarChart3 },
    { id: 'print', route: 'print', label: T.tabs.print, Icon: Printer },
    { id: 'settings', route: 'settings', label: T.tabs.settings, Icon: Settings },
  ] as const;
  return (
    <nav className="no-print flex flex-wrap gap-2" aria-label={T.title}>
      {items.map(({ id, route, label, Icon }) => (
        <Button key={id} className="flex items-center justify-center gap-2" variant={current === id ? 'primary' : 'secondary'} aria-current={current === id ? 'page' : undefined} onClick={() => navigate(route)} data-testid={`parent-tab-${id}`}>
          <Icon aria-hidden="true" className="size-5" />
          {label}
        </Button>
      ))}
      <Button className="ms-auto flex items-center justify-center gap-2" variant="ghost" onClick={() => navigate('home')}>
        <Home aria-hidden="true" className="size-5" />
        {T.home}
      </Button>
    </nav>
  );
}

function Card({ title, explain, children, testId }: { title: string; explain?: string; children: ReactNode; testId: string }) {
  const id = useId();
  return (
    <section className="glass flex flex-col gap-2 p-4" aria-labelledby={id} data-testid={testId}>
      <h2 id={id} className="text-lg font-extrabold">
        {title}
      </h2>
      {children}
      {explain && <p className="text-sm text-ink-muted">{explain}</p>}
    </section>
  );
}

const Big = ({ children }: { children: ReactNode }) => <p className="num text-2xl font-extrabold">{children}</p>;

/** גרף עמודות יומי (סדרה אחת) עם חלופה טבלאית. יום בלי פעילות – קו מקווקו ״אין נתונים״, לא עמודה באפס. */
function DailyChart({ days }: { days: DayPoint[] }) {
  const [table, setTable] = useState(false);
  const [hover, setHover] = useState<number | null>(null);
  const W = 600;
  const H = 180;
  const top = 18;
  const bottom = 22;
  const slot = W / days.length;
  const barW = Math.max(6, slot - 6);
  const max = Math.max(1, ...days.map((d) => d.entry?.questions ?? 0));
  const scale = (q: number) => ((H - top - bottom) * q) / max;
  const active = days.filter((d) => d.entry).length;
  const h = hover !== null ? days[hover]! : null;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex justify-end">
        <Button className="flex items-center justify-center gap-2" variant="ghost" aria-pressed={table} onClick={() => setTable(!table)} data-testid="chart-toggle">
          {table ? <BarChart3 aria-hidden="true" className="size-5" /> : <Table2 aria-hidden="true" className="size-5" />}
          {table ? T.showChart : T.showTable}
        </Button>
      </div>
      {table ? (
        <div className="max-h-80 overflow-auto rounded-2xl border border-line" tabIndex={0} role="region" aria-label={T.chartTitle(days.length)}>
          <table className="w-full text-start text-base" data-testid="daily-table">
            <caption className="sr-only">{T.chartTitle(days.length)}</caption>
            <thead className="sticky top-0 bg-surface-2">
              <tr>
                <th scope="col" className="p-2 text-start">{T.colDate}</th>
                <th scope="col" className="p-2 text-start">{T.colQuestions}</th>
                <th scope="col" className="p-2 text-start">{T.colFirstTry}</th>
                <th scope="col" className="p-2 text-start">{T.colStable}</th>
              </tr>
            </thead>
            <tbody>
              {[...days].reverse().map((d) => (
                <tr key={d.date} className="border-t border-line" data-empty={d.entry ? 'no' : 'yes'}>
                  <th scope="row" className="p-2 text-start font-normal">{T.date(d.date)}</th>
                  {d.entry ? (
                    <>
                      <td className="num p-2">{d.entry.questions}</td>
                      <td className="num p-2">{d.entry.firstTryCorrect}</td>
                      <td className="num p-2">{d.entry.stableCount}</td>
                    </>
                  ) : (
                    <td colSpan={3} className="p-2 text-ink-muted">{T.noData}</td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="relative">
          <p className="min-h-7 text-base" aria-hidden="true" data-testid="chart-tooltip">
            {h ? (h.entry ? T.chartBar(h.date, h.entry.questions, h.entry.firstTryCorrect) : T.chartEmpty(h.date)) : ''}
          </p>
          <svg
            viewBox={`0 0 ${W} ${H}`}
            className="math-ltr block w-full"
            role="img"
            aria-label={T.chartLabel(active, days.length)}
            data-testid="daily-chart"
            onPointerLeave={() => setHover(null)}
            onPointerMove={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              const i = Math.floor(((e.clientX - r.left) / r.width) * days.length);
              setHover(Math.max(0, Math.min(days.length - 1, i)));
            }}
          >
            <line x1={0} x2={W} y1={H - bottom} y2={H - bottom} stroke="var(--line)" strokeWidth={1} />
            <line x1={0} x2={W} y1={top} y2={top} stroke="var(--line)" strokeWidth={1} strokeDasharray="2 4" />
            <text x={2} y={top - 5} fontSize={12} fill="var(--ink-muted)">
              {T.axisMax(max)}
            </text>
            {days.map((d, i) => {
              const x = i * slot + (slot - barW) / 2;
              const base = H - bottom;
              const sel = hover === i;
              if (!d.entry) {
                return <line key={d.date} data-day="empty" x1={x} x2={x + barW} y1={base - 3} y2={base - 3} stroke="var(--ink-muted)" strokeWidth={2} strokeDasharray="3 3" opacity={sel ? 1 : 0.6} />;
              }
              const bh = Math.max(2, scale(d.entry.questions));
              const r = Math.min(4, barW / 2, bh);
              const y = base - bh;
              const path = `M${x},${base} V${y + r} Q${x},${y} ${x + r},${y} H${x + barW - r} Q${x + barW},${y} ${x + barW},${y + r} V${base} Z`;
              return <path key={d.date} data-day="active" d={path} fill="var(--accent)" opacity={hover === null || sel ? 1 : 0.55} />;
            })}
            {[0, days.length - 1].map((i) => (
              <text key={i} x={i === 0 ? 2 : W - 2} y={H - 5} fontSize={12} textAnchor={i === 0 ? 'start' : 'end'} fill="var(--ink-muted)">
                {T.date(days[i]!.date).replace(/[⁦⁩]/g, '')}
              </text>
            ))}
          </svg>
        </div>
      )}
    </div>
  );
}

/** אזור ההורים – נתונים בשפה פשוטה (סעיף 4י) */
export function ParentArea() {
  const { envelope, clock, update } = useApp();
  const allowed = useParentAccess('parent-area');
  const [installed] = useState(() => window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true);
  const today = toLocalDate(clock.now());
  const report = useMemo(() => (envelope ? buildParentReport(envelope, today) : null), [envelope, today]);
  if (!allowed || !envelope || !report) return null;
  const p = envelope.profile;
  const r = report;
  const act = r.homeActivity;
  const notices = storageNotices(p, today, installed);
  return (
    <main id="main" tabIndex={-1} className="safe-area relative z-10 mx-auto flex min-h-dvh w-full max-w-4xl flex-col gap-4 outline-none" data-testid="parent-area">
      <header className="flex flex-col gap-3">
        <h1 className="text-3xl font-extrabold">{T.title}</h1>
        <ParentNav current="data" />
        <p className="text-lg">{T.intro(p.nickname)}</p>
      </header>

      {notices.install && (
        <section role="region" aria-label={T.installTitle} className="glass flex flex-col gap-2 border-2 border-[color:var(--amber)] p-4" data-testid="install-banner">
          <h2 className="text-xl font-extrabold">{T.installTitle}</h2>
          <p>{T.installWhy}</p>
          <ul className="list-disc ps-5">
            <li>{T.installIos}</li>
            <li>{T.installAndroid}</li>
          </ul>
          <Button
            className="self-start"
            onClick={() =>
              update((e) => {
                e.profile.storage.installBannerShown = true;
              })
            }
            data-testid="install-ok"
          >
            {T.installOk}
          </Button>
        </section>
      )}
      {notices.backup && (
        <section role="region" aria-label={T.backupTitle} className="glass flex flex-col gap-2 border-2 border-[color:var(--amber)] p-4" data-testid="backup-reminder">
          <h2 className="text-xl font-extrabold">{T.backupTitle}</h2>
          <p>{T.backupText(p.storage.lastBackupDate)}</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" onClick={() => navigate('settings')} data-testid="backup-now">
              {T.backupNow}
            </Button>
            <Button
              variant="ghost"
              onClick={() =>
                update((e) => {
                  e.profile.storage.lastBackupReminder = today;
                })
              }
              data-testid="backup-later"
            >
              {T.backupLater}
            </Button>
          </div>
        </section>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <Card title={T.coverageTitle} explain={T.coverageExplain} testId="stat-coverage">
          <Big>{T.coverage(r.coverage.seen, r.coverage.total)}</Big>
          <ul className="flex flex-col gap-1 text-base">
            {(['stable', 'independent', 'learning', 'unseen'] as const).map((s) => (
              <li key={s} data-state={s}>
                {T.states[s]}: <span className="num font-bold">{r.coverage.byState[s]}</span>
              </li>
            ))}
          </ul>
          {r.coverage.refresh > 0 && <p className="text-base">{T.refresh(r.coverage.refresh)}</p>}
          <p className="text-sm text-ink-muted">{T.statesExplain}</p>
        </Card>

        <Card title={T.firstTryTitle} explain={T.firstTryExplain} testId="stat-first-try">
          <Big>{r.firstTry === null ? T.noData : r.firstTry.part === 0 ? T.firstTryZero(r.firstTry.total) : T.firstTry(r.firstTry.part, r.firstTry.total)}</Big>
        </Card>

        <Card title={T.helpTitle} explain={T.helpExplain} testId="stat-help">
          <Big>{r.help === null ? T.noData : T.help(r.help.part, r.help.total)}</Big>
        </Card>

        <Card title={T.reviewsTitle} explain={T.reviewsExplain} testId="stat-reviews">
          <p className="text-xl font-bold">{T.reviews(r.reviews.dueNow, r.reviews.doneToday)}</p>
        </Card>

        <Card title={T.divisionTitle} explain={T.divisionExplain} testId="stat-division">
          <p className="text-xl font-bold">{r.division === null ? T.divisionOff : T.division(r.division.independent, r.division.learning)}</p>
        </Card>

        <Card title={T.quickTitle} explain={T.quickExplain} testId="stat-quick">
          {r.quickRecall === 0 ? <p className="text-xl font-bold">{T.quick(0)}</p> : <Big>{T.quick(r.quickRecall)}</Big>}
        </Card>
      </div>

      <Card title={T.chartTitle(r.days.length)} explain={T.chartExplain} testId="stat-daily">
        <DailyChart days={r.days} />
      </Card>

      <div className="grid gap-3 sm:grid-cols-2">
        <Card title={T.trendTitle} explain={T.trendExplain} testId="stat-trend">
          {r.trend ? (
            <>
              <p className="text-xl font-bold">{T.trend(r.trend.shared, r.trend.prevCorrect, r.trend.curCorrect)}</p>
              <p className="text-base">{T.trendDates(r.trend.prevDate, r.trend.curDate)}</p>
            </>
          ) : (
            <p className="text-lg">{T.noTrend}</p>
          )}
          <h3 className="mt-2 text-base font-bold">{T.historyTitle}</h3>
          {r.assessments.length ? (
            <ul className="flex max-h-48 flex-col gap-1 overflow-auto text-base" data-testid="assessment-history" tabIndex={0} aria-label={T.historyTitle}>
              {r.assessments.map((a) => (
                <li key={a.id}>
                  {T.date(a.date)} · {T.assessmentType[a.type]} · <span className="num font-bold">{T.assessmentRow(a.correct, a.length)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-base">{T.noAssessments}</p>
          )}
        </Card>

        <Card title={T.accuracyTitle} explain={T.accuracyExplain} testId="stat-accuracy">
          {r.accuracy.length ? (
            <ul className="flex flex-col gap-1 text-lg">
              {r.accuracy.map((a) => (
                <li key={a.group} data-group={a.group}>
                  {T.groups[a.group]}: <span className="num font-bold">{T.accuracy(a.correct, a.asked)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-lg">{T.noData}</p>
          )}
        </Card>

        <Card title={T.timingTitle} explain={T.timingExplain} testId="stat-timing">
          {(['numpad', 'keyboard'] as const).map((t) => {
            const x = r.timing[t];
            return (
              <div key={t} className="flex flex-col gap-1" data-input={t}>
                <h3 className="text-base font-bold">{T.inputTypes[t]}</h3>
                <p className="text-lg" data-testid={`median-${t}`}>
                  {x.median === null ? T.notEnough : T.median(x.median)}
                </p>
                {x.buckets && (
                  <ul className="grid grid-cols-2 gap-1 text-base">
                    {x.buckets.map((n, i) => (
                      <li key={i}>
                        {T.buckets[i]}: <span className="num font-bold">{T.bucketCount(n)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </Card>

        <Card title={T.errorsTitle} explain={T.errorsExplain} testId="stat-errors">
          {r.errors.length ? (
            <ul className="flex flex-col gap-2 text-lg">
              {r.errors.map((e) => (
                <li key={e.kind} data-kind={e.kind}>
                  <span className="font-bold">{T.errorKinds[e.kind]}</span>
                  <ul className="text-base">
                    {e.examples.map((x, i) => (
                      <li key={i}>{T.errorExample(x.a, x.b, x.answer)}</li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-lg">{T.noErrors}</p>
          )}
        </Card>

        <Card title={T.strengthenTitle} explain={T.strengthenExplain} testId="stat-strengthen">
          {r.strengthen.length ? (
            <ul className="flex flex-wrap gap-2 text-xl font-bold">
              {r.strengthen.map((k) => {
                const [a, b] = parsePairKey(k);
                return (
                  <li key={k} className="num rounded-2xl border border-line px-3 py-1">
                    {T.pair(a, b)}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-lg">{T.noStrengthen}</p>
          )}
        </Card>

        <Card title={T.homeTitle} testId="stat-home">
          <p className="text-xl">{act.kind === 'buttons' ? T.homeButtons(act.total, act.rows) : T.homeSkip(act.step, act.to)}</p>
        </Card>
      </div>
    </main>
  );
}
