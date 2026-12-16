import { lazy, Suspense } from 'react';
import type { Milestone } from '../domain/scoring';

// החגיגה (motion + confetti) נטענת רק כשיש מה לחגוג. ה־Service Worker שומר גם את הקובץ הזה לעבודה offline.
const WorldUnlockAnimation = lazy(() => import('./WorldUnlockAnimation').then((m) => ({ default: m.WorldUnlockAnimation })));

export function UnlockCelebration({ sessionId, celebrations }: { sessionId: string; celebrations: readonly Milestone[] }) {
  if (!celebrations.length) return null;
  return (
    <Suspense fallback={null}>
      <WorldUnlockAnimation sessionId={sessionId} celebrations={celebrations} />
    </Suspense>
  );
}
