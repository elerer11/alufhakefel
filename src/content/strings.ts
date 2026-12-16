import { he, type Txt } from './he';

export const strings = he;

/** מחזיר את הטקסט, בגרסה מנוקדת אם הופעל מצב ניקוד ויש גרסה כזו. */
export function txt(entry: Txt, niqqud: boolean): string {
  if (typeof entry === 'string') return entry;
  return niqqud ? entry.n : entry.t;
}
