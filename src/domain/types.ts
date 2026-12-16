/** טיפוסי הליבה של אלוף הכפל. ראו סעיף 10.1 במפרט. */

export type PairKey = `${number}_${number}`;
export type Tier = 1 | 2 | 3 | 4;
export type LocalDate = string; // YYYY-MM-DD בלוח השנה המקומי

export type MasteryState = 'unseen' | 'learning' | 'independent' | 'stable';
export type DivisionState = 'unseen' | 'learning' | 'independent';

export type ThemeId = 'default_bootcamp' | 'sci_fi' | 'fantasy' | 'sports';
export type InputType = 'numpad' | 'keyboard';
export type ResponseKind = 'open' | 'choice' | 'build' | 'identify_multiples' | 'motor';
export type Representation = 'standard' | 'groups' | 'array' | 'number_line' | 'division';
export type QuestionReason =
  | 'due_review'
  | 'recall_after_difficulty'
  | 'in_session_recall'
  | 'reinforce'
  | 'confidence'
  | 'new'
  | 'anchor_start'
  | 'division'
  | 'free_choice'
  | 'focused'
  | 'targeted'
  | 'supporting'
  | 'assessment'
  | 'challenge'
  | 'retrieval'
  | 'intro'
  | 'legacy_verify'
  | 'fill';
export type HelpKind = 'none' | 'hint' | 'drawing' | 'reveal' | 'demo';

export type SessionMode =
  | 'NORMAL'
  | 'SHORT'
  | 'FOCUSED'
  | 'TARGETED'
  | 'FREE'
  | 'INTRO'
  | 'ASSESSMENT_FULL'
  | 'ASSESSMENT_PARTIAL'
  | 'GRADED_CHALLENGE'
  | 'RETRIEVAL_CHALLENGE';

export type AccessoryId = 'birthday_hat' | 'wisdom_glasses' | 'sword_badge' | 'gold_crown' | 'magic_wings';
export type KifliStage = 1 | 2 | 3 | 4 | 5 | 6;

export interface PairObservation {
  /** מזהה השאלה – למניעת רישום כפול */
  questionId: string;
  sessionId: string;
  mode: SessionMode;
  date: LocalDate;
  /** חותמת זמן (ms) של הניסיון */
  at: number;
  displayA: number;
  displayB: number;
  /** האם התשובה הראשונה נכונה */
  firstCorrect: boolean;
  firstAnswer: number | null;
  help: HelpKind;
  helpBeforeAttempt: boolean;
  skipped: boolean;
  inputType: InputType;
  responseKind: ResponseKind;
  /** שאלה ישירה (התוצאה חסרה) בכפל */
  direct: boolean;
  /** true כשהשאלה הייתה חזרה שהגיע זמנה */
  dueReview: boolean;
  /** האם התצפית נספרת כהזדמנות עצמאית (חלון ההערכה) */
  independentOpportunity: boolean;
  /** האם הייתה הצלחה עצמאית */
  independentSuccess: boolean;
  activeMs: number | null;
  timingValid: boolean;
}

export interface PairRecord {
  key: PairKey;
  a: number;
  b: number;
  tier: Tier;
  masteryState: MasteryState;
  needsRefresh: boolean;
  observations: PairObservation[];
  /** אינדקס התצפית הראשונה בחלון ההערכה הנוכחי (אחרי חזרה ללמידה מתחיל חלון חדש) */
  evaluationWindowStart: number;
  recentValidTimesMs: Record<InputType, number[]>;
  reviewStep: number;
  nextReviewLocalDate: LocalDate | null;
  /** תאריך אחרון שבו שלב החזרה התקדם (לכל היותר פעם ביום) */
  lastReviewAdvanceDate: LocalDate | null;
  lastPromotionDate: LocalDate | null;
  lastIndependentSuccess: LocalDate | null;
  lastPracticedDate: LocalDate | null;
  inSessionRecallStatus: 'none' | 'pending' | 'done';
  divisionState: DivisionState;
  divisionObservations: PairObservation[];
  quickRecall: boolean;
  legacyVerifiedPending: boolean;
  /** ספירת ניסיונות שבהם נפתר בעזרת אותה אסטרטגיה (ל״ללמד את קיפלי״) */
  strategyUses: Record<string, number>;
}

export interface Achievement {
  id: string;
  title: string;
  icon: string;
  unlockedAt: number;
}

export interface KifliState {
  evolutionPoints: number;
  stage: KifliStage;
  accessories: AccessoryId[];
  equippedAccessories: AccessoryId[];
  stickers: string[];
  earnedMilestoneIds: string[];
  lastBirthdayDate: LocalDate | null;
}

export interface BreakTickets {
  available: number;
  earnedToday: number;
  date: LocalDate | null;
}

export interface Preferences {
  displayMode: 'dark' | 'light';
  calm: boolean;
  reducedMotion: boolean;
  niqqud: boolean;
  effects: boolean;
  errorSound: boolean;
  music: boolean;
  speech: boolean;
  vibration: boolean;
  /** כפולות שנבחרו (ריק = כל הלוח) */
  selectedMultipliers: number[];
  track: 'learn_together' | 'know_some' | 'choose' | 'intro';
  divisionTrack: boolean;
  retrievalChallengeEnabled: boolean;
  retrievalChallengeTargetMs: number | null;
  maxBreakTicketsPerDay: number;
  stopSuggestion: boolean;
}

export interface DailyHistoryEntry {
  date: LocalDate;
  stableCount: number;
  totalXp: number;
  masteryByMultiplier: Record<number, number>;
  sessions: number;
  questions: number;
  firstTryCorrect: number;
  accuracyByMode: Partial<Record<SessionMode, { asked: number; correct: number }>>;
}

export interface SessionQuestion {
  questionId: string;
  pairKey: PairKey;
  displayA: number;
  displayB: number;
  kind: 'multiply' | 'missing_a' | 'missing_b' | 'divide';
  /** במכפלה: התשובה. בחילוק: המנה. בגורם חסר: הגורם */
  answer: number;
  reason: QuestionReason;
  showPreDemo: boolean;
  /** ייצוג (באימון ממוקד לזוג יחיד ובהיכרות) */
  representation: Representation;
  responseKind: ResponseKind;
  isRecall: boolean;
  dueReview: boolean;
}

export interface QuestionOutcome {
  questionId: string;
  firstAnswer: number | null;
  correctedAnswers: number[];
  help: HelpKind;
  helpBeforeAttempt: boolean;
  skipped: boolean;
  finalCorrect: boolean;
  independentCorrect: boolean;
  activeMs: number | null;
  timingValid: boolean;
  inputType: InputType;
  pointsAwarded: number;
  submitted: boolean;
}

export interface ActiveSession {
  sessionId: string;
  mode: SessionMode;
  startedAt: number;
  date: LocalDate;
  questions: SessionQuestion[];
  index: number;
  outcomes: QuestionOutcome[];
  xpEarned: number;
  /** האם השאלה הנוכחית כבר נחשפה (אחרי רענון – הזמן לא תקף) */
  currentRevealed: boolean;
  currentSubmitted: boolean;
  consecutiveDifficulties: number;
  meta: Record<string, unknown>;
}

export interface AssessmentAnswer {
  pairKey: PairKey;
  displayA: number;
  displayB: number;
  answer: number | null;
  correct: boolean;
  skipped: boolean;
}

export interface AssessmentRecord {
  assessmentId: string;
  type: 'full' | 'partial';
  length: number;
  date: LocalDate;
  at: number;
  answers: AssessmentAnswer[];
  correct: number;
}

export interface UserProfile {
  profileId: string;
  nickname: string;
  avatar: string;
  isGuest: boolean;
  createdAt: number;
  totalXp: number;
  bestTrainingScore: Record<string, number>;
  assessmentBests: Record<string, number>;
  currentTheme: ThemeId;
  unlockedThemes: ThemeId[];
  celebratedMilestones: string[];
  achievements: Achievement[];
  cumulativePracticeDays: number;
  practiceDates: LocalDate[];
  lastActiveDate: LocalDate | null;
  sessionsCompleted: number;
  sessionsToday: { date: LocalDate | null; count: number };
  kifli: KifliState;
  gameHighScores: Record<string, number>;
  breakTickets: BreakTickets;
  motorBaselineMs: Record<InputType, number | null>;
  motorCalibratedAt: Record<InputType, LocalDate | null>;
  preferences: Preferences;
  dailyHistory: DailyHistoryEntry[];
  pendingNextSessionRecalls: PairKey[];
  activeSession: ActiveSession | null;
  assessmentHistory: AssessmentRecord[];
  previousTestErrors: PairKey[];
  storage: { persisted: boolean | null; lastBackupDate: LocalDate | null; installBannerShown: boolean; lastBackupReminder: LocalDate | null };
  /** מזהי אירועים שכבר נרשמו (איחוד פעולות חוזרות) */
  processedEventIds: string[];
  teachKifliCount: number;
  teachKifliStrategies: string[];
  verifiedDecompositions: Record<string, string[]>;
  /** התקדמות במעבדה: תחנות, שיעור האפס והרחבות (סעיף 7) */
  labProgress: Record<string, LabEntry>;
  lastInputType: InputType | null;
  onboardingDone: boolean;
  legacy: { breakGamesPlayed?: number; hasSeen50PointsUnlock?: boolean; extra?: Record<string, unknown>; [k: string]: unknown } | null;
}

export interface LabEntry {
  /** כמה פעמים הושלם הניסיון העצמאי */
  completions: number;
  lastDate: LocalDate;
  /** ״חזרה בהמשך״: מתי כדאי לחזור לתחנה */
  nextReview: LocalDate | null;
  reviewStep: number;
  /** בחירה אישית בתחנה (למשל הדרך המועדפת בתחנה 6) */
  choice: string | null;
}

export interface ProfileEnvelope {
  schemaVersion: number;
  revision: number;
  profile: UserProfile;
  pairs: Record<PairKey, PairRecord>;
}

export interface StoreIndex {
  schemaVersion: number;
  profileIds: string[];
  activeProfileId: string | null;
}
