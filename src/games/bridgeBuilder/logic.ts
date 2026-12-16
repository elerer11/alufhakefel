import { config } from '../../domain/config';
import { splitDecomposition, type Decomposition } from '../../domain/decompositions';
import type { Rng } from '../../domain/rng';

/**
 * גשר הכפל (סעיף 9.3.7): גשר של rows מקטעים, בכל אחד cols אורות.
 * קו החלוקה זז בצעדים שלמים (1..rows−1); כל פירוק חיובי נכון מתקבל.
 * דרגה 1: הפירוק נתון (5 ועוד השאר). דרגה 2: בוחרים פירוק. דרגה 3: האורות כבויים עד הבדיקה (חיזוי).
 */
export interface BridgeTask {
  level: 1 | 2 | 3;
  rows: number;
  cols: number;
  /** בדרגה 1 – מיקום קו החלוקה הקבוע */
  fixedSplit: number | null;
  lightsOff: boolean;
}

export function bridgeRound(rng: Rng, first: boolean): BridgeTask[] {
  const [r0, r1] = config.bridge.rows;
  const [c0, c1] = config.bridge.cols;
  const draw = () => ({ rows: rng.int(Math.max(r0, 6), r1), cols: rng.int(c0, c1) });
  const t1 = first ? { rows: config.bridge.first[0], cols: config.bridge.first[1] } : draw();
  const t2 = draw();
  const t3 = { rows: rng.int(r0, r1), cols: rng.int(c0, c1) };
  return [
    { level: 1, ...t1, fixedSplit: t1.rows > 5 ? 5 : Math.ceil(t1.rows / 2), lightsOff: false },
    { level: 2, ...t2, fixedSplit: null, lightsOff: false },
    { level: 3, ...t3, fixedSplit: null, lightsOff: true },
  ];
}

export const splitInRange = (rows: number, p: number) => Number.isInteger(p) && p >= 1 && p <= rows - 1;

export interface BridgeAnswer {
  split: number;
  partials: [number | null, number | null];
  sum: number | null;
}

export type BridgeCheck = { ok: true; decomposition: Decomposition } | { ok: false; wrong: Array<'split' | 'p1' | 'p2' | 'sum'> };

/** בודק מכפלות חלקיות לפי הפירוק שנבחר (החלק הקרוב לתחילת הגשר ראשון) ואת הסכום */
export function checkBridge(t: BridgeTask, a: BridgeAnswer): BridgeCheck {
  const wrong: Array<'split' | 'p1' | 'p2' | 'sum'> = [];
  if (!splitInRange(t.rows, a.split) || (t.fixedSplit !== null && a.split !== t.fixedSplit)) wrong.push('split');
  const left = a.split * t.cols;
  const right = (t.rows - a.split) * t.cols;
  if (a.partials[0] !== left) wrong.push('p1');
  if (a.partials[1] !== right) wrong.push('p2');
  if (a.sum !== t.rows * t.cols) wrong.push('sum');
  return wrong.length ? { ok: false, wrong } : { ok: true, decomposition: splitDecomposition(t.rows, t.cols, a.split) };
}
