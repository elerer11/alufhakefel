# CLAUDE.md – אלוף הכפל

## כלל מחייב: מיזוג ל־main
**לעולם אין למזג ל־`main`, לדחוף ל־`main` או לפתוח מיזוג אוטומטי ל־`main` בלי אישור מפורש של בעל הריפוזיטורי במילים ״תעלה לאוויר״.**

- כל עבודה נעשית בענף נפרד, ונדחפת רק לענף הזה.
- אישור כללי (״כן״, ״מעולה״, ״אפשר להמשיך״, ״תמזג״) **אינו** אישור למיזוג ל־`main`. רק המילים ״תעלה לאוויר״ באותה הודעה.
- האישור תקף לשינוי שעליו הוא ניתן בלבד, ולא למיזוגים הבאים.
- לפני מיזוג שאושר: מריצים את כל הבדיקות (למטה). אם משהו נכשל – לא ממזגים, ומדווחים.

## Rule (English)
Never merge into, push to, or enable auto-merge into `main` without the repository owner's explicit approval in the exact words "תעלה לאוויר". Any other approval does not count. One approval covers only the change it was given for.

## פקודות
```bash
npm ci
npm run typecheck
npm run lint
npm test
npm run build
npm run build:standalone
npm run test:e2e
```
בדיקות הדפדפן רצות מול בניית הייצור, ולכן מריצים קודם `npm run build` ו־`npm run build:standalone`.

## הקשר
- ההחלטות והנימוקים: `DECISIONS.md`. הוראות התקנה ופקודות: `README.md`. דוח הסיום: `docs/final-report.md`.
- כל ערך מספרי ב־`src/domain/config.ts`. כל טקסט בקובצי `src/content`.
- האפליקציה לא שולחת נתונים לשום מקום. אין להוסיף שירות חיצוני, SDK או בקשת רשת לדומיין חיצוני.
