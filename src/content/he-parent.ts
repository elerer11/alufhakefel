import { ltr } from './format';

/**
 * טקסט אזור ההורים ודפי ההדפסה (סעיף 4י). הטקסט כאן למבוגרים, ולכן בלי ניקוד.
 * בלי כינויים שיפוטיים לזמן או לטעויות – רק מה נמדד ומה הוא אומר.
 */
const pairText = (a: number, b: number) => ltr(`${a} × ${b}`);
const pairs = (n: number) => (n === 1 ? 'זוג אחד' : `${n} זוגות`);
const attempts = (n: number) => (n === 1 ? 'ניסיון אחד' : `${n} ניסיונות`);
const days = (n: number) => (n === 1 ? 'יום אחד' : `${n} ימים`);
const questions = (n: number) => (n === 1 ? 'שאלה אחת' : `${n} שאלות`);
const pct = (part: number, total: number) => `${Math.round((part / total) * 100)}%`;
const shortDate = (d: string) => {
  const [, m, day] = d.split('-');
  return ltr(`${Number(day)}.${Number(m)}`);
};

export const parentStrings = {
  parent: {
    title: 'אזור הורים',
    intro: (nick: string) => `נתוני הלמידה של ${nick}. כל מספר מגיע עם הסבר קצר: מה נמדד ומה אפשר ללמוד ממנו.`,
    tabs: { data: 'נתונים', print: 'דפים להדפסה', settings: 'הגדרות וגיבוי' },
    home: 'חזרה הביתה',
    noData: 'אין נתונים',
    noDataYet: 'אין עדיין נתונים. הנתונים יופיעו אחרי האימון הראשון.',
    date: shortDate,

    installTitle: 'כדי שההתקדמות לא תימחק, הוסיפו את אלוף הכפל למסך הבית',
    installWhy: 'הדפדפן לא הגדיר את האחסון כקבוע, ולכן כשחסר מקום הוא עלול למחוק את הנתונים. אפליקציה שנוספה למסך הבית מוגנת יותר.',
    installIos: 'באייפון ובאייפד (ספארי): כפתור השיתוף › ״הוספה למסך הבית״.',
    installAndroid: 'באנדרואיד (כרום): תפריט שלוש הנקודות › ״הוספה למסך הבית״ או ״התקנת אפליקציה״.',
    installOk: 'הבנתי',
    backupTitle: 'הגיע הזמן לגבות',
    backupText: (last: string | null) => `${last ? `הגיבוי האחרון: ${shortDate(last)}.` : 'עוד לא נעשה גיבוי.'} גיבוי הוא קובץ קטן ששומרים במחשב או בענן שלכם, ואפשר לייבא אותו בכל מכשיר.`,
    backupNow: 'לגיבוי עכשיו',
    backupLater: 'אחר כך',

    coverageTitle: 'כיסוי הלוח',
    coverage: (seen: number, total: number) => `${seen} מתוך ${total}`,
    coverageExplain: 'כמה מתוך 55 הזוגות בלוח (1 עד 10, כש־3 × 4 ו־4 × 3 הם אותו זוג) כבר תורגלו לפחות פעם אחת.',
    states: { unseen: 'עוד לא תורגלו', learning: 'בלמידה', independent: 'מצליחים לבד', stable: 'זוכרים לאורך זמן' } as const,
    refresh: (n: number) => `${pairs(n)} מסומנים ״נרענן״ אחרי טעות בודדת.`,
    statesExplain: '״זוכרים לאורך זמן״ – הצלחות עצמאיות על פני כמה ימים, גם בחזרה שהגיע זמנה. מהירות לא משפיעה על המצב.',

    firstTryTitle: 'הצלחה בניסיון הראשון',
    firstTry: (part: number, total: number) => `${part} מתוך ${attempts(total)} (${pct(part, total)})`,
    firstTryZero: (total: number) => `0 הצלחות מתוך ${attempts(total)}`,
    firstTryExplain: 'ניסיון ראשון שנענה בלי עזרה מראש. דילוג או עזרה לפני ניסיון לא נספרים כאן כטעות.',

    helpTitle: 'שימוש בעזרה',
    help: (part: number, total: number) => (part === 0 ? `לא נעשה שימוש בעזרה (${attempts(total)})` : `${part} מתוך ${attempts(total)} (${pct(part, total)})`),
    helpExplain: 'רמז, ציור, הדגמה או צפייה בפתרון. עזרה היא חלק מהלמידה, והזוג פשוט חוזר מחר.',

    reviewsTitle: 'חזרות',
    reviews: (due: number, done: number) => `${done === 0 ? 'עוד לא נעשו חזרות היום' : `נעשו היום: ${pairs(done)}`}. מחכות: ${due === 0 ? 'אין' : pairs(due)}.`,
    reviewsExplain: 'חזרה מרווחת אחרי 1, 3, 7, 14 ו־30 ימים. חזרה שהוחמצה נשארת בתור, בלי קנס.',

    divisionTitle: 'מסלול החילוק',
    divisionOff: 'המסלול כבוי. אפשר להפעיל אותו בהגדרות.',
    division: (independent: number, learning: number) => `מצליחים לבד: ${pairs(independent)}. בלמידה: ${pairs(learning)}.`,
    divisionExplain: 'מצב החילוק נפרד ממצב הכפל ולא משפיע עליו.',

    quickTitle: 'שליפה מהירה',
    quick: (n: number) => (n === 0 ? 'אין עדיין זוגות עם שליפה מהירה' : `${pairs(n)}`),
    quickExplain: 'זוג שחציון זמן השליפה בשלוש ההצלחות האחרונות קטן מ־3 שניות (אחרי הפחתת זמן ההקלדה). זה לא מדד שליטה ולא משפיע עליה.',

    trendTitle: 'מגמה בין מבדקים',
    trend: (shared: number, prev: number, cur: number) => `ב־${questions(shared)} שהופיעו בשני המבדקים: ${prev} נכונות בקודם, ${cur} נכונות באחרון.`,
    trendDates: (a: string, b: string) => `המבדקים מ־${shortDate(a)} ומ־${shortDate(b)}.`,
    noTrend: 'אין עדיין שני מבדקים מאותו סוג עם שאלות משותפות, ולכן אין השוואה.',
    trendExplain: 'משווים רק שאלות שהופיעו בשני המבדקים. מבדק הוא מדגם, לא תמונה של כל הלוח.',
    historyTitle: 'היסטוריית מבדקים',
    assessmentType: { full: 'מבדק מלא', partial: 'מבדק חלקי' } as const,
    assessmentRow: (correct: number, length: number) => `${correct} מתוך ${length}`,
    noAssessments: 'עוד לא נעשה מבדק.',

    chartTitle: (n: number) => `פעילות יומית – ${days(n)} אחרונים`,
    chartExplain: 'גובה העמודה: מספר השאלות שנענו באותו יום. יום בלי פעילות מסומן בקו מקווקו – ״אין נתונים״, לא אפס.',
    chartLabel: (active: number, total: number) => `גרף עמודות של מספר השאלות ביום. ${days(active)} עם פעילות מתוך ${total}. הנתונים המלאים בטבלה.`,
    chartBar: (date: string, q: number, ok: number) => `${shortDate(date)}: ${questions(q)}, ${ok} נכונות בניסיון ראשון`,
    chartEmpty: (date: string) => `${shortDate(date)}: אין נתונים`,
    showTable: 'הצגה כטבלה',
    showChart: 'הצגה כגרף',
    colDate: 'תאריך',
    colQuestions: 'שאלות',
    colFirstTry: 'נכונות בניסיון ראשון',
    colStable: 'זוגות יציבים',
    axisMax: (n: number) => `${n}`,

    accuracyTitle: 'דיוק לפי סוג פעילות',
    accuracyExplain: 'אחוז התשובות הנכונות בניסיון הראשון, לפי סוג האימון. משחקי ההפסקה לא נמדדים כאן.',
    groups: { training: 'אימון רגיל וקצר', focused: 'אימון ממוקד', intro: 'היכרות', assessment: 'מבדקים', challenge: 'אתגרים' } as const,
    accuracy: (correct: number, asked: number) => `${correct} מתוך ${asked} (${pct(correct, asked)})`,

    timingTitle: 'זמני תגובה (למבוגר בלבד)',
    timingExplain: 'הזמן מרגע שהתרגיל מוצג עד האישור. מוצג רק כשיש לפחות 3 מדידות תקפות. זמן איטי הוא לא בעיה – הוא לא משפיע על הניקוד או על המצב.',
    inputTypes: { numpad: 'לוח מספרים במסך', keyboard: 'מקלדת' } as const,
    median: (ms: number) => `חציון: ${ltr((ms / 1000).toFixed(1))} שניות`,
    notEnough: 'אין עדיין מספיק מדידות (צריך לפחות 3 הצלחות עם מדידה תקפה).',
    buckets: ['עד 3 שניות', '3 עד 10 שניות', '10 עד 20 שניות', 'יותר מ־20 שניות'] as const,
    bucketCount: (n: number) => (n === 1 ? 'תשובה אחת' : `${n} תשובות`),

    errorsTitle: 'השערות על דפוסי טעות',
    errorsExplain: 'רק השערה, ורק כשאותו דפוס חזר בשתי שאלות שונות לפחות. כדאי לבדוק בשיחה עם הילד.',
    noErrors: 'אין דפוס טעות שחזר בשתי שאלות שונות.',
    errorKinds: {
      addition: 'חיבור במקום כפל',
      missing_group: 'קבוצה אחת חסרה',
      extra_group: 'קבוצה אחת מיותרת',
      missing_in_group: 'פריט אחד חסר בכל קבוצה',
      extra_in_group: 'פריט אחד מיותר בכל קבוצה',
      digit_reversal: 'ספרות שהחליפו מקום',
      table_confusion: 'בלבול עם מכפלה אחרת מהלוח',
    } as Record<string, string>,
    errorExample: (a: number, b: number, ans: number) => `${pairText(a, b)} – נענה ${ans}`,

    strengthenTitle: 'זוגות לחיזוק',
    strengthenExplain: 'זוגות שהיו בהם קשיים בניסיונות האחרונים. האימון הרגיל כבר מחזיר אותם.',
    noStrengthen: 'אין כרגע זוגות שדורשים חיזוק.',
    pair: pairText,

    homeTitle: 'פעילות לבית',
    homeButtons: (total: number, rows: number) => `סדרו ${total} כפתורים ב־${rows} שורות שוות. כמה בכל שורה? נסו דרך אחרת.`,
    homeSkip: (step: number, to: number) => `ספרו יחד בקפיצות של ${step} עד ${to}. כמה קפיצות עשיתם? נסו להתחיל מהסוף ולספור אחורה.`,

    printTitle: 'דפים להדפסה',
    printExplain: 'בוחרים דף ולוחצים ״הדפסה״. הדף מותאם לעמוד A4. בתצוגה המקדימה של הדפדפן אפשר לשמור גם כ־PDF.',
    printKinds: { weekly: 'סיכום שבועי', families: 'קלפי משפחות עובדות', bingo: 'בינגו כפל לשני שחקנים' } as const,
    print: 'הדפסה',
    back: 'חזרה לאזור ההורים',
    pickTables: 'כפולות לקלפים:',
    pickBingo: 'כפולות לבינגו (בלי בחירה – כל הלוח):',
    newBingo: 'לוחות חדשים',

    weeklyHeading: (nick: string) => `סיכום שבועי – ${nick}`,
    weeklyProgress: 'ההתקדמות השבוע',
    weeklyRange: (from: string, to: string) => `${shortDate(from)} עד ${shortDate(to)}`,
    weeklyActive: (n: number) => (n === 0 ? 'לא היה אימון השבוע.' : `התאמנו ב־${days(n)} השבוע.`),
    weeklyQuestions: (q: number, ok: number) => (q === 0 ? 'אין שאלות השבוע.' : `${questions(q)}, ${ok} מהן נכונות בניסיון הראשון.`),
    weeklyStable: (now: number, change: number | null) => `זוגות שזוכרים לאורך זמן: ${now} מתוך 55${change === null ? '' : change > 0 ? ` (${change} חדשים השבוע)` : ' (ללא שינוי השבוע)'}.`,
    weeklyFooter: 'אלוף הכפל · המידע נשמר רק במכשיר הזה.',

    familiesHeading: 'קלפי משפחות עובדות',
    familiesExplain: 'גוזרים לאורך הקווים. כל קלף: ארבעה תרגילים מאותה משפחה.',
    familiesNone: 'בוחרים לפחות כפולה אחת.',

    bingoHeading: 'בינגו כפל',
    bingoRules: 'שחקן אחד קורא תרגיל מרשימת הקריאה. כל שחקן שיש לו את התוצאה בלוח – מסמן. הראשון שמשלים שורה, טור או אלכסון – קורא ״בינגו!״ ובודקים יחד.',
    bingoPlayer: (n: number) => `לוח שחקן ${n === 1 ? 'א׳' : 'ב׳'}`,
    bingoCalls: 'רשימת קריאה (לגזור ולערבב)',
  },
};
