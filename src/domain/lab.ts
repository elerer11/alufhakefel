import { addDays } from './clock';
import { config } from './config';
import { factsWithMultiplier } from './facts';
import type { LabEntry, LocalDate, PairKey, PairRecord } from './types';

/** עשר תחנות החובה (סעיף 7), בסדר המוצע, ושיעור ההעשרה – אפס */
export const STATIONS = ['equal_groups', 'jumps', 'ones_tens', 'twos_fives', 'threes_fours', 'sixes_sevens', 'eights_nines', 'squares', 'families', 'compare'] as const;
export type StationId = (typeof STATIONS)[number];
export const ZERO_LESSON = 'zero' as const;
export const EXTENSIONS = ['missing_box', 'division_meanings', 'compare_products', 'same_product', 'tens_bridge'] as const;
export type ExtensionId = (typeof EXTENSIONS)[number];
export type LessonId = StationId | typeof ZERO_LESSON | ExtensionId;

export const isLessonId = (v: string): v is LessonId => (STATIONS as readonly string[]).includes(v) || v === ZERO_LESSON || (EXTENSIONS as readonly string[]).includes(v);

/** הכפולות שכל תחנה מלמדת – להמלצה לפי הידע בפועל. null: תחנת יסוד (משמעות) */
export const STATION_MULTIPLIERS: Record<StationId, number[] | null> = {
  equal_groups: null,
  jumps: null,
  ones_tens: [1, 10],
  twos_fives: [2, 5],
  threes_fours: [3, 4],
  sixes_sevens: [6, 7],
  eights_nines: [8, 9],
  squares: null,
  families: null,
  compare: null,
};

const knownState = (r: PairRecord | undefined) => r?.masteryState === 'independent' || r?.masteryState === 'stable';

/** כמה מהזוגות של הכפולות כבר ידועים (independent ומעלה) */
export function multipliersKnown(pairs: Record<PairKey, PairRecord>, ms: number[]): { known: number; total: number } {
  const keys = new Set(ms.flatMap((m) => factsWithMultiplier(m).map((f) => f.key)));
  let known = 0;
  for (const k of keys) if (knownState(pairs[k])) known++;
  return { known, total: keys.size };
}

/**
 * התחנה המומלצת: קודם חזרה שהגיע זמנה, אחר כך התחנה הראשונה בסדר המוצע שלא הושלמה,
 * כשמדלגים על תחנת כפולות שכל הזוגות שלה כבר ידועים (״לפי הידע בפועל״).
 */
export function recommendedStation(progress: Record<string, LabEntry>, pairs: Record<PairKey, PairRecord>, today: LocalDate): { id: StationId; reason: 'review' | 'next' | 'all_done' } {
  const due = STATIONS.find((s) => progress[s]?.nextReview && progress[s]!.nextReview! <= today);
  if (due) return { id: due, reason: 'review' };
  const next = STATIONS.find((s) => {
    if (progress[s]?.completions) return false;
    const ms = STATION_MULTIPLIERS[s];
    if (!ms) return true;
    const k = multipliersKnown(pairs, ms);
    return k.known < k.total;
  });
  if (next) return { id: next, reason: 'next' };
  const firstOpen = STATIONS.find((s) => !progress[s]?.completions);
  return firstOpen ? { id: firstOpen, reason: 'next' } : { id: STATIONS[0], reason: 'all_done' };
}

/** סיום ניסיון עצמאי בתחנה: ״חזרה בהמשך״ לפי מרווחי החזרה המרווחת */
export function completeLesson(progress: Record<string, LabEntry>, id: LessonId, today: LocalDate, choice?: string | null): LabEntry {
  const prev = progress[id];
  const step = prev ? (prev.nextReview && prev.nextReview <= today ? Math.min(prev.reviewStep + 1, config.reviewIntervalsDays.length - 1) : prev.reviewStep) : 0;
  const entry: LabEntry = {
    completions: (prev?.completions ?? 0) + 1,
    lastDate: today,
    nextReview: addDays(today, config.reviewIntervalsDays[step]!),
    reviewStep: step,
    choice: choice ?? prev?.choice ?? null,
  };
  progress[id] = entry;
  return entry;
}

/** גשר לעשרות: רק לזוגות independent ומעלה */
export function tensBridgePairs(pairs: Record<PairKey, PairRecord>): PairRecord[] {
  return Object.values(pairs).filter((r) => knownState(r) && r.a >= 2 && r.b >= 2);
}
