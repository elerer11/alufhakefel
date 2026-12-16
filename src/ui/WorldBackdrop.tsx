import type { ThemeId } from '../domain/types';
import { WorldScene } from './WorldScene';

/**
 * רקע. במסכי הבית והעולמות (full): נוף העולם, רשת פרספקטיבה, נקודות אור והחשכת שוליים.
 * בשאר המסכים – ובמיוחד במסך הפתרון – רקע יציב עם רמז לעולם בלבד, בלי שום תנועה.
 */
export function WorldBackdrop({ world, full }: { world: ThemeId; full: boolean }) {
  if (!full) {
    return (
      <div className="world-backdrop" aria-hidden="true">
        <div className="world-hint" />
      </div>
    );
  }
  return (
    <div className="world-backdrop" aria-hidden="true">
      <WorldScene world={world} className="world-scene" fit="meet" />
      <div className="orb" style={{ width: 320, height: 320, top: '8%', insetInlineStart: '-80px', background: 'var(--cyan)' }} />
      <div className="orb" style={{ width: 260, height: 260, top: '30%', insetInlineEnd: '-60px', background: 'var(--fuchsia)' }} />
      <div className="grid-floor" />
      <div className="vignette" />
    </div>
  );
}
