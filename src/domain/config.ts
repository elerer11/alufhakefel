/**
 * כל ערך מספרי של האפליקציה נמצא כאן (ספים, זמנים, נקודות, מרווחים, משקלים).
 * אין מספרי קסם בקוד: כל מודול מייבא מהקובץ הזה.
 * לשינוי התנהגות – משנים ערך כאן ובונים מחדש (ראו README).
 */
export const config = {
  /** מרווחי חזרה מרווחת, בימים בלוח השנה המקומי */
  reviewIntervalsDays: [1, 3, 7, 14, 30],
  points: { independentFirstTry: 10, afterHelp: 5, revealOrSkip: 0, structuredGameRound: 5 },
  /** סף XP לכל אחד משישת שלבי קיפלי */
  kifliStages: [0, 50, 150, 300, 600, 1200],
  unlocks: { starCatcher: 50, sci_fi: 150, breakout: 150, fantasy: 300, snake: 300, sports: 600, pong: 600 },
  accessoryEveryPracticeDays: 3,
  maxBreakTicketsPerDay: 3,
  maxBreakTicketsPerDayRange: [0, 6],
  breakRoundMaxMinutes: 3,
  dailySessionsSuggestion: 2,
  /** אחרי כמה ימים בלי תרגול קיפלי מקבל את פני הילד במשפט ״חזרה אחרי הפסקה״ */
  returnAfterBreakDays: 3,
  sessionMix: {
    normal: { due: 4, reinforce: 3, confidence: 2, new: 1 },
    short: { due: 2, reinforce: 2, confidence: 1 },
  },
  focusedMix: { target: 7, review: 3 },
  assessmentLevelMix: [4, 5, 6, 5],
  assessmentLength: 20,
  assessmentMinSharedPairs: 4,
  gradedChallengeMix: [1, 2, 3, 4],
  recallAfterErrorGap: [2, 4],
  maxConsecutiveHard: 2,
  divisionQuestionsPerSession: { normal: 2, short: 1 },
  quickRecallMs: 3000,
  retrievalChallengeTargetMs: 3000,
  timingSamples: { min: 3, max: 5 },
  timeBucketsSec: [3, 10, 20],
  minErrorPatternQuestions: 2,
  correctFeedbackMs: 420,
  goldChainAfter: 4,
  unlockAnimationMaxMs: 5000,
  backupReminderDays: 14,
  touchTargetMinPx: 48,

  /* ---------- ערכים נוספים שנדרשים במפרט (מתועדים ב־DECISIONS.md) ---------- */
  /** טווח הגורמים בלוח */
  factorMin: 1,
  factorMax: 10,
  /** מספר הזוגות בקטלוג (1..10, a ≤ b) */
  pairCount: 55,
  /** גודל תשובה מרבי בלוח המקשים */
  answerMaxDigits: 3,
  /** אורכי סבבים */
  sessionLength: { normal: 10, short: 5, intro: 6, focusedSingle: 5, gradedChallenge: 10 },
  freePracticeLengths: [5, 10],
  retrievalChallengeLengths: [5, 10],
  /** תרגול חופשי נותן כרטיס הפסקה רק מאורך זה ומעלה */
  freePracticeTicketMinLength: 5,
  /** כינוי: אורך אחרי trim */
  nicknameLength: { min: 1, max: 20 },
  /** כיול הקלדה: כמה מספרים, ופעם בכמה ימים */
  motorCalibration: { samples: 3, everyDays: 30 },
  /** כמה ספירות לאחור לפני אימון/מבדק */
  countdownFrom: 3,
  countdownStepMs: 1000,
  /** שער הורים */
  parentGate: { min: 100, max: 999, maxAttempts: 3, validMs: 10 * 60_000 },
  /** יעדי זמן לבחירה באתגר שליפה (שניות) */
  retrievalTargetOptionsSec: [3, 5, 8],
  /** מספר האפשרויות בשאלת בחירה (תשובה + מסיחים) */
  choiceOptions: 4,
  /** כמה רשומות היסטוריה יומית נשמרות */
  dailyHistoryMax: 30,
  /** אזור ההורים: ימים בגרף, ניסיונות אחרונים לבחירת זוגות לחיזוק, מספר כפתורים מרבי בפעילות לבית, גודל לוח הבינגו */
  parentReport: { chartDays: 30, recentAttempts: 6, maxButtons: 40, bingoSize: 4 },
  /** כמה מבדקים שמורים מכל סוג */
  assessmentHistoryPerType: 2,
  /** יציבות: חלון הערכה ותנאים */
  mastery: {
    independentMinSuccesses: 2,
    stableWindow: 4,
    stableMinSuccessesInWindow: 3,
    stableMinOpportunities: 3,
    stableMinLocalDays: 2,
    demoteAfterConsecutiveErrors: 2,
  },
  /** כמה ניסיונות זמן תקפים לשמור לכל סוג קלט */
  recentTimesPerInput: 5,
  /** שליפה מהירה: חציון שלוש ההצלחות האחרונות */
  quickRecallSamples: 3,
  /** כמה זמן (ms) לוקחת אנימציית ספירה/משוב לפני שאפשר להתקדם */
  minQuestionLockMs: 150,
  /** ייבוא: גודל קובץ מרבי (בתים) */
  importMaxBytes: 2_000_000,
  /** שיעור כפולות בזמן הקראה */
  speech: { rate: 0.95, pitch: 1.05 },
  /** שמע: מגבלת קולות בו־זמנית, ועוצמות ברירת מחדל */
  audio: { maxVoices: 8, master: 0.8, effects: 0.6, music: 0.25, speechDuck: 0.35, rampSec: 0.02, menuNotes: [261.63, 329.63, 392.0, 329.63, 293.66, 349.23],
    /** מצב רגוע: עוצמת האפקטים כפול המקדם הזה */
    calmEffectsFactor: 0.4,
    /** לופ רך לכל עולם (תדרים בהרץ) */
    worldNotes: {
      default_bootcamp: [261.63, 329.63, 392.0, 329.63, 293.66, 349.23],
      sci_fi: [220.0, 329.63, 440.0, 392.0, 329.63, 246.94],
      fantasy: [293.66, 369.99, 440.0, 493.88, 440.0, 369.99],
      sports: [196.0, 246.94, 293.66, 392.0, 293.66, 246.94],
    },
  },
  /** חגיגת פתיחה: משך מרבי וכמות קונפטי מוגבלת */
  celebration: { maxMs: 5000, confettiParticles: 80 },
  /** נעילת סבב בין לשוניות: אחרי כמה זמן נעילה נחשבת נטושה */
  tabLockStaleMs: 15_000,
  tabLockHeartbeatMs: 5_000,
  /** גודל מרבי של בלון/פריט אחר וכו' מוגדר במשחקים עצמם בהמשך */

  /* ---------- שלב 5: מעבדה, קיפלי מתייעץ, ללמד את קיפלי ומשחקי חשיבה ---------- */
  /** דוגמה מונפשת במעבדה ובהדגמות המשחקים: זמן לכל תמונה */
  lab: { exampleFrameMs: 1800 },
  /** משחק לימודי מובנה: סבב מזכה בנקודות רק עם לפחות כך משימות מתמטיות */
  structuredRound: { minMathTasks: 3 },
  /** משחקי חשיבה: 3 משימות מדורגות; 10 לעצמאי, 5 אחרי רמז, 0 לצפייה */
  thinkingGames: { tasks: 3, independent: 10, afterHint: 5, viewed: 0 },
  /** קיפלי מתייעץ: שלוש משימות לסבב (אותו ניקוד מקומי) */
  consults: { tasks: 3 },
  /** ללמד את קיפלי: נפתח אחרי שימושים באותה דרך לאותו זוג; ההישג אחרי מספר דרכים שונות */
  teachKifli: { minUses: 3, achievementStrategies: 3 },
  /** הישג ״שתי דרכים״: מספר פירוקים שונים ומאומתים לאותו תרגיל */
  twoWaysMin: 2,
  /** אדריכלי החלל: לוח 10×10, משימה ראשונה מ־24 אריחים, מטרות עד 60 */
  architects: { boardSide: 10, firstTarget: 24, maxTarget: 60, findAllMin: 2 },
  /** גשר הכפל: המשימה הראשונה 7 מקטעים של 8 אורות; טווח שורות ועמודות להגרלה */
  bridge: { first: [7, 8], rows: [3, 9], cols: [3, 9] },
  /** בלשי המספרים: טווח החיפוש במנעול */
  detectives: { lockMax: 100 },

  starCatcher: { challengeSec: 30, calmItems: 15, spawnStartMs: 600, spawnStepMs: 50, spawnMinMs: 200, stepEveryPoints: 50 },
  /** אוספים כוכבים – ערכים שהאפיון לא קבע: מהירות נפילה (גובה המסך בשנייה), תקרה, מרווח בטור ונקודות */
  starCatcherPhysics: { columns: 3, fallStart: 0.22, fallStep: 0.03, fallMax: 0.5, columnGap: 0.28, starPoints: 10, cloudPenalty: 10 },
  breakout: { rows: 5, cols: 7, lives: 3, widePaddleSec: 8 },
  /** שובר הלבנים – מגרש וירטואלי 400×600, מחבט 25% ברוחב ו־15 בגובה, כדור ברדיוס 8 */
  breakoutPhysics: { width: 400, height: 600, paddleWidthShare: 0.25, paddleHeight: 15, paddleBottomGap: 40, ballRadius: 8, firstBallSpeed: 240, ballSpeed: 340, maxBounceDeg: 60, minVerticalShare: 0.35, paddleSpeed: 420, wideFactor: 1.6, wideEveryBricks: 10, brickPoints: 10, brickTop: 60, brickGap: 6, brickHeight: 22, maxStep: 4 },
  snake: { grid: 25, speedsMs: [180, 120, 90], swipePx: 30 },
  /** סנייק – גודל מרבי של הלוח בפיקסלים ומספר חלקיקים באכילה */
  snakeView: { maxPx: 500, particles: 12, foodPoints: 10 },
  pong: { winScore: 5, aiReaction: [0.08, 0.15, 0.25], speedUpPerHit: 0.05 },
  /** פונג – מגרש 600×800, מחבטים, מהירות כדור ותקרה, המתנה לפני הגשה, חלקיקים ושובל */
  pongPhysics: { width: 600, height: 800, paddleWidth: 110, paddleHeight: 14, paddleGap: 36, ballRadius: 10, ballSpeed: 380, maxSpeedFactor: 2, serveDelayMs: 900, maxServeDeg: 35, maxBounceDeg: 55, playerSpeed: 620, cpuMaxSpeed: [200, 300, 420], particles: 10, trail: 8, centerReturn: 0.04, swipeSmoothing: 0.35, maxWidthPx: 450 },
  raceway: {
    calmGates: 8,
    challengeSec: 60,
    accelEvery: 5,
    accelStep: 0.05,
    maxSpeedFactor: 1.5,
    errorSlowFactor: 0.4,
    errorSlowSec: 1,
  },
  balloons: { calmScreens: 6, challengeSec: 30, minSpawnMs: 300 },

  /* ---------- שלב 6: משחקי הלמידה והפסקת התנועה ---------- */
  /** מרוץ הניאון: ספי הרצף לקושי המסיחים (±10 → ±2/±5 → ans±a/b), מהירות בסיס (מרחק אופק לשנייה), ונקודת העצירה לפני השער במצב רגוע */
  racewayDifficulty: { midStreak: 3, highStreak: 6, baseGatesPerSec: 0.32, calmStopZ: 0.1 },
  /** מסיבת בלונים באתגר: קצב הופעה התחלתי, צעד לכל 50 נקודות, ומהירות עלייה (גובה מסך בשנייה) */
  balloonsChallenge: { spawnStartMs: 900, spawnStepMs: 100, stepEveryPoints: 50, riseStart: 0.12, riseStep: 0.02, riseMax: 0.3, targetShare: 0.5 },
  /** סיפורי כפל: 5 סיפורים לסבב */
  stories: { perRound: 5 },
  /** זיכרון משפחות: 3 סבבים של 6 זוגות */
  memory: { rounds: 3, pairs: 6 },
  /** חוקרי לוח המאה: הכפולה הראשונה, זוג הכפולות המשותפות הראשון, וכמה כפולות שונות במשימה 3 */
  hundredChart: { firstBase: 4, firstCommon: [3, 4], tablesNeeded: 4 },
  /** זזים עם קיפלי: 6 תנועות של 10 שניות */
  movementBreak: { moves: 6, moveSec: 10 },
} as const;

export type AppConfig = typeof config;
