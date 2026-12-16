import type { ThemeId } from '../domain/types';

const S = '#0f172a';

/** כוכבים קבועים (בלי אקראיות – אותה תמונה בכל טעינה) */
const STARS: Array<[number, number, number]> = [
  [20, 18, 1.4], [58, 34, 1], [96, 12, 1.6], [140, 28, 1], [182, 16, 1.3], [226, 36, 1], [262, 14, 1.5], [300, 30, 1.1], [40, 60, 1], [280, 58, 1.2], [120, 52, 0.9], [200, 62, 1],
];

function Stars({ color = '#e2e8f0' }: { color?: string }) {
  return (
    <g fill={color}>
      {STARS.map(([x, y, r]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r={r} />
      ))}
    </g>
  );
}

/** מחנה האימונים: מסלול לילי עם דגלים */
function Bootcamp() {
  return (
    <g>
      <rect width="320" height="180" fill="#0b1324" />
      <Stars />
      <path d="M0 120h320v60H0z" fill="#064e3b" />
      <path d="M130 120L60 180h200l-70-60z" fill="#1e293b" />
      <path d="M160 124v8m0 8v10m0 10v14" stroke="#fde68a" strokeWidth="3" strokeLinecap="round" />
      {[
        [96, 132, '#f43f5e'],
        [224, 132, '#22d3ee'],
        [70, 152, '#f59e0b'],
        [250, 152, '#10b981'],
      ].map(([x, y, c]) => (
        <g key={`${x}`} stroke={S} strokeWidth="2" strokeLinejoin="round">
          <path d={`M${x} ${y}v-30`} />
          <path d={`M${x} ${Number(y) - 30}l16 5-16 5z`} fill={String(c)} />
        </g>
      ))}
      <path d="M0 120l40-14 40 10 50-16 50 14 50-12 50 12 40-8v14H0z" fill="#065f46" />
    </g>
  );
}

/** מצפה החלל: כוכב לכת וחלליות */
function SciFi() {
  return (
    <g>
      <rect width="320" height="180" fill="#0f0a24" />
      <Stars color="#c4b5fd" />
      <circle cx="226" cy="78" r="40" fill="#7c3aed" stroke={S} strokeWidth="3" />
      <path d="M200 64c10 4 30 2 44-6M196 88c16 6 40 4 58-8" stroke="#a78bfa" strokeWidth="4" fill="none" strokeLinecap="round" />
      <ellipse cx="226" cy="78" rx="66" ry="12" fill="none" stroke="#22d3ee" strokeWidth="3" transform="rotate(-14 226 78)" />
      <g stroke={S} strokeWidth="2.5" strokeLinejoin="round">
        <path d="M60 60l30-10-6 14 6 14-30-10-10 4 4-6-4-6z" fill="#e2e8f0" />
        <circle cx="78" cy="58" r="3" fill="#22d3ee" />
        <path d="M118 112l20-6-4 9 4 9-20-6-6 2 2-4-2-4z" fill="#f0abfc" />
      </g>
      <path d="M0 150c60-14 120-14 180-4s100 10 140 0v34H0z" fill="#1e1b4b" />
      <path d="M40 150v-16m-6 0h12M270 148v-22m-4 0h8" stroke="#a78bfa" strokeWidth="3" strokeLinecap="round" />
    </g>
  );
}

/** יער הקסם: טירה וחד־קרן */
function Fantasy() {
  return (
    <g>
      <rect width="320" height="180" fill="#1a0b2e" />
      <Stars color="#fbcfe8" />
      <circle cx="270" cy="34" r="16" fill="#fef3c7" />
      <g stroke={S} strokeWidth="2.5" strokeLinejoin="round">
        <path d="M150 130V78h14v-8h10v8h12v-8h10v8h14v52z" fill="#a21caf" />
        <path d="M140 130V66l10-14 10 14v64zM196 130V66l10-14 10 14v64z" fill="#86198f" />
        <path d="M172 130v-22a8 8 0 0 1 16 0v22z" fill="#1a0b2e" />
      </g>
      {/* חד־קרן */}
      <g stroke={S} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round">
        <path d="M58 138v14M84 138v14M64 138v14M90 138v12" />
        <ellipse cx="74" cy="132" rx="22" ry="12" fill="#f8fafc" />
        <path d="M92 128l10-18c4-2 10 2 8 6l-8 12z" fill="#f8fafc" />
        <path d="M106 112l8-16-2 18z" fill="#fde047" />
        <path d="M54 128c-8 0-10 8-6 12" fill="none" stroke="#f0abfc" strokeWidth="4" />
      </g>
      <path d="M0 150c40-10 80-8 120 0s120 8 200-4v34H0z" fill="#3b0764" />
      {[24, 250, 290].map((x) => (
        <path key={x} d={`M${x} 154l14-40 14 40z`} fill="#14532d" stroke={S} strokeWidth="2" strokeLinejoin="round" />
      ))}
    </g>
  );
}

/** אצטדיון השיאים: מגרש וכדור */
function Sports() {
  return (
    <g>
      <rect width="320" height="180" fill="#0c1a2b" />
      <Stars />
      {[40, 280].map((x) => (
        <g key={x} stroke={S} strokeWidth="2.5">
          <path d={`M${x} 110V40`} />
          <rect x={x - 14} y="28" width="28" height="14" rx="3" fill="#fde68a" />
        </g>
      ))}
      <path d="M90 110h140l70 70H20z" fill="#15803d" stroke={S} strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M160 110v70M60 150h200" stroke="#bbf7d0" strokeWidth="2.5" />
      <ellipse cx="160" cy="146" rx="26" ry="8" fill="none" stroke="#bbf7d0" strokeWidth="2.5" />
      <g stroke={S} strokeWidth="2.5" strokeLinejoin="round">
        <circle cx="214" cy="132" r="13" fill="#f8fafc" />
        <path d="M214 126l5 4-2 6h-6l-2-6z" fill={S} />
      </g>
      <path d="M0 110h90L0 180zM320 110h-90l90 70z" fill="#1e3a5f" />
    </g>
  );
}

const SCENES: Record<ThemeId, () => React.JSX.Element> = { default_bootcamp: Bootcamp, sci_fi: SciFi, fantasy: Fantasy, sports: Sports };

/** תמונת עולם (תצוגה מקדימה ורקע). דקורטיבית – התיאור מופיע בטקסט שליד התמונה. */
export function WorldScene({ world, className = '', fit = 'slice' }: { world: ThemeId; className?: string; fit?: 'slice' | 'meet' }) {
  const Scene = SCENES[world];
  return (
    <svg viewBox="0 0 320 180" className={className} aria-hidden="true" preserveAspectRatio={fit === 'slice' ? 'xMidYMid slice' : 'xMidYMax meet'} data-scene={world}>
      <Scene />
    </svg>
  );
}
