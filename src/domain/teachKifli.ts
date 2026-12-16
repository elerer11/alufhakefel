import { unlockAchievement, type AchievementId } from './achievements';
import { config } from './config';
import { decompositionKey, decompositionSteps, parseDecompositionKey, strategyName, type Decomposition } from './decompositions';
import type { Rng } from './rng';
import type { PairKey, PairRecord, ProfileEnvelope } from './types';

/**
 * ״ללמד את קיפלי״ (סעיף 6.4): נפתח אחרי שהילד פתר זוג 3 פעמים באותה דרך.
 * הילד בוחר עוגן, מסמן בציור את החלק שנשאר, ומרכיב צעדים מכרטיסים.
 * קיפלי מבצע בדיוק את הכרטיסים – אם חסר צעד, הטעות שלו תואמת בדיוק לצעד החסר.
 */
export interface TeachCandidate {
  pair: PairKey;
  decomposition: Decomposition;
  key: string;
  uses: number;
}

export function teachCandidates(pairs: Record<PairKey, PairRecord>, taught: readonly string[]): TeachCandidate[] {
  const out: TeachCandidate[] = [];
  for (const rec of Object.values(pairs)) {
    for (const [key, uses] of Object.entries(rec.strategyUses)) {
      if (uses < config.teachKifli.minUses || taught.includes(key)) continue;
      const d = parseDecompositionKey(key);
      if (d) out.push({ pair: rec.key, decomposition: d, key, uses });
    }
  }
  return out.sort((x, y) => y.uses - x.uses || x.key.localeCompare(y.key));
}

export interface TeachCard {
  id: string;
  expr: string;
  /** null – כרטיס מטעה */
  stepIndex: number | null;
}

export interface TeachTask {
  d: Decomposition;
  anchorOptions: Array<{ id: string; rows: number; cols: number; correct: boolean }>;
  /** השורות שהילד צריך לסמן בציור (אינדקסים 0..) ומספר השורות שמוצגות בציור */
  drawnRows: number;
  markRows: number[];
  cards: TeachCard[];
  steps: ReturnType<typeof decompositionSteps>;
}

export function buildTeachTask(d: Decomposition, rng: Rng): TeachTask {
  const anchor = d.parts[0]!;
  const rest = d.parts.slice(1);
  const minus = rest.some((p) => p.sign < 0);
  // בפירוק חיבורי: מציירים rows שורות, העוגן הוא השורות הראשונות, ומסמנים את השורות שנשארו.
  // בפירוק חיסורי: מציירים את שורות העוגן, ומסמנים את השורות שמורידים (בסוף).
  const drawnRows = minus ? anchor.r : d.rows;
  const markCount = rest.reduce((s, p) => s + p.r, 0);
  const markRows = minus ? Array.from({ length: markCount }, (_, i) => anchor.r - markCount + i) : Array.from({ length: markCount }, (_, i) => anchor.r + i);
  // עוגנים מטעים: אותו מספר שורות, אבל שורות באורך אחר – לא מתאימים לשורות של התרגיל
  const lengths = [d.cols - 1, d.cols + 1, d.cols + 2, d.cols - 2].filter((c) => c >= 1 && c <= config.factorMax && c !== d.cols).slice(0, 2);
  const anchorOptions = rng.shuffle([
    { id: 'a0', rows: anchor.r, cols: d.cols, correct: true },
    ...lengths.map((c, i) => ({ id: `a${i + 1}`, rows: anchor.r, cols: c, correct: false })),
  ]);
  const steps = decompositionSteps(d);
  const cards: TeachCard[] = steps.map((s, i) => ({ id: `s${i}`, expr: s.expr, stepIndex: i }));
  // כרטיס מטעה: חיבור הגורמים במקום כפל
  cards.push({ id: 'x0', expr: `${d.rows} + ${d.cols} = ${d.rows + d.cols}`, stepIndex: null });
  return { d, anchorOptions, drawnRows, markRows, cards: rng.shuffle(cards), steps };
}

export type KifliTry =
  | { ok: true; result: number }
  | { ok: false; kind: 'empty' }
  | { ok: false; kind: 'wrong_card'; card: TeachCard; kifliResult: number }
  | { ok: false; kind: 'missing_partial'; missing: number; kifliResult: number }
  | { ok: false; kind: 'missing_combine'; partials: number[] }
  | { ok: false; kind: 'combine_too_early' };

/**
 * קיפלי ״מנסה״ לפי הכרטיסים, בסדר שבו סודרו. הטעות תואמת בדיוק לצעד החסר:
 * בלי מכפלה חלקית – מגיע רק לסכום החלקים שחושבו; בלי צעד החיבור – נשאר עם שני מספרים.
 */
export function kifliTries(task: TeachTask, ordered: readonly TeachCard[]): KifliTry {
  if (!ordered.length) return { ok: false, kind: 'empty' };
  const wrong = ordered.find((c) => c.stepIndex === null);
  if (wrong) return { ok: false, kind: 'wrong_card', card: wrong, kifliResult: Number(wrong.expr.split('=').pop()) };
  const partialIdx = task.steps.map((s, i) => (s.kind === 'partial' ? i : -1)).filter((i) => i >= 0);
  const combineIdx = task.steps.length - 1;
  const have = new Set(ordered.map((c) => c.stepIndex));
  const combinePos = ordered.findIndex((c) => c.stepIndex === combineIdx);
  const missing = partialIdx.filter((i) => !have.has(i));
  if (missing.length) {
    const firstMissing = missing[0]!;
    // קיפלי מחשב רק את מה שיש לו: העוגן (ואולי חלקים נוספים), בלי החלק החסר
    const computed = partialIdx.filter((i) => have.has(i)).reduce((s, i) => s + task.d.parts[i]!.sign * task.steps[i]!.value, 0);
    return { ok: false, kind: 'missing_partial', missing: firstMissing, kifliResult: computed };
  }
  if (combinePos < 0) return { ok: false, kind: 'missing_combine', partials: partialIdx.map((i) => task.steps[i]!.value) };
  const lastPartialPos = Math.max(...partialIdx.map((i) => ordered.findIndex((c) => c.stepIndex === i)));
  if (combinePos < lastPartialPos) return { ok: false, kind: 'combine_too_early' };
  return { ok: true, result: task.steps[combineIdx]!.value };
}

/** אחרי שקיפלי הצליח: רישום ההוראה (פעם אחת לדרך) והישג ״לימדת את קיפלי״ אחרי 3 דרכים שונות */
export function recordTaught(env: ProfileEnvelope, d: Decomposition, ctx: { now: number; achievementTitle(id: AchievementId): string }): AchievementId[] {
  const p = env.profile;
  const key = decompositionKey(d);
  const out: AchievementId[] = [];
  p.teachKifliCount += 1;
  if (!p.teachKifliStrategies.includes(key)) p.teachKifliStrategies.push(key);
  const distinct = new Set(p.teachKifliStrategies.map((k) => {
    const dd = parseDecompositionKey(k);
    return dd ? strategyName(dd) : k;
  }));
  if (distinct.size >= config.teachKifli.achievementStrategies && unlockAchievement(p, 'taught_kifli', ctx.achievementTitle('taught_kifli'), ctx.now)) out.push('taught_kifli');
  return out;
}
