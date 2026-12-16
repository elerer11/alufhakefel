import { config } from './config';
import { HATS, type Milestone } from './scoring';
import type { AccessoryId, KifliStage, ThemeId } from './types';

/** מקום על הגוף. בכל מקום מוצג פריט אחד לכל היותר. */
export type AccessorySlot = 'head' | 'eyes' | 'chest' | 'back';

export const ACCESSORY_SLOT: Record<AccessoryId, AccessorySlot> = {
  birthday_hat: 'head',
  gold_crown: 'head',
  wisdom_glasses: 'eyes',
  sword_badge: 'chest',
  magic_wings: 'back',
};

/** אביזרי העולם (סעיף 8.2): סרט ראש, משקף ואנטנה, כובע קוסם, סרט ספורט */
export type WorldItem = 'bootcamp_headband' | 'scifi_antenna' | 'scifi_visor' | 'wizard_hat' | 'sports_band';

export const WORLD_ITEMS: Record<ThemeId, ReadonlyArray<{ item: WorldItem; slot: AccessorySlot }>> = {
  default_bootcamp: [{ item: 'bootcamp_headband', slot: 'head' }],
  sci_fi: [
    { item: 'scifi_antenna', slot: 'head' },
    { item: 'scifi_visor', slot: 'eyes' },
  ],
  fantasy: [{ item: 'wizard_hat', slot: 'head' }],
  sports: [{ item: 'sports_band', slot: 'head' }],
};

export type LookItem = { kind: 'accessory'; id: AccessoryId; slot: AccessorySlot } | { kind: 'world'; id: WorldItem; slot: AccessorySlot };

/**
 * מה קיפלי לובש בפועל: אביזר שהילד בחר קודם לאביזר העולם באותו מקום.
 * אין שני כובעים – גם אם הנתונים השמורים פגומים, נשאר רק הכובע האחרון שנבחר.
 */
export function resolveLook(equipped: readonly AccessoryId[], world: ThemeId): LookItem[] {
  const bySlot = new Map<AccessorySlot, LookItem>();
  for (const id of equipped) bySlot.set(ACCESSORY_SLOT[id], { kind: 'accessory', id, slot: ACCESSORY_SLOT[id] });
  for (const w of WORLD_ITEMS[world]) if (!bySlot.has(w.slot)) bySlot.set(w.slot, { kind: 'world', id: w.item, slot: w.slot });
  return [...bySlot.values()];
}

/** הסרת אביזר (אביזר שהתקבל נשאר באוסף – רק לא לבוש) */
export function unequipAccessory(equipped: readonly AccessoryId[], id: AccessoryId): AccessoryId[] {
  return equipped.filter((x) => x !== id);
}

export const isHat = (id: AccessoryId) => HATS.includes(id);

/**
 * מד האווירה של העולם (״כושר קרבי״, ״אנרגיית קוונטים״…): אחוז הזוגות שהגיעו ל־stable.
 * נתון אמיתי שגדל עם הזיכרון לאורך זמן, ולא יורד בגלל טעות בודדת.
 */
export function worldMeter(stableCount: number, totalPairs: number): number {
  if (totalPairs <= 0) return 0;
  return Math.round((stableCount / totalPairs) * 100);
}

/** כמה נקודות חסרות לפתיחת עולם (0 אם פתוח) */
export function themeRemaining(theme: ThemeId, xp: number): number {
  if (theme === 'default_bootcamp') return 0;
  return Math.max(0, config.unlocks[theme] - xp);
}

export const THEME_ORDER: readonly ThemeId[] = ['default_bootcamp', 'sci_fi', 'fantasy', 'sports'];

/** יום הלימוד שבו התקבלה מדבקה (המזהה הוא sticker_<יום>) */
export const stickerDay = (id: string) => Number(id.split('_')[1]) || 0;

/** עיצוב קבוע לכל מדבקה לפי יום ההענקה – אותה מדבקה נראית תמיד אותו דבר */
export const stickerShape = (id: string, shapes: number) => Math.floor(stickerDay(id) / config.accessoryEveryPracticeDays) % shapes;

/**
 * חגיגה אחת לכמה פרסים שנפתחו יחד (סעיף 8.2): עולמות, משחקים ושלב קיפלי הגבוה ביותר.
 * hatch – בקיעה (שלב 2, 50 נקודות), מוצגת פעם אחת לפרופיל כי כל סף נרשם ב־celebratedMilestones.
 */
export function groupCelebrations(ms: readonly Milestone[]): { worlds: ThemeId[]; games: Array<Extract<Milestone, { kind: 'game' }>['game']>; kifliStage: KifliStage | null; hatch: boolean } {
  const worlds = ms.filter((m): m is Extract<Milestone, { kind: 'theme' }> => m.kind === 'theme').map((m) => m.theme);
  const games = ms.filter((m): m is Extract<Milestone, { kind: 'game' }> => m.kind === 'game').map((m) => m.game);
  const stages = ms.filter((m): m is Extract<Milestone, { kind: 'kifli_stage' }> => m.kind === 'kifli_stage').map((m) => m.stage);
  const kifliStage = stages.length ? (Math.max(...stages) as KifliStage) : null;
  return { worlds: [...new Set(worlds)], games: [...new Set(games)], kifliStage, hatch: stages.includes(2) };
}
