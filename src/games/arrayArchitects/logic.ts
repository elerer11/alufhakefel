/** אדריכלי החלל: מלבנים ממספר אריחים, צלעות 1–10 (סעיף 9.3.6). */
export interface Rect {
  rows: number;
  cols: number;
}

/** כל המלבנים (כולל מסובבים) עם צלעות בטווח */
export function allRectangles(n: number, maxSide = 10): Rect[] {
  const out: Rect[] = [];
  for (let r = 1; r <= maxSide; r++) if (n % r === 0 && n / r <= maxSide) out.push({ rows: r, cols: n / r });
  return out;
}

/** מלבנים שונים עד כדי סיבוב (rows ≤ cols) */
export function distinctRectangles(n: number, maxSide = 10): Rect[] {
  return allRectangles(n, maxSide).filter((r) => r.rows <= r.cols);
}

export type BuildCheck = { valid: true; rotatedOf: Rect | null; isNew: boolean } | { valid: false; reason: 'wrong_count' | 'side_out_of_range' };

/** מלבן תקין לעולם לא נפסל; מלבן מסובב מקבל הסבר על חוק החילוף ולא נספר כפתרון חדש */
export function checkRectangle(r: Rect, n: number, found: Rect[], maxSide = 10): BuildCheck {
  if (r.rows < 1 || r.cols < 1 || r.rows > maxSide || r.cols > maxSide) return { valid: false, reason: 'side_out_of_range' };
  if (r.rows * r.cols !== n) return { valid: false, reason: 'wrong_count' };
  const same = found.find((f) => f.rows === r.rows && f.cols === r.cols);
  const rotated = found.find((f) => f.rows === r.cols && f.cols === r.rows && f.rows !== f.cols);
  return { valid: true, rotatedOf: same ? null : (rotated ?? null), isNew: !same && !rotated };
}

/** מטרות עם מספיק פתרונות (לדרגה 3: לפחות 2 מלבנים שונים) */
export function targetsWithAtLeast(minDistinct: number, maxN = 100, maxSide = 10): number[] {
  const out: number[] = [];
  for (let n = 2; n <= maxN; n++) if (distinctRectangles(n, maxSide).length >= minDistinct) out.push(n);
  return out;
}

/** משימות סבב: דרגה 1 בונים לפי מידות, דרגה 2 מוצאים זוג, דרגה 3 מוצאים את כל המלבנים השונים */
export type ArchitectTask =
  | { level: 1; kind: 'build'; n: number; target: Rect }
  | { level: 2; kind: 'find_one'; n: number }
  | { level: 3; kind: 'find_all'; n: number; all: Rect[] };

export function architectRound(rng: { int(a: number, b: number): number; pick<T>(x: readonly T[]): T }, first: boolean, opts: { boardSide: number; firstTarget: number; maxTarget: number; findAllMin: number }): ArchitectTask[] {
  const pool = targetsWithAtLeast(opts.findAllMin, opts.maxTarget, opts.boardSide).filter((n) => n >= 6);
  const n3 = first ? opts.firstTarget : rng.pick(pool);
  const n2 = first ? opts.firstTarget : rng.pick(pool);
  const choices1 = distinctRectangles(first ? opts.firstTarget : rng.pick(pool), opts.boardSide).filter((r) => r.rows > 1);
  const t1 = rng.pick(choices1);
  return [
    { level: 1, kind: 'build', n: t1.rows * t1.cols, target: t1 },
    { level: 2, kind: 'find_one', n: n2 },
    { level: 3, kind: 'find_all', n: n3, all: distinctRectangles(n3, opts.boardSide) },
  ];
}
