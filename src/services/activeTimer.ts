/**
 * מדידת זמן פעיל: רצה רק כשהתרגיל גלוי והקלט פעיל. השהיה (עזרה, הקראה, הסתרת הדף, השהיית סבב)
 * עוצרת את השעון ומסמנת את המדידה כלא תקפה (timingValid: false).
 */
export class ActiveTimer {
  private startedAt: number | null = null;
  private accumulated = 0;
  private interrupted = false;
  constructor(private now: () => number = () => performance.now()) {}

  start() {
    this.accumulated = 0;
    this.interrupted = false;
    this.startedAt = this.now();
  }
  pause() {
    if (this.startedAt === null) return;
    this.accumulated += this.now() - this.startedAt;
    this.startedAt = null;
    this.interrupted = true;
  }
  resume() {
    if (this.startedAt === null) this.startedAt = this.now();
  }
  invalidate() {
    this.interrupted = true;
  }
  get running() {
    return this.startedAt !== null;
  }
  /** עוצר ומחזיר את המשך הפעיל */
  stop(): { ms: number; valid: boolean } {
    if (this.startedAt !== null) this.accumulated += this.now() - this.startedAt;
    this.startedAt = null;
    return { ms: Math.round(this.accumulated), valid: !this.interrupted };
  }
}
