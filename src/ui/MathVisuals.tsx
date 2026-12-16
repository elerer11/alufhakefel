import { useId } from 'react';
/**
 * ייצוגים חזותיים אחידים. מוסכמה קבועה: a × b = a שורות/קבוצות של b.
 * כל ציור הוא SVG עם תיאור טקסטואלי (role="img" + aria-label), כך שיש חלופה לקורא מסך.
 */
const ITEM = 22;
const GAP = 6;
const GROUP_GAP = 10;

/** מערך: rows שורות של cols. emptyRows – שורות ריקות מסומנות בדפוס קווים (נגיש לעיוורי צבעים). */
export function ArrayGrid({ rows, cols, emptyRows = 0, highlightRows = 0, highlightLast = false, label, size = ITEM, color = 'var(--cyan-2)' }: { rows: number; cols: number; emptyRows?: number; highlightRows?: number; highlightLast?: boolean; label: string; size?: number; color?: string }) {
  const patternId = useId();
  const total = rows + emptyRows;
  const highlighted = (r: number) => (highlightLast ? r >= rows - highlightRows : r < highlightRows);
  // קיבוץ בחמישיות במערכים גדולים
  const gx = (c: number) => c * (size + GAP) + (cols > 5 && c >= 5 ? GROUP_GAP : 0);
  const gy = (r: number) => r * (size + GAP) + (total > 5 && r >= 5 ? GROUP_GAP : 0);
  const w = gx(cols - 1) + size + 4;
  const h = gy(total - 1) + size + 4;
  return (
    <svg viewBox={`-2 -2 ${w} ${h}`} width={Math.min(w, 360)} role={label ? 'img' : undefined} aria-label={label || undefined} aria-hidden={label ? undefined : true} className="mx-auto block max-w-full">
      <defs>
        <pattern id={patternId} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="6" height="6" fill="transparent" />
          <line x1="0" y1="0" x2="0" y2="6" stroke="var(--amber)" strokeWidth="2" />
        </pattern>
      </defs>
      {Array.from({ length: total }, (_, r) => (
        <g key={r} data-row={r}>
          {r >= rows ? (
            <rect x={-1} y={gy(r) - 1} width={w - 2} height={size + 2} rx={6} fill={`url(#${patternId})`} stroke="var(--amber)" strokeDasharray="4 3" />
          ) : (
            Array.from({ length: cols }, (_, c) => (
              <circle key={c} cx={gx(c) + size / 2} cy={gy(r) + size / 2} r={size / 2 - 1} fill={highlighted(r) ? 'var(--amber)' : color} stroke="var(--ink)" strokeOpacity={0.35} />
            ))
          )}
        </g>
      ))}
    </svg>
  );
}

/** קבוצות שוות: groups צלחות, בכל אחת perGroup פריטים. hidden – מסתירים את מספר הפריטים בקבוצה. */
export function EqualGroups({ groups, perGroup, label, hidePerGroup }: { groups: number; perGroup: number; label: string; hidePerGroup?: boolean }) {
  const perRow = Math.min(groups, 4);
  const plate = 92;
  const rowsN = Math.ceil(groups / perRow);
  const w = perRow * (plate + 10);
  const h = rowsN * (plate + 10);
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width={Math.min(w, 420)} role={label ? 'img' : undefined} aria-label={label || undefined} aria-hidden={label ? undefined : true} className="mx-auto block max-w-full">
      {Array.from({ length: groups }, (_, g) => {
        const x = (g % perRow) * (plate + 10) + plate / 2 + 5;
        const y = Math.floor(g / perRow) * (plate + 10) + plate / 2 + 5;
        return (
          <g key={g}>
            <circle cx={x} cy={y} r={plate / 2 - 2} fill="var(--surface-2)" stroke="var(--violet)" strokeWidth={3} />
            {hidePerGroup ? (
              <text x={x} y={y + 8} textAnchor="middle" fontSize={26} fontWeight={700} fill="var(--ink)">?</text>
            ) : (
              Array.from({ length: perGroup }, (_, i) => {
                const ang = (i / Math.max(1, perGroup)) * Math.PI * 2;
                const rr = perGroup === 1 ? 0 : 24;
                return <circle key={i} cx={x + Math.cos(ang) * rr} cy={y + Math.sin(ang) * rr} r={7} fill="var(--emerald)" stroke="var(--ink)" strokeOpacity={0.4} />;
              })
            )}
          </g>
        );
      })}
    </svg>
  );
}

/** ישר מספרים עם קשתות קפיצה: jumps קפיצות של size מ־0 */
export function NumberLine({ jumps, size, label, shownJumps }: { jumps: number; size: number; label: string; shownJumps?: number }) {
  const end = jumps * size;
  const W = 400;
  const pad = 16;
  const scale = (W - pad * 2) / Math.max(end, 1);
  const shown = shownJumps ?? jumps;
  return (
    <svg viewBox={`0 0 ${W} 110`} width={W} role="img" aria-label={label} className="mx-auto block max-w-full math-ltr">
      <line x1={pad} y1={80} x2={W - pad} y2={80} stroke="var(--ink)" strokeWidth={2} />
      {Array.from({ length: jumps + 1 }, (_, i) => (
        <g key={i}>
          <line x1={pad + i * size * scale} y1={72} x2={pad + i * size * scale} y2={88} stroke="var(--ink)" strokeWidth={2} />
          <text x={pad + i * size * scale} y={105} textAnchor="middle" fontSize={13} fill="var(--ink)" fontFamily="var(--font-mono)">
            {i <= shown ? i * size : ''}
          </text>
        </g>
      ))}
      {Array.from({ length: shown }, (_, i) => {
        const x1 = pad + i * size * scale;
        const x2 = pad + (i + 1) * size * scale;
        return <path key={i} d={`M ${x1} 72 Q ${(x1 + x2) / 2} ${72 - Math.min(55, (x2 - x1) * 0.6)} ${x2} 72`} fill="none" stroke="var(--fuchsia)" strokeWidth={3} />;
      })}
    </svg>
  );
}

/** סלסילות עם מספר פריטים בכל אחת (תחנת קבוצות שוות) */
export function Baskets({ counts, label }: { counts: number[]; label: string }) {
  const w = 96;
  const W = counts.length * (w + 10);
  const maxItems = Math.max(4, ...counts);
  const perRow = 4;
  const H = 40 + Math.ceil(maxItems / perRow) * 18;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width={Math.min(W, 420)} role="img" aria-label={label} className="mx-auto block max-w-full">
      {counts.map((n, i) => (
        <g key={i} transform={`translate(${i * (w + 10) + 5} 4)`}>
          <path d={`M 2 18 L ${w - 2} 18 L ${w - 12} ${H - 8} L 12 ${H - 8} Z`} fill="var(--surface-2)" stroke="var(--amber)" strokeWidth={3} />
          {Array.from({ length: n }, (_, k) => (
            <circle key={k} cx={20 + (k % perRow) * 19} cy={30 + Math.floor(k / perRow) * 18} r={7} fill="var(--emerald)" stroke="var(--ink)" strokeOpacity={0.4} />
          ))}
        </g>
      ))}
    </svg>
  );
}

/** חבילות של עשר (תחנת 1 ו־10) */
export function Bundles({ tens, label }: { tens: number; label: string }) {
  const bw = 30;
  const W = tens * (bw + 8);
  return (
    <svg viewBox={`0 0 ${Math.max(W, 40)} 80`} width={Math.min(Math.max(W, 40), 420)} role="img" aria-label={label} className="mx-auto block max-w-full">
      {Array.from({ length: tens }, (_, i) => (
        <g key={i} transform={`translate(${i * (bw + 8) + 4} 6)`}>
          {Array.from({ length: 10 }, (_, k) => (
            <rect key={k} x={k * 3} y={0} width={2} height={64} fill="var(--cyan-2)" />
          ))}
          <rect x={-1} y={28} width={bw + 1} height={8} rx={3} fill="var(--rose)" />
        </g>
      ))}
    </svg>
  );
}

/** זוגות (תחנת 2 ו־5): כל זוג שני עיגולים מחוברים */
export function Pairs({ n, label }: { n: number; label: string }) {
  const W = n * 34;
  return (
    <svg viewBox={`0 0 ${Math.max(W, 34)} 70`} width={Math.min(Math.max(W, 34), 420)} role="img" aria-label={label} className="mx-auto block max-w-full">
      {Array.from({ length: n }, (_, i) => (
        <g key={i} transform={`translate(${i * 34 + 4} 4)`}>
          <rect x={0} y={0} width={26} height={60} rx={10} fill="none" stroke="var(--violet)" strokeWidth={2} />
          <circle cx={13} cy={16} r={8} fill="var(--emerald)" />
          <circle cx={13} cy={44} r={8} fill="var(--emerald)" />
        </g>
      ))}
    </svg>
  );
}

/** משולש משפחה: המכפלה למעלה, שני הגורמים למטה */
export function FamilyTriangle({ a, b, label }: { a: number; b: number; label: string }) {
  return (
    <svg viewBox="0 0 220 170" width={220} role="img" aria-label={label} className="math-ltr mx-auto block max-w-full">
      <path d="M 110 12 L 208 158 L 12 158 Z" fill="var(--surface-2)" stroke="var(--violet)" strokeWidth={4} strokeLinejoin="round" />
      <text x={110} y={70} textAnchor="middle" fontSize={34} fontWeight={800} fill="var(--ink)" fontFamily="var(--font-mono)">{a * b}</text>
      <text x={62} y={145} textAnchor="middle" fontSize={30} fontWeight={800} fill="var(--ink)" fontFamily="var(--font-mono)">{a}</text>
      <text x={158} y={145} textAnchor="middle" fontSize={30} fontWeight={800} fill="var(--ink)" fontFamily="var(--font-mono)">{b}</text>
      <line x1={110} y1={88} x2={110} y2={150} stroke="var(--ink)" strokeOpacity={0.3} strokeWidth={2} />
    </svg>
  );
}

/** אפס צלחות – מסגרת ריקה עם תיאור */
export function NoPlates({ label }: { label: string }) {
  return (
    <svg viewBox="0 0 200 90" width={200} role="img" aria-label={label} className="mx-auto block max-w-full">
      <rect x={4} y={4} width={192} height={82} rx={14} fill="none" stroke="var(--ink)" strokeOpacity={0.4} strokeDasharray="6 6" strokeWidth={2} />
    </svg>
  );
}

/**
 * מערך מפוצל: rows שורות של cols, עם קו חיתוך אחרי split שורות.
 * החלק העליון והתחתון בצבעים ובמרקמים שונים (נגיש לעיוורי צבעים), עם סוגריים לכל חלק.
 * lightsOff – הפריטים כבויים (חיזוי בגשר הכפל).
 */
export function SplitArray({ rows, cols, split, label, lightsOff, size = 18 }: { rows: number; cols: number; split: number; label: string; lightsOff?: boolean; size?: number }) {
  const pid = useId();
  const gap = 5;
  const cut = 14;
  const gx = (c: number) => 34 + c * (size + gap) + (cols > 5 && c >= 5 ? 8 : 0);
  const gy = (r: number) => 6 + r * (size + gap) + (r >= split ? cut : 0);
  const W = gx(cols - 1) + size + 8;
  const H = gy(rows - 1) + size + 8;
  const brace = (y1: number, y2: number, color: string) => <path d={`M 22 ${y1} Q 12 ${y1} 12 ${(y1 + y2) / 2} Q 12 ${y2} 22 ${y2}`} fill="none" stroke={color} strokeWidth={3} />;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width={Math.min(W, 380)} role="img" aria-label={label} className="mx-auto block max-w-full">
      <defs>
        <pattern id={pid} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="5" height="5" fill="var(--violet)" />
          <line x1="0" y1="0" x2="0" y2="5" stroke="var(--ink)" strokeOpacity={0.5} strokeWidth="1.5" />
        </pattern>
      </defs>
      {brace(gy(0), gy(split - 1) + size, 'var(--cyan-2)')}
      {split < rows && brace(gy(split), gy(rows - 1) + size, 'var(--violet)')}
      {split > 0 && split < rows && <line x1={28} x2={W - 2} y1={gy(split) - cut / 2 - 1} y2={gy(split) - cut / 2 - 1} stroke="var(--amber)" strokeWidth={3} strokeDasharray="8 4" />}
      {Array.from({ length: rows }, (_, r) =>
        Array.from({ length: cols }, (_, c) => (
          <rect
            key={`${r}-${c}`}
            x={gx(c)}
            y={gy(r)}
            width={size}
            height={size}
            rx={r < split ? size / 2 : 4}
            fill={lightsOff ? 'var(--surface-2)' : r < split ? 'var(--cyan-2)' : `url(#${pid})`}
            stroke="var(--ink)"
            strokeOpacity={0.35}
          />
        )),
      )}
    </svg>
  );
}
