/** גביע מאויר (SVG מקורי). */
export function Trophy({ size = 120, className = '' }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="trophy-cup" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fde68a" />
          <stop offset="1" stopColor="#f59e0b" />
        </linearGradient>
      </defs>
      <ellipse cx="60" cy="108" rx="34" ry="5" fill="#000" opacity=".25" />
      <path d="M34 18h52v16c0 17-11.6 30-26 30S34 51 34 34z" fill="url(#trophy-cup)" stroke="#fef3c7" strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M34 24H22c0 14 7 22 16 24M86 24h12c0 14-7 22-16 24" fill="none" stroke="#fbbf24" strokeWidth="4" strokeLinecap="round" />
      <path d="M52 30l16 16M68 30L52 46" stroke="#78350f" strokeWidth="5" strokeLinecap="round" />
      <rect x="53" y="63" width="14" height="16" fill="#f59e0b" />
      <rect x="40" y="79" width="40" height="12" rx="4" fill="#fbbf24" stroke="#fef3c7" strokeWidth="2" />
      <rect x="35" y="91" width="50" height="12" rx="4" fill="#b45309" />
      <circle cx="44" cy="26" r="3" fill="#fff" opacity=".7" />
    </svg>
  );
}
