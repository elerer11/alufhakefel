import type { ReactNode } from 'react';
import type { AccessoryId, KifliStage, ThemeId } from '../domain/types';
import { resolveLook, type LookItem } from '../domain/kifli';
import { strings } from '../content/strings';

export type KifliPose = 'curious' | 'thinking' | 'pointing' | 'happy';

/** קו מתאר אחיד לכל הדמות */
const S = '#0f172a';
const W = 3;

/** נקודות עיגון לאביזרים, לכל שלב */
interface Anchors {
  /** מרכז הראש ורוחבו (חצי) וקצה הראש העליון */
  cx: number;
  top: number;
  half: number;
  eyeY: number;
  eyeL: number;
  eyeR: number;
  chest: [number, number];
  back: [number, number];
}

const ANCHORS: Record<KifliStage, Anchors> = {
  1: { cx: 60, top: 30, half: 19, eyeY: 62, eyeL: 50, eyeR: 70, chest: [60, 90], back: [60, 74] },
  2: { cx: 60, top: 33, half: 19, eyeY: 54, eyeL: 51, eyeR: 69, chest: [60, 92], back: [60, 66] },
  3: { cx: 60, top: 43, half: 22, eyeY: 63, eyeL: 50, eyeR: 70, chest: [60, 92], back: [60, 76] },
  4: { cx: 60, top: 43, half: 22, eyeY: 63, eyeL: 50, eyeR: 70, chest: [60, 92], back: [60, 76] },
  5: { cx: 60, top: 29, half: 14, eyeY: 44, eyeL: 54, eyeR: 66, chest: [60, 84], back: [60, 70] },
  6: { cx: 60, top: 27, half: 17, eyeY: 44, eyeL: 52, eyeR: 68, chest: [60, 88], back: [60, 72] },
};

/** עיניים לפי תנוחה. קיפלי לעולם לא עצוב: אין גבות מוטות למטה ואין פה עצוב. */
function Eyes({ a, pose, r = 5.5 }: { a: Anchors; pose: KifliPose; r?: number }) {
  if (pose === 'happy') {
    return (
      <g fill="none" stroke={S} strokeWidth={W} strokeLinecap="round">
        <path d={`M${a.eyeL - 4.5} ${a.eyeY + 1}q4.5 -6 9 0`} />
        <path d={`M${a.eyeR - 4.5} ${a.eyeY + 1}q4.5 -6 9 0`} />
      </g>
    );
  }
  // אישונים: סקרן – ישר, חושב – למעלה, מצביע – לכיוון היד (שמאלה, אל התרגיל)
  const dx = pose === 'pointing' ? -2 : pose === 'thinking' ? 1.2 : 0;
  const dy = pose === 'thinking' ? -2.2 : pose === 'curious' ? -0.6 : 0.4;
  return (
    <g>
      {[a.eyeL, a.eyeR].map((x) => (
        <g key={x}>
          <circle cx={x} cy={a.eyeY} r={r} fill="#fff" stroke={S} strokeWidth={2.5} />
          <circle cx={x + dx} cy={a.eyeY + dy} r={r * 0.48} fill={S} />
          <circle cx={x + dx + 1} cy={a.eyeY + dy - 1.2} r={r * 0.15} fill="#fff" />
        </g>
      ))}
      {pose === 'curious' && (
        <g fill="none" stroke={S} strokeWidth={2} strokeLinecap="round">
          <path d={`M${a.eyeL - 5} ${a.eyeY - r - 4}q5 -3 10 0`} />
          <path d={`M${a.eyeR - 5} ${a.eyeY - r - 5}q5 -3 10 0`} />
        </g>
      )}
    </g>
  );
}

function Beak({ x, y, pose, color = '#f59e0b' }: { x: number; y: number; pose: KifliPose; color?: string }) {
  if (pose === 'happy') {
    return (
      <g stroke={S} strokeWidth={2} strokeLinejoin="round">
        <path d={`M${x - 6} ${y}l6 -2 6 2z`} fill={color} />
        <path d={`M${x - 5} ${y + 1}l5 5 5 -5z`} fill="#fb923c" />
      </g>
    );
  }
  return <path d={`M${x - 6} ${y}l6 7 6 -7z`} fill={color} stroke={S} strokeWidth={2} strokeLinejoin="round" />;
}

/** בועות מחשבה קטנות – בלי טקסט */
function ThinkDots({ x, y }: { x: number; y: number }) {
  return (
    <g fill="#e2e8f0" stroke={S} strokeWidth={1.5}>
      <circle cx={x} cy={y} r={2.5} />
      <circle cx={x + 6} cy={y - 7} r={3.5} />
      <circle cx={x + 14} cy={y - 16} r={5} />
    </g>
  );
}

/** כנפיים קטנות של אפרוח לפי תנוחה */
function ChickWings({ pose, y }: { pose: KifliPose; y: number }) {
  const fill = '#facc15';
  const common = { fill, stroke: S, strokeWidth: W, strokeLinejoin: 'round' as const };
  const left =
    pose === 'pointing' ? (
      <path d={`M30 ${y}c-8 -2 -18 -4 -24 -6c4 6 12 10 22 12z`} {...common} />
    ) : pose === 'happy' ? (
      <path d={`M30 ${y}c-8 -6 -12 -16 -10 -22c6 4 12 12 14 20z`} {...common} />
    ) : (
      <path d={`M30 ${y - 4}c-8 2 -10 12 -4 18c4 -4 6 -10 6 -16z`} {...common} />
    );
  const right =
    pose === 'happy' ? (
      <path d={`M90 ${y}c8 -6 12 -16 10 -22c-6 4 -12 12 -14 20z`} {...common} />
    ) : pose === 'thinking' ? (
      <path d={`M88 ${y - 2}c6 -6 0 -14 -10 -14c2 6 6 10 10 14z`} {...common} />
    ) : (
      <path d={`M90 ${y - 4}c8 2 10 12 4 18c-4 -4 -6 -10 -6 -16z`} {...common} />
    );
  return (
    <g>
      {left}
      {right}
    </g>
  );
}

function Body({ stage, pose }: { stage: KifliStage; pose: KifliPose }) {
  const a = ANCHORS[stage];
  switch (stage) {
    case 1:
      // ביצה עם סדק ועיניים שמציצות
      return (
        <g>
          <ellipse cx="60" cy="68" rx="30" ry="38" fill="#fef3c7" stroke={S} strokeWidth={W} />
          <path d="M42 44l6 5 6-6 6 6 6-6 6 5 5-3" fill="none" stroke={S} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />
          <circle cx="44" cy="92" r="3" fill="#fde68a" />
          <circle cx="76" cy="44" r="2.5" fill="#fde68a" />
          <Eyes a={a} pose={pose} r={5} />
          {pose === 'happy' && <path d="M54 72q6 5 12 0" fill="none" stroke={S} strokeWidth={2.5} strokeLinecap="round" />}
        </g>
      );
    case 2:
      // אפרוח שמציץ מהקליפה
      return (
        <g>
          <circle cx="60" cy="58" r="25" fill="#fde047" stroke={S} strokeWidth={W} />
          <path d="M58 33c-2-6 2-9 5-7" fill="none" stroke={S} strokeWidth={2.5} strokeLinecap="round" />
          <Eyes a={a} pose={pose} r={5} />
          <Beak x={60} y={63} pose={pose} />
          {pose === 'pointing' && <path d="M38 72c-8-2-16-2-22-6c4 8 12 12 22 12z" fill="#facc15" stroke={S} strokeWidth={W} strokeLinejoin="round" />}
          <path d="M28 74l8 7 8-8 8 8 8-8 8 8 8-8 8 7 8-6v18c0 10-14 16-32 16s-32-6-32-16z" fill="#fef3c7" stroke={S} strokeWidth={W} strokeLinejoin="round" />
        </g>
      );
    case 3:
    case 4:
      return (
        <g>
          <ellipse cx="60" cy="76" rx="32" ry="32" fill="#fde047" stroke={S} strokeWidth={W} />
          <path d="M58 44c-2-6 3-9 6-6" fill="none" stroke={S} strokeWidth={2.5} strokeLinecap="round" />
          <ChickWings pose={pose} y={84} />
          <path d="M48 106v6m-4 0h8M72 106v6m-4 0h8" stroke="#f59e0b" strokeWidth={3} strokeLinecap="round" />
          <Eyes a={a} pose={pose} />
          <Beak x={60} y={72} pose={pose} />
          {stage === 3 && (
            // זכוכית מגדלת
            <g>
              <path d="M96 96l12 12" stroke="#78350f" strokeWidth={5} strokeLinecap="round" />
              <circle cx="90" cy="90" r="9" fill="#bae6fd" fillOpacity="0.7" stroke={S} strokeWidth={W} />
            </g>
          )}
          {stage === 4 && (
            <g>
              {/* ספר */}
              <path d="M78 92l14-4v16l-14 4z" fill="#38bdf8" stroke={S} strokeWidth={2.5} strokeLinejoin="round" />
              <path d="M92 88l12 4v16l-12-4z" fill="#0ea5e9" stroke={S} strokeWidth={2.5} strokeLinejoin="round" />
            </g>
          )}
        </g>
      );
    case 5:
      // נשר צעיר שפורש כנפיים
      return (
        <g>
          <path
            d={pose === 'happy' ? 'M44 70c-14-8-26-24-36-40c12 2 22 8 30 14c-4-8-4-14-2-20c8 8 12 22 14 34z' : 'M44 66c-14-2-28 0-38 6c10 4 20 6 28 6c-8 4-14 10-16 16c12-2 22-10 28-18z'}
            fill="#a16207"
            stroke={S}
            strokeWidth={W}
            strokeLinejoin="round"
          />
          <path
            d={pose === 'happy' ? 'M76 70c14-8 26-24 36-40c-12 2-22 8-30 14c4-8 4-14 2-20c-8 8-12 22-14 34z' : pose === 'pointing' ? 'M76 66c14 0 28 4 38 10c-10 4-20 4-28 2c6 4 10 10 10 16c-10-2-18-10-22-18z' : 'M76 66c14-2 28 0 38 6c-10 4-20 6-28 6c8 4 14 10 16 16c-12-2-22-10-28-18z'}
            fill="#a16207"
            stroke={S}
            strokeWidth={W}
            strokeLinejoin="round"
          />
          <ellipse cx="60" cy="78" rx="22" ry="27" fill="#ca8a04" stroke={S} strokeWidth={W} />
          <path d="M50 104v8m-4 0h8M70 104v8m-4 0h8" stroke="#f59e0b" strokeWidth={3} strokeLinecap="round" />
          <circle cx="60" cy="46" r="17" fill="#f8fafc" stroke={S} strokeWidth={W} />
          <Eyes a={a} pose={pose} r={4.8} />
          <path d="M55 51h10c0 6-3 10-6 11c1-3 0-5-4-6z" fill="#f59e0b" stroke={S} strokeWidth={2} strokeLinejoin="round" />
        </g>
      );
    case 6:
      // דרקון כפל ידידותי עם אור עדין
      return (
        <g>
          <circle cx="60" cy="66" r="48" fill="#22d3ee" fillOpacity="0.12" />
          <path d="M40 72c-16-10-28-28-30-40c10 4 16 10 20 16c0-8 4-14 8-18c2 10 4 24 6 36z" fill="#2dd4bf" stroke={S} strokeWidth={W} strokeLinejoin="round" />
          <path d="M80 72c16-10 28-28 30-40c-10 4-16 10-20 16c0-8-4-14-8-18c-2 10-4 24-6 36z" fill="#2dd4bf" stroke={S} strokeWidth={W} strokeLinejoin="round" />
          <path d="M80 98c14 4 22 0 26-8c2 6-2 14-10 16" fill="none" stroke={S} strokeWidth={W} strokeLinecap="round" />
          <path d="M80 98c14 4 22 0 26-8" fill="none" stroke="#14b8a6" strokeWidth={1} />
          <ellipse cx="60" cy="84" rx="24" ry="24" fill="#14b8a6" stroke={S} strokeWidth={W} />
          <ellipse cx="60" cy="88" rx="13" ry="15" fill="#99f6e4" stroke={S} strokeWidth={2} />
          {pose === 'pointing' && <path d="M38 84c-8-2-14-6-18-10c2 8 8 12 16 14z" fill="#14b8a6" stroke={S} strokeWidth={W} strokeLinejoin="round" />}
          <path d="M46 30l-4-12 10 8zM74 30l4-12-10 8z" fill="#fbbf24" stroke={S} strokeWidth={2.5} strokeLinejoin="round" />
          <ellipse cx="60" cy="46" rx="22" ry="19" fill="#2dd4bf" stroke={S} strokeWidth={W} />
          <Eyes a={a} pose={pose} r={5.5} />
          <circle cx="55" cy="56" r="1.6" fill={S} />
          <circle cx="65" cy="56" r="1.6" fill={S} />
          {pose === 'happy' ? <path d="M52 60q8 6 16 0" fill="none" stroke={S} strokeWidth={2.5} strokeLinecap="round" /> : <path d="M54 61q6 2 12 0" fill="none" stroke={S} strokeWidth={2} strokeLinecap="round" />}
        </g>
      );
  }
}

/** ציור פריט לבוש לפי נקודות העיגון */
function Item({ it, a }: { it: LookItem; a: Anchors }) {
  const { cx, top, half } = a;
  let el: ReactNode = null;
  switch (it.id) {
    case 'birthday_hat':
      el = (
        <g stroke={S} strokeWidth={2.5} strokeLinejoin="round">
          <path d={`M${cx - 11} ${top + 5}L${cx + 3} ${top - 22}L${cx + 12} ${top + 5}z`} fill="#f472b6" />
          <path d={`M${cx - 6} ${top - 4}l12 3M${cx - 2} ${top - 13}l8 2`} stroke="#fef3c7" strokeWidth={2.5} />
          <circle cx={cx + 3} cy={top - 23} r={3.5} fill="#fde047" />
        </g>
      );
      break;
    case 'gold_crown':
      el = <path d={`M${cx - 13} ${top + 4}l-1 -15 7 7 7 -11 7 11 7 -7 -1 15z`} fill="#fbbf24" stroke={S} strokeWidth={2.5} strokeLinejoin="round" />;
      break;
    case 'wisdom_glasses':
      el = (
        <g fill="#bfdbfe" fillOpacity={0.35} stroke={S} strokeWidth={2.5}>
          <circle cx={a.eyeL} cy={a.eyeY} r={7.5} />
          <circle cx={a.eyeR} cy={a.eyeY} r={7.5} />
          <path d={`M${a.eyeL + 7.5} ${a.eyeY}h${a.eyeR - a.eyeL - 15}`} fill="none" />
        </g>
      );
      break;
    case 'sword_badge': {
      const [x, y] = a.chest;
      el = (
        <g stroke={S} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round">
          <path d={`M${x - 7} ${y - 8}h14v6c0 6-4 9-7 10c-3-1-7-4-7-10z`} fill="#e2e8f0" />
          <path d={`M${x} ${y - 6}v11M${x - 3} ${y - 2}h6`} fill="none" />
        </g>
      );
      break;
    }
    case 'magic_wings': {
      const [x, y] = a.back;
      el = (
        <g fill="#c4b5fd" fillOpacity={0.75} stroke={S} strokeWidth={2.5} strokeLinejoin="round">
          <path d={`M${x - 22} ${y}c-18 -14 -30 -10 -32 0c-2 12 14 18 32 8z`} />
          <path d={`M${x + 22} ${y}c18 -14 30 -10 32 0c2 12 -14 18 -32 8z`} />
        </g>
      );
      break;
    }
    case 'bootcamp_headband':
      el = (
        <g stroke={S} strokeWidth={2.5} strokeLinejoin="round">
          <rect x={cx - half} y={top + 6} width={half * 2} height={6} rx={3} fill="#10b981" />
          <path d={`M${cx + half - 2} ${top + 9}l9 5 -2 -8z`} fill="#10b981" />
        </g>
      );
      break;
    case 'sports_band':
      el = (
        <g stroke={S} strokeWidth={2.5}>
          <rect x={cx - half} y={top + 6} width={half * 2} height={7} rx={3.5} fill="#f59e0b" />
          <path d={`M${cx - half + 4} ${top + 9.5}h${half * 2 - 8}`} stroke="#fff" strokeWidth={1.5} />
        </g>
      );
      break;
    case 'scifi_antenna':
      el = (
        <g stroke={S} strokeWidth={2.5} strokeLinecap="round">
          <path d={`M${cx + 4} ${top + 2}l6 -14`} fill="none" />
          <circle cx={cx + 10} cy={top - 13} r={3.5} fill="#22d3ee" />
        </g>
      );
      break;
    case 'scifi_visor':
      el = <rect x={a.eyeL - 9} y={a.eyeY - 6} width={a.eyeR - a.eyeL + 18} height={12} rx={6} fill="#22d3ee" fillOpacity={0.35} stroke={S} strokeWidth={2.5} />;
      break;
    case 'wizard_hat':
      el = (
        <g stroke={S} strokeWidth={2.5} strokeLinejoin="round">
          <path d={`M${cx - 15} ${top + 5}h30c-6 -4 -9 -14 -10 -24c-1 -4 4 -8 8 -6c-6 -4 -14 0 -16 8c-2 8 -6 16 -12 22z`} fill="#7c3aed" />
          <path d={`M${cx - 2} ${top - 8}l1.5 3 3 .5 -2.2 2 .6 3 -2.9 -1.5 -2.9 1.5 .6 -3 -2.2 -2 3 -.5z`} fill="#fde047" strokeWidth={1} />
        </g>
      );
      break;
  }
  return <g data-item={it.id}>{el}</g>;
}

/**
 * קיפלי (סעיף 8.3): שישה שלבים עם צללית ייחודית, ארבע תנוחות, אביזרים ואביזר עולם.
 * SVG וקטורי בקו מתאר אחיד, בלי טקסט בתוך הדמות. קיפלי לעולם לא עצוב.
 */
export function Kifli({
  stage = 1,
  pose = 'curious',
  size = 96,
  label = strings.app.kifli,
  equipped = [],
  world,
  decorative = false,
}: {
  stage?: KifliStage;
  pose?: KifliPose;
  size?: number;
  label?: string;
  equipped?: readonly AccessoryId[];
  world?: ThemeId;
  decorative?: boolean;
}) {
  const a = ANCHORS[stage];
  const look = world ? resolveLook(equipped, world) : resolveLook(equipped, 'default_bootcamp').filter((x) => x.kind === 'accessory');
  const behind = look.filter((x) => x.slot === 'back');
  const front = look.filter((x) => x.slot !== 'back');
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      className="kifli shrink-0 overflow-visible"
      data-stage={stage}
      data-pose={pose}
      {...(decorative ? { 'aria-hidden': true } : { role: 'img', 'aria-label': label })}
    >
      {behind.map((it) => (
        <Item key={it.id} it={it} a={a} />
      ))}
      <Body stage={stage} pose={pose} />
      {front.map((it) => (
        <Item key={it.id} it={it} a={a} />
      ))}
      {pose === 'thinking' && <ThinkDots x={a.cx + a.half + 8} y={a.top + 6} />}
    </svg>
  );
}
