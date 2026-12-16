/** מחולל אקראי מוזרק ודטרמיניסטי (mulberry32). */
export interface Rng {
  next(): number;
  int(minInclusive: number, maxInclusive: number): number;
  pick<T>(items: readonly T[]): T;
  shuffle<T>(items: readonly T[]): T[];
}

export function createRng(seed: number = Date.now() ^ (Math.random() * 0x7fffffff)): Rng {
  let s = seed >>> 0;
  const next = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (min: number, max: number) => min + Math.floor(next() * (max - min + 1));
  return {
    next,
    int,
    pick: <T,>(items: readonly T[]): T => {
      if (items.length === 0) throw new Error('pick from empty list');
      return items[int(0, items.length - 1)] as T;
    },
    shuffle: <T,>(items: readonly T[]): T[] => {
      const out = [...items];
      for (let i = out.length - 1; i > 0; i--) {
        const j = int(0, i);
        [out[i], out[j]] = [out[j] as T, out[i] as T];
      }
      return out;
    },
  };
}

/**
 * מזהה ייחודי. תמיד crypto.randomUUID כשקיים – מזהים לא צריכים להיות דטרמיניסטיים,
 * ומחולל עם זרע קבוע היה מייצר מזהים חוזרים. המחולל משמש רק כגיבוי.
 */
export function createId(prefix: string, rng?: Rng): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return `${prefix}_${crypto.randomUUID()}`;
  const r = rng ?? createRng();
  return `${prefix}_${Math.floor(r.next() * 2 ** 32).toString(36)}${Math.floor(r.next() * 2 ** 32).toString(36)}`;
}
