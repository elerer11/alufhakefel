import { strings } from '../content/fullStrings';
import { ltr } from '../content/he';
import { distinctRectangles } from '../games/arrayArchitects/logic';
import type { LessonId } from '../domain/lab';
import type { Rng } from '../domain/rng';
import type { PairRecord } from '../domain/types';
import type { Visual } from './parts';

/**
 * מבנה כל תחנה (סעיף 7): דוגמה מונפשת שאפשר לעצור (לפחות שתי דוגמאות שונות) → פעולה מודרכת →
 * ניסיון עצמאי במספרים אחרים (נוצר מחדש בכל פעם) → חזרה בהמשך.
 * ההרחבות ושיעור האפס משתמשים באותו מבנה.
 */
export interface Frame {
  caption: string;
  visual: Visual;
}

export type PartSpec =
  | { k: 'number'; prompt: string; answer: number; hint: string; explainWrong?: (v: number) => string | null; visual?: Visual; after?: Visual; predict?: boolean }
  | { k: 'choice'; prompt: string; options: Array<{ id: string; label: string }>; correct: string | 'any'; explain: string; hint: string; visual?: Visual; record?: boolean }
  | { k: 'distribute'; prompt: string; total: number; baskets: number; hint: string }
  | { k: 'jumps'; prompt: string; size: number; target: number; hint: string }
  | { k: 'build'; prompt: string; rows: number; cols: number; startRows: number; startCols: number; hint: string }
  | { k: 'rotate'; prompt: string; rows: number; cols: number; hint: string }
  | { k: 'split'; prompt: string; rows: number; cols: number; hint: string; initialSplit?: number };

export interface TryCtx {
  /** זוגות independent ומעלה – לגשר לעשרות */
  knownPairs: PairRecord[];
}

export interface LessonDef {
  id: LessonId;
  title: string;
  goal: string;
  examples: Frame[][];
  guided: PartSpec[];
  tryIt(rng: Rng, ctx: TryCtx): PartSpec[];
  /** הסבר כשאין אפשרות לתרגל (למשל גשר לעשרות בלי זוגות ידועים) */
  unavailable?(ctx: TryCtx): string | null;
}

const frames = (captions: readonly string[], visuals: Visual[]): Frame[] => captions.map((caption, i) => ({ caption, visual: visuals[Math.min(i, visuals.length - 1)]! }));
const S = () => strings.l;
const cmpOptions = () => [
  { id: 'gt', label: S().compare.gt },
  { id: 'lt', label: S().compare.lt },
  { id: 'eq', label: S().compare.eqSign },
];
const sign = (l: number, r: number) => (l > r ? 'gt' : l < r ? 'lt' : 'eq');

export const LESSONS: Record<LessonId, () => LessonDef> = {
  equal_groups: () => {
    const T = S().equal_groups;
    return {
      id: 'equal_groups',
      title: T.title,
      goal: T.goal,
      examples: [
        frames(T.ex1, [{ k: 'baskets', counts: [0, 0, 0] }, { k: 'baskets', counts: [2, 2, 1] }, { k: 'baskets', counts: [4, 4, 4] }, { k: 'multi', a: 3, b: 4 }]),
        frames(T.ex2, [{ k: 'baskets', counts: [0, 0] }, { k: 'baskets', counts: [5, 5] }]),
      ],
      guided: [
        { k: 'distribute', prompt: T.distribute(12, 3), total: 12, baskets: 3, hint: T.distributeHint },
        { k: 'choice', prompt: T.unequal, visual: { k: 'baskets', counts: [3, 4, 5] }, options: [{ id: 'yes', label: T.unequalYes }, { id: 'no', label: T.unequalNo }], correct: 'no', explain: T.unequalWhy, hint: T.unequalHint },
      ],
      tryIt: (rng) => {
        const b = rng.int(2, 5);
        const per = rng.int(2, 6);
        const b2 = b === 5 ? 4 : b + 1;
        const per2 = rng.int(2, 5);
        return [
          { k: 'distribute', prompt: T.distribute(b * per, b), total: b * per, baskets: b, hint: T.distributeHint },
          { k: 'number', prompt: T.perBasket(b2 * per2, b2), answer: per2, hint: T.perBasketHint(b2), predict: true, after: { k: 'baskets', counts: Array.from({ length: b2 }, () => per2) } },
        ];
      },
    };
  },
  jumps: () => {
    const T = S().jumps;
    return {
      id: 'jumps',
      title: T.title,
      goal: T.goal,
      examples: [frames(T.ex1, [0, 1, 2, 3].map((n) => ({ k: 'line', jumps: 3, size: 4, shown: n }) as Visual)), frames(T.ex2, [{ k: 'line', jumps: 5, size: 2 }])],
      guided: [
        { k: 'jumps', prompt: T.makeJumps(3, 4), size: 4, target: 3, hint: T.makeJumpsHint(4) },
        { k: 'number', prompt: T.count, answer: 3, hint: T.countHint, explainWrong: T.countWhy, visual: { k: 'line', jumps: 3, size: 4 } },
        { k: 'number', prompt: T.addGroup, answer: 16, hint: T.addGroupHint, predict: true, visual: { k: 'line', jumps: 3, size: 4 }, after: { k: 'line', jumps: 4, size: 4 } },
      ],
      tryIt: (rng) => {
        const s = rng.int(2, 9);
        const k = rng.int(3, 6);
        return [
          { k: 'jumps', prompt: T.makeJumps(k, s), size: s, target: k, hint: T.makeJumpsHint(s) },
          { k: 'number', prompt: T.tryReach(k, s), answer: k * s, hint: T.tryReachHint(k, s) },
          { k: 'number', prompt: T.removeGroup(k, s), answer: (k - 1) * s, hint: T.removeGroupHint(s), predict: true, after: { k: 'line', jumps: k - 1, size: s } },
        ];
      },
    };
  },
  ones_tens: () => {
    const T = S().ones_tens;
    return {
      id: 'ones_tens',
      title: T.title,
      goal: T.goal,
      examples: [frames(T.ex1, [{ k: 'groups', groups: 1, per: 6 }, { k: 'groups', groups: 6, per: 1 }, { k: 'compare', left: [1, 6], right: [6, 1] }]), frames(T.ex2, [{ k: 'bundles', tens: 1 }, { k: 'bundles', tens: 6 }])],
      guided: [
        { k: 'choice', prompt: T.compare, visual: { k: 'compare', left: [1, 6], right: [6, 1] }, options: [{ id: 'same', label: T.same }, { id: 'first', label: T.firstMore }, { id: 'second', label: T.secondMore }], correct: 'same', explain: T.compareWhy, hint: T.compareHint },
        { k: 'number', prompt: T.tens(6), answer: 60, hint: T.tensHint(6), visual: { k: 'bundles', tens: 6 } },
      ],
      tryIt: (rng) => {
        const n = rng.int(2, 9);
        const m = rng.int(2, 9);
        return [
          { k: 'number', prompt: T.ten(n), answer: n * 10, hint: T.tenHint(n), predict: true, after: { k: 'bundles', tens: n } },
          { k: 'number', prompt: T.one(m), answer: m, hint: T.oneHint(m) },
        ];
      },
    };
  },
  twos_fives: () => {
    const T = S().twos_fives;
    return {
      id: 'twos_fives',
      title: T.title,
      goal: T.goal,
      examples: [frames(T.ex1, [{ k: 'pairs', n: 3 }, { k: 'pairs', n: 7 }]), frames(T.ex2, [{ k: 'groups', groups: 2, per: 5 }, { k: 'line', jumps: 5, size: 5 }])],
      guided: [
        { k: 'number', prompt: T.pairsQ(7), answer: 14, hint: T.pairsHint(7), visual: { k: 'pairs', n: 7 } },
        { k: 'choice', prompt: T.pattern, visual: { k: 'line', jumps: 6, size: 5 }, options: [{ id: '05', label: T.p05 }, { id: 'even', label: T.pEven }, { id: 'any', label: T.pAny }], correct: '05', explain: T.patternWhy, hint: T.patternHint },
      ],
      tryIt: (rng) => {
        const a = rng.int(3, 9);
        const b = rng.int(3, 9);
        return [
          { k: 'number', prompt: T.twoQ(a), answer: a * 2, hint: T.twoHint(a), after: { k: 'pairs', n: a } },
          { k: 'choice', prompt: T.evenQ(a), options: [{ id: 'y', label: T.yes }, { id: 'n', label: T.no }], correct: 'y', explain: T.evenWhy, hint: T.evenHint },
          { k: 'number', prompt: T.fiveQ(b), answer: b * 5, hint: T.fiveHint(b), predict: true, after: { k: 'line', jumps: b, size: 5 } },
        ];
      },
    };
  },
  threes_fours: () => {
    const T = S().threes_fours;
    const seq = (c: number): PartSpec[] => [
      { k: 'number', prompt: T.two(c), answer: 2 * c, hint: T.twoHint(c), visual: { k: 'array', rows: 2, cols: c } },
      { k: 'number', prompt: T.three(c), answer: 3 * c, hint: T.threeHint(c), predict: true, visual: { k: 'array', rows: 2, cols: c, emptyRows: 1 }, after: { k: 'array', rows: 3, cols: c, highlightRows: 1, highlightLast: true } },
      { k: 'number', prompt: T.four(c), answer: 4 * c, hint: T.fourHint(c), predict: true, visual: { k: 'array', rows: 2, cols: c, emptyRows: 2 }, after: { k: 'array', rows: 4, cols: c, highlightRows: 2, highlightLast: true } },
    ];
    return {
      id: 'threes_fours',
      title: T.title,
      goal: T.goal,
      examples: [frames(T.ex1, [{ k: 'array', rows: 2, cols: 6 }, { k: 'array', rows: 3, cols: 6, highlightRows: 1, highlightLast: true }]), frames(T.ex2, [{ k: 'array', rows: 2, cols: 6 }, { k: 'array', rows: 4, cols: 6, highlightRows: 2, highlightLast: true }])],
      guided: seq(6),
      tryIt: (rng) => seq(rng.pick([3, 4, 5, 7, 8, 9])),
    };
  },
  sixes_sevens: () => {
    const T = S().sixes_sevens;
    return {
      id: 'sixes_sevens',
      title: T.title,
      goal: T.goal,
      examples: [
        frames(T.ex1, [{ k: 'array', rows: 5, cols: 7 }, { k: 'split', rows: 6, cols: 7, at: 5 }]),
        frames(T.ex2, [{ k: 'array', rows: 5, cols: 8 }, { k: 'split', rows: 7, cols: 8, at: 5 }, { k: 'array', rows: 7, cols: 8, emptyRows: 1 }]),
      ],
      guided: [
        { k: 'split', prompt: T.split(7, 8), rows: 7, cols: 8, hint: T.splitHint, initialSplit: 4 },
        { k: 'choice', prompt: T.prefer, visual: { k: 'compare', left: [7, 8], right: [8, 8] }, options: [{ id: '5+2', label: T.prefer52 }, { id: '8x8-8', label: T.prefer88 }], correct: 'any', explain: T.preferWhy, hint: T.preferHint, record: true },
      ],
      tryIt: (rng) => {
        const r = rng.pick([6, 7]);
        const c = rng.pick([3, 4, 6, 7, 9]);
        return [{ k: 'split', prompt: T.split(r, c), rows: r, cols: c, hint: T.splitHint, initialSplit: 3 }];
      },
    };
  },
  eights_nines: () => {
    const T = S().eights_nines;
    const seq = (c: number): PartSpec[] => [
      { k: 'number', prompt: T.four(c), answer: 4 * c, hint: T.fourHint(c), visual: { k: 'array', rows: 4, cols: c } },
      { k: 'number', prompt: T.eight(c), answer: 8 * c, hint: T.eightHint(c), predict: true, after: { k: 'split', rows: 8, cols: c, at: 4 } },
      { k: 'number', prompt: T.ten(c), answer: 10 * c, hint: T.tenHint(c) },
      { k: 'number', prompt: T.nine(c), answer: 9 * c, hint: T.nineHint(c), predict: true, visual: { k: 'array', rows: 9, cols: c, emptyRows: 1 } },
    ];
    return {
      id: 'eights_nines',
      title: T.title,
      goal: T.goal,
      examples: [frames(T.ex1, [{ k: 'array', rows: 4, cols: 7 }, { k: 'split', rows: 8, cols: 7, at: 4 }]), frames(T.ex2, [{ k: 'array', rows: 10, cols: 7 }, { k: 'array', rows: 9, cols: 7, emptyRows: 1 }])],
      guided: seq(7),
      tryIt: (rng) => seq(rng.pick([3, 4, 6, 8, 9])),
    };
  },
  squares: () => {
    const T = S().squares;
    return {
      id: 'squares',
      title: T.title,
      goal: T.goal,
      examples: [frames(T.ex1, [{ k: 'array', rows: 6, cols: 6 }, { k: 'array', rows: 6, cols: 7 }]), frames(T.ex2, [{ k: 'array', rows: 3, cols: 4 }, { k: 'array', rows: 4, cols: 3 }])],
      guided: [
        { k: 'choice', prompt: T.which, options: [{ id: '67', label: ltr('6 × 7') }, { id: '66', label: ltr('6 × 6') }, { id: '49', label: ltr('4 × 9') }], correct: '66', explain: T.whichWhy, hint: T.whichHint },
        { k: 'build', prompt: T.build(6), rows: 6, cols: 6, startRows: 3, startCols: 4, hint: T.buildHint },
        { k: 'build', prompt: T.grow(6), rows: 6, cols: 7, startRows: 6, startCols: 6, hint: T.growHint },
        { k: 'number', prompt: T.added(6), answer: 6, hint: T.addedHint(6), visual: { k: 'array', rows: 6, cols: 7 } },
        { k: 'rotate', prompt: T.rotate, rows: 3, cols: 4, hint: T.rotateHint },
        { k: 'choice', prompt: T.changed, options: [{ id: 'no', label: S().twos_fives.no }, { id: 'yes', label: S().twos_fives.yes }], correct: 'no', explain: T.changedWhy, hint: T.changedHint },
      ],
      tryIt: (rng) => {
        const n = rng.int(3, 8);
        return [
          { k: 'number', prompt: T.sq(n), answer: n * n, hint: T.sqHint(n), visual: { k: 'array', rows: n, cols: n } },
          { k: 'number', prompt: T.added(n), answer: n, hint: T.addedHint(n), predict: true, after: { k: 'array', rows: n, cols: n + 1 } },
        ];
      },
    };
  },
  families: () => {
    const T = S().families;
    const matchParts = (a: number, b: number, rng?: Rng): PartSpec[] => {
      const n = a * b;
      const opts = [
        { id: 'ga', label: T.groupsOf(a, b) },
        { id: 'gb', label: T.groupsOf(b, a) },
        { id: 'sa', label: T.shareInto(n, a) },
        { id: 'sb', label: T.shareInto(n, b) },
      ];
      const shuffled = rng ? rng.shuffle(opts) : opts;
      return [
        { k: 'choice', prompt: T.match(`${a} × ${b}`), options: shuffled, correct: 'ga', explain: T.matchWhy, hint: T.matchHint, visual: { k: 'family', a, b } },
        { k: 'choice', prompt: T.match(`${b} × ${a}`), options: shuffled, correct: 'gb', explain: T.matchWhy, hint: T.matchHint },
        { k: 'choice', prompt: T.match(`${n} ÷ ${a}`), options: shuffled, correct: 'sa', explain: T.matchWhy, hint: T.matchHint },
        { k: 'choice', prompt: T.match(`${n} ÷ ${b}`), options: shuffled, correct: 'sb', explain: T.matchWhy, hint: T.matchHint },
      ];
    };
    return {
      id: 'families',
      title: T.title,
      goal: T.goal,
      examples: [frames(T.ex1, [{ k: 'family', a: 4, b: 6 }, { k: 'compare', left: [4, 6], right: [6, 4] }, { k: 'groups', groups: 4, per: 6 }]), frames(T.ex2, [{ k: 'family', a: 3, b: 7 }])],
      guided: matchParts(6, 4),
      tryIt: (rng) => {
        const a = rng.int(3, 9);
        let b = rng.int(3, 9);
        if (b === a) b = a === 9 ? 3 : a + 1;
        return [
          { k: 'number', prompt: T.fact(`${a} × ${b}`), answer: a * b, hint: T.factHint(a, b) },
          { k: 'number', prompt: T.fact(`${b} × ${a}`), answer: a * b, hint: T.factHint(a, b) },
          { k: 'number', prompt: T.fact(`${a * b} ÷ ${a}`), answer: b, hint: T.factHint(a, b) },
          { k: 'number', prompt: T.fact(`${a * b} ÷ ${b}`), answer: a, hint: T.factHint(a, b), after: { k: 'family', a, b } },
        ];
      },
    };
  },
  compare: () => {
    const T = S().compare;
    return {
      id: 'compare',
      title: T.title,
      goal: T.goal,
      examples: [frames(T.ex1, [{ k: 'array', rows: 6, cols: 8 }, { k: 'split', rows: 6, cols: 8, at: 5 }]), frames(T.ex2, [{ k: 'compare', left: [4, 9], right: [4, 9] }])],
      guided: [
        { k: 'choice', prompt: T.which('6 × 8', '5 × 8 + 8'), visual: { k: 'compare', left: [6, 8], right: [6, 8] }, options: cmpOptions(), correct: 'eq', explain: T.compareWhy(48, 48), hint: T.compareHint },
        { k: 'choice', prompt: T.why, visual: { k: 'split', rows: 6, cols: 8, at: 5 }, options: [{ id: 'rows', label: T.whyRows }, { id: 'big', label: T.whyBig }, { id: 'eight', label: T.whyEight }], correct: 'rows', explain: T.whyRows, hint: T.whyHint },
      ],
      tryIt: (rng) => {
        const a = rng.int(3, 9);
        const b = rng.int(3, 9);
        const delta = rng.pick([0, 0, 1, -1]);
        const add = b + delta;
        const l = a * b;
        const r = (a - 1) * b + add;
        return [
          { k: 'choice', prompt: T.which(`${a} × ${b}`, `${a - 1} × ${b} + ${add}`), options: cmpOptions(), correct: sign(l, r), explain: T.compareWhy(l, r), hint: T.compareHint, visual: { k: 'compare', left: [a, b], right: [a - 1, b] } },
          { k: 'number', prompt: `${strings.l.families.fact(`${a} × ${b}`)}`, answer: l, hint: T.compareHint },
        ];
      },
    };
  },
  zero: () => {
    const T = S().zero;
    return {
      id: 'zero',
      title: T.title,
      goal: T.goal,
      examples: [frames(T.ex1, [{ k: 'plates', groups: 3, per: 0 }, { k: 'plates', groups: 0, per: 3 }, { k: 'plates', groups: 3, per: 0 }]), frames(T.ex2, [{ k: 'plates', groups: 5, per: 0 }])],
      guided: [
        { k: 'number', prompt: T.q(3, 0), answer: 0, hint: T.qHint, visual: { k: 'plates', groups: 3, per: 0 } },
        { k: 'number', prompt: T.q(0, 3), answer: 0, hint: T.qHint, visual: { k: 'plates', groups: 0, per: 3 } },
        { k: 'choice', prompt: T.diff, options: [{ id: 'a', label: T.diffA }, { id: 'b', label: T.diffB }, { id: 'c', label: T.diffC }], correct: 'a', explain: T.diffWhy, hint: T.diffHint },
      ],
      tryIt: (rng) => {
        const n = rng.int(2, 9);
        return [
          { k: 'number', prompt: T.q(n, 0), answer: 0, hint: T.qHint, after: { k: 'plates', groups: n, per: 0 } },
          { k: 'number', prompt: T.q(0, n), answer: 0, hint: T.qHint, after: { k: 'plates', groups: 0, per: n } },
        ];
      },
    };
  },
  missing_box: () => {
    const T = S().missing_box;
    return {
      id: 'missing_box',
      title: T.title,
      goal: T.goal,
      examples: [frames(T.ex1, [{ k: 'array', rows: 7, cols: 6, emptyRows: 0 }])],
      guided: [],
      tryIt: (rng) =>
        [0, 1, 2].map((i) => {
          const a = rng.int(2, 9);
          const b = rng.int(2, 9);
          const left = i % 2 === 0;
          return { k: 'number', prompt: T.q(left ? null : a, left ? b : null, a * b), answer: left ? a : b, hint: T.hint(left ? b : a, a * b), after: { k: 'array', rows: a, cols: b } } as PartSpec;
        }),
    };
  },
  division_meanings: () => {
    const T = S().division_meanings;
    return {
      id: 'division_meanings',
      title: T.title,
      goal: T.goal,
      examples: [frames(T.ex1, [{ k: 'groups', groups: 6, per: 4 }, { k: 'groups', groups: 4, per: 6 }])],
      guided: [],
      tryIt: (rng) => {
        const k = rng.int(3, 8);
        const per = rng.int(3, 8);
        const n = k * per;
        const story = rng.pick(['share', 'measure'] as const);
        return [
          { k: 'choice', prompt: T.q(story, n, k), options: [{ id: 'size', label: T.size }, { id: 'count', label: T.count }], correct: story === 'share' ? 'size' : 'count', explain: T.why(story), hint: T.hint },
          { k: 'number', prompt: T.solve(n, k), answer: per, hint: T.solveHint(k), after: story === 'share' ? { k: 'groups', groups: k, per } : { k: 'groups', groups: per, per: k } },
        ];
      },
    };
  },
  compare_products: () => {
    const T = S().compare_products;
    return {
      id: 'compare_products',
      title: T.title,
      goal: T.goal,
      examples: [frames(T.ex1, [{ k: 'compare', left: [7, 6], right: [6, 7] }, { k: 'compare', left: [5, 9], right: [6, 9] }])],
      guided: [],
      tryIt: (rng) =>
        [0, 1, 2].map(() => {
          const a = rng.int(2, 9);
          const b = rng.int(2, 9);
          const kind = rng.pick(['swap', 'row', 'other'] as const);
          const [c, d] = kind === 'swap' ? [b, a] : kind === 'row' ? [a + 1, b] : [rng.int(2, 9), rng.int(2, 9)];
          return { k: 'choice', prompt: T.q(`${a} × ${b}`, `${c} × ${d}`), options: cmpOptions(), correct: sign(a * b, c * d), explain: T.why(a * b, c * d), hint: T.hint, visual: { k: 'compare', left: [a, b], right: [c, d] } } as PartSpec;
        }),
    };
  },
  same_product: () => {
    const T = S().same_product;
    return {
      id: 'same_product',
      title: T.title,
      goal: T.goal,
      examples: [frames(T.ex1, [{ k: 'compare', left: [3, 8], right: [4, 6] }, { k: 'compare', left: [8, 3], right: [6, 4] }])],
      guided: [],
      tryIt: (rng) =>
        rng.shuffle([12, 16, 18, 20, 24, 30, 36, 40]).slice(0, 2).map((n) => {
          const list = distinctRectangles(n);
          return { k: 'number', prompt: T.q(n), answer: list.length, hint: T.hint(n), after: { k: 'compare', left: [list[0]!.rows, list[0]!.cols], right: [list[list.length - 1]!.rows, list[list.length - 1]!.cols] } } as PartSpec;
        }),
    };
  },
  tens_bridge: () => {
    const T = S().tens_bridge;
    return {
      id: 'tens_bridge',
      title: T.title,
      goal: T.goal,
      examples: [frames(T.ex1, [{ k: 'array', rows: 7, cols: 8 }, { k: 'bundles', tens: 7 }])],
      guided: [],
      unavailable: (ctx) => (ctx.knownPairs.length ? null : T.locked),
      tryIt: (rng, ctx) =>
        rng.shuffle(ctx.knownPairs).slice(0, 3).map((p) => {
          const [a, b] = rng.next() < 0.5 ? [p.a, p.b] : [p.b, p.a];
          return { k: 'number', prompt: T.q(a, b), answer: a * b * 10, hint: T.hint(a, b) } as PartSpec;
        }),
    };
  },
};
