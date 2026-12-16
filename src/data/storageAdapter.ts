/** ממשק אחסון מפתח־ערך. המימוש בדפדפן הוא localStorage; בבדיקות ובחסימה – זיכרון. */
export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  keys(): string[];
}

export type StorageFailure = 'blocked' | 'quota' | 'unknown';

export class StorageWriteError extends Error {
  constructor(public readonly reason: StorageFailure, cause?: unknown) {
    super(`storage write failed: ${reason}`);
    this.cause = cause;
  }
}

export function createMemoryStorage(initial: Record<string, string> = {}): KeyValueStorage {
  const m = new Map(Object.entries(initial));
  return {
    getItem: (k) => (m.has(k) ? (m.get(k) as string) : null),
    setItem: (k, v) => void m.set(k, v),
    removeItem: (k) => void m.delete(k),
    keys: () => [...m.keys()],
  };
}

function isQuotaError(e: unknown): boolean {
  if (!(e instanceof DOMException)) return false;
  return e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED' || e.code === 22 || e.code === 1014;
}

/**
 * עטיפה ל־localStorage. אם הגישה חסומה (מצב פרטי מחמיר, הגדרות דפדפן) – מחזיר null,
 * והאפליקציה עובדת בזיכרון בלבד ומציגה על כך הודעה אמיתית.
 */
export function createLocalStorageAdapter(): KeyValueStorage | null {
  let ls: Storage;
  try {
    ls = window.localStorage;
    const probe = '__aluf_probe__';
    ls.setItem(probe, '1');
    ls.removeItem(probe);
  } catch {
    return null;
  }
  return {
    getItem: (k) => {
      try {
        return ls.getItem(k);
      } catch {
        return null;
      }
    },
    setItem: (k, v) => {
      try {
        ls.setItem(k, v);
      } catch (e) {
        throw new StorageWriteError(isQuotaError(e) ? 'quota' : 'unknown', e);
      }
    },
    removeItem: (k) => {
      try {
        ls.removeItem(k);
      } catch {
        /* אין מה לעשות – הפריט יישאר */
      }
    },
    keys: () => {
      const out: string[] = [];
      try {
        for (let i = 0; i < ls.length; i++) {
          const k = ls.key(i);
          if (k !== null) out.push(k);
        }
      } catch {
        /* חסום */
      }
      return out;
    },
  };
}
