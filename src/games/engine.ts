import { useEffect, useRef, type RefObject } from 'react';

/**
 * תשתית משותפת למשחקי ה־Canvas (סעיף 9.1): לולאת delta-time עם הגבלת קפיצות פריים, והתאמת הקנבס
 * לגודל הקופסה ול־devicePixelRatio בלי לאפס את המשחק (גם בסיבוב מכשיר). כל המשאבים מנוקים ביציאה.
 */
export const MAX_FRAME_SEC = 0.05;

/** מריץ את frame בכל פריים כל עוד running. frame מחזיר false כדי לעצור את הלולאה */
export function useFrameLoop(running: boolean, frame: (dt: number) => boolean | void) {
  const cb = useRef(frame);
  useEffect(() => {
    cb.current = frame;
  });
  useEffect(() => {
    if (!running) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(MAX_FRAME_SEC, Math.max(0, (now - last) / 1000));
      last = now;
      if (cb.current(dt) === false) return;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [running]);
}

export interface Fit {
  /** רוחב וגובה בפיקסלי CSS */
  cssW: number;
  cssH: number;
  /** פיקסלי CSS ליחידת מגרש */
  scale: number;
}

/**
 * מתאים את הקנבס: רוחב הקופסה (עד maxCss), גובה לפי יחס המגרש, ובסיס devicePixelRatio.
 * onFit נקרא אחרי כל התאמה כדי לצייר מחדש את המצב הנוכחי.
 */
export function useFittedCanvas(boxRef: RefObject<HTMLElement | null>, canvasRef: RefObject<HTMLCanvasElement | null>, worldW: number, worldH: number, opts: { maxCss?: number; maxHeightShare?: number }, onFit: () => void) {
  const fitRef = useRef<Fit>({ cssW: worldW, cssH: worldH, scale: 1 });
  const cb = useRef(onFit);
  useEffect(() => {
    cb.current = onFit;
  });
  const maxCss = opts.maxCss ?? Infinity;
  const maxH = opts.maxHeightShare ?? 0.62;
  useEffect(() => {
    const box = boxRef.current;
    const c = canvasRef.current;
    if (!box || !c) return;
    const fit = () => {
      const dpr = window.devicePixelRatio || 1;
      const byWidth = Math.min(box.clientWidth, maxCss);
      const byHeight = (window.innerHeight * maxH * worldW) / worldH;
      const cssW = Math.max(120, Math.floor(Math.min(byWidth, byHeight)));
      const cssH = Math.round((cssW * worldH) / worldW);
      c.width = Math.round(cssW * dpr);
      c.height = Math.round(cssH * dpr);
      c.style.width = `${cssW}px`;
      c.style.height = `${cssH}px`;
      fitRef.current = { cssW, cssH, scale: cssW / worldW };
      cb.current();
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(box);
    window.addEventListener('orientationchange', fit);
    return () => {
      ro.disconnect();
      window.removeEventListener('orientationchange', fit);
    };
  }, [boxRef, canvasRef, worldW, worldH, maxCss, maxH]);
  return fitRef;
}

/** הקשר ציור בקואורדינטות המגרש (כולל devicePixelRatio) */
export function worldContext(c: HTMLCanvasElement, worldW: number): CanvasRenderingContext2D | null {
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  const k = c.width / worldW;
  ctx.setTransform(k, 0, 0, k, 0, 0);
  return ctx;
}

/** מיקום אירוע מצביע בקואורדינטות המגרש */
export function pointerToWorld(e: { clientX: number; clientY: number }, c: HTMLCanvasElement, worldW: number, worldH: number) {
  const r = c.getBoundingClientRect();
  return { x: ((e.clientX - r.left) / r.width) * worldW, y: ((e.clientY - r.top) / r.height) * worldH };
}

/** מלבן מעוגל */
export function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** כפתור שלוחצים עליו ומחזיקים (שמאלה וימינה): מחזיר מאזינים למצביע ולמקלדת */
export function holdHandlers(set: (on: boolean) => void) {
  return {
    onPointerDown: (e: React.PointerEvent) => {
      (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
      set(true);
    },
    onPointerUp: () => set(false),
    onPointerCancel: () => set(false),
    onPointerLeave: () => set(false),
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        set(true);
      }
    },
    onKeyUp: (e: React.KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') set(false);
    },
    onBlur: () => set(false),
  };
}
