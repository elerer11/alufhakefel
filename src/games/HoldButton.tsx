import type { ReactNode } from 'react';
import { Button } from '../ui/Button';
import { holdHandlers } from './engine';

/** כפתור שלוחצים עליו ומחזיקים (שמאלה, ימינה): פעיל כל עוד הוא לחוץ – במגע, בעכבר או במקלדת */
export function HoldButton({ onHold, label, testId, children }: { onHold(on: boolean): void; label: string; testId: string; children: ReactNode }) {
  return (
    <Button className="flex items-center justify-center" aria-label={label} {...holdHandlers(onHold)} data-testid={testId}>
      {children}
    </Button>
  );
}
