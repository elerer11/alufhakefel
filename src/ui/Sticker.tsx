import type { ReactNode } from 'react';
import { strings } from '../content/strings';
import { stickerDay, stickerShape } from '../domain/kifli';

const S = '#0f172a';


const SHAPES: Array<{ bg: string; draw: ReactNode }> = [
  { bg: '#fde68a', draw: <path d="M32 12l6 13 14 2-10 10 3 14-13-7-13 7 3-14-10-10 14-2z" fill="#f59e0b" stroke={S} strokeWidth={2.5} strokeLinejoin="round" /> },
  { bg: '#a5f3fc', draw: <path d="M20 20l24 24M44 20L20 44" stroke={S} strokeWidth={7} strokeLinecap="round" /> },
  {
    bg: '#ddd6fe',
    draw: (
      <g stroke={S} strokeWidth={2.5} strokeLinejoin="round">
        <path d="M32 10c8 6 10 18 6 30H26c-4-12-2-24 6-30z" fill="#f8fafc" />
        <circle cx="32" cy="26" r="4" fill="#38bdf8" />
        <path d="M26 40l-6 8h8zM38 40l6 8h-8z" fill="#f43f5e" />
      </g>
    ),
  },
  { bg: '#fef08a', draw: <path d="M36 10L20 36h10l-4 18 18-28H34z" fill="#facc15" stroke={S} strokeWidth={2.5} strokeLinejoin="round" /> },
  {
    bg: '#c7d2fe',
    draw: (
      <g stroke={S} strokeWidth={2.5}>
        <circle cx="32" cy="32" r="12" fill="#a78bfa" />
        <ellipse cx="32" cy="32" rx="22" ry="6" fill="none" transform="rotate(-18 32 32)" />
      </g>
    ),
  },
  {
    bg: '#fed7aa',
    draw: (
      <g stroke={S} strokeWidth={2.5} strokeLinejoin="round">
        <path d="M22 14h20v10c0 8-4 12-10 12s-10-4-10-12z" fill="#fbbf24" />
        <path d="M28 36h8v8h-8zM24 48h16v4H24z" fill="#f59e0b" />
      </g>
    ),
  },
  { bg: '#bbf7d0', draw: <path d="M20 24l6-8h12l6 8-12 24z" fill="#34d399" stroke={S} strokeWidth={2.5} strokeLinejoin="round" /> },
  {
    bg: '#fbcfe8',
    draw: (
      <g fill="none" strokeWidth={5} strokeLinecap="round">
        <path d="M14 42a18 18 0 0 1 36 0" stroke="#f43f5e" />
        <path d="M20 42a12 12 0 0 1 24 0" stroke="#f59e0b" />
        <path d="M26 42a6 6 0 0 1 12 0" stroke="#10b981" />
      </g>
    ),
  },
];

export function Sticker({ id, size = 64 }: { id: string; size?: number }) {
  const shape = stickerShape(id, SHAPES.length);
  const k = SHAPES[shape]!;
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" role="img" aria-label={strings.kifliPage.sticker(strings.kifliPage.stickerNames[shape]!, stickerDay(id))}>
      <circle cx="32" cy="32" r="29" fill={k.bg} stroke="#fff" strokeWidth={3} />
      {k.draw}
    </svg>
  );
}
