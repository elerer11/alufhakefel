import { config } from '../domain/config';

/**
 * מנהל שמע יחיד: AudioContext אחד שנוצר/מתחדש רק מתוך מחוות משתמש.
 * masterGain → effectsGain / musicGain / speechGain. אפקטים סינתטיים בלבד (בלי קבצים),
 * 3–4 וריאציות לכל אירוע, הגבלת קולות בו־זמנית, שחרור מקורות שהסתיימו, השהיה ב־visibilitychange.
 */
export type Effect = 'correct' | 'fluent' | 'pop' | 'error' | 'level_up' | 'kifli_cheer' | 'world' | 'hit' | 'point';

interface Prefs {
  effects: boolean;
  errorSound: boolean;
  music: boolean;
  muted: boolean;
  /** מצב רגוע: אפקטים שקטים יותר, בלי מוזיקה ובלי אפקט אווירה */
  calm: boolean;
}

class AudioService {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private effects: GainNode | null = null;
  private music: GainNode | null = null;
  private speech: GainNode | null = null;
  private voices = 0;
  private variant = 0;
  private prefs: Prefs = { effects: true, errorSound: false, music: false, muted: false, calm: false };
  private listeners = new Set<() => void>();
  private musicStop: (() => void) | null = null;

  constructor() {
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) void this.ctx?.suspend();
        // בחזרה לדף לא מנגנים אוטומטית – ההקשר יחודש במחווה הבאה
      });
    }
  }

  setPrefs(p: Partial<Prefs>) {
    this.prefs = { ...this.prefs, ...p };
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(this.prefs.muted ? 0 : config.audio.master, this.ctx.currentTime, config.audio.rampSec);
    if (this.effects && this.ctx) this.effects.gain.setTargetAtTime(this.effectsLevel(), this.ctx.currentTime, config.audio.rampSec);
    if (!this.prefs.music || this.prefs.muted || this.prefs.calm) this.stopMusic();
    this.listeners.forEach((l) => l());
  }

  private effectsLevel() {
    return config.audio.effects * (this.prefs.calm ? config.audio.calmEffectsFactor : 1);
  }

  get muted() {
    return this.prefs.muted;
  }

  subscribe(l: () => void) {
    this.listeners.add(l);
    return () => void this.listeners.delete(l);
  }

  /** לקרוא רק מתוך מחוות משתמש (לחיצה/מקש) */
  unlock() {
    if (typeof window === 'undefined' || !('AudioContext' in window)) return;
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.prefs.muted ? 0 : config.audio.master;
      this.master.connect(this.ctx.destination);
      this.effects = this.ctx.createGain();
      this.effects.gain.value = this.effectsLevel();
      this.effects.connect(this.master);
      this.music = this.ctx.createGain();
      this.music.gain.value = config.audio.music;
      this.music.connect(this.master);
      this.speech = this.ctx.createGain();
      this.speech.connect(this.master);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  /** הנמכת אפקטים בזמן הקראה */
  duck(on: boolean) {
    if (!this.ctx || !this.effects) return;
    this.effects.gain.setTargetAtTime(on ? this.effectsLevel() * config.audio.speechDuck : this.effectsLevel(), this.ctx.currentTime, 0.05);
  }

  private tone(freq: number, start: number, dur: number, type: OscillatorType, gain: number, glideTo?: number) {
    const ctx = this.ctx!;
    if (this.voices >= config.audio.maxVoices) return;
    this.voices++;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (glideTo) osc.frequency.exponentialRampToValueAtTime(glideTo, start + dur);
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(gain, start + Math.min(0.02, dur / 3));
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(g).connect(this.effects!);
    osc.start(start);
    osc.stop(start + dur + 0.02);
    osc.onended = () => {
      this.voices--;
      osc.disconnect();
      g.disconnect();
    };
  }

  private noise(start: number, dur: number, gain: number, filterFreq: number) {
    const ctx = this.ctx!;
    if (this.voices >= config.audio.maxVoices) return;
    this.voices++;
    const buf = ctx.createBuffer(1, Math.max(1, Math.floor(ctx.sampleRate * dur)), ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = filterFreq;
    const g = ctx.createGain();
    g.gain.value = gain;
    src.connect(f).connect(g).connect(this.effects!);
    src.start(start);
    src.onended = () => {
      this.voices--;
      src.disconnect();
      f.disconnect();
      g.disconnect();
    };
  }

  play(effect: Effect) {
    if (this.prefs.muted || !this.prefs.effects) return;
    if (effect === 'error' && !this.prefs.errorSound) return;
    if (effect === 'world' && this.prefs.calm) return; // כבוי כברירת מחדל, ואין זמזום ענישה
    if (!this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime + 0.01;
    const v = this.variant++ % 4;
    switch (effect) {
      case 'correct': {
        // בועת אישור עדינה
        const base = [660, 700, 740, 620][v]!;
        this.tone(base, t, 0.12, 'sine', 0.18, base * 1.5);
        break;
      }
      case 'fluent': {
        const base = [1320, 1400, 1250, 1480][v]!;
        this.tone(base, t, 0.08, 'triangle', 0.12);
        this.tone(base * 1.5, t + 0.06, 0.1, 'triangle', 0.1);
        break;
      }
      case 'pop':
        this.noise(t, 0.08, 0.35, [1800, 2200, 1600, 2500][v]!);
        break;
      case 'error':
        // נקישה חלשה
        this.tone([220, 240, 200, 260][v]!, t, 0.05, 'sine', 0.06);
        break;
      case 'level_up':
        // רשרוש פתיחת תיבה
        this.noise(t, 0.35, 0.2, [3000, 3500, 2800, 3200][v]!);
        this.tone(523, t + 0.2, 0.25, 'sine', 0.1, 784);
        break;
      case 'kifli_cheer':
        // נפנוף כנפיים
        for (let i = 0; i < 3; i++) this.noise(t + i * 0.09, 0.06, 0.18, [900, 1000, 850, 1100][v]!);
        break;
      case 'world':
        this.tone([392, 440, 349, 415][v]!, t, 0.8, 'sine', 0.06, [523, 587, 466, 554][v]!);
        break;
      case 'hit':
        this.tone([880, 920, 860, 940][v]!, t, 0.05, 'square', 0.05);
        break;
      case 'point':
        this.tone([330, 349, 311, 370][v]!, t, 0.2, 'triangle', 0.1, 262);
        break;
    }
  }

  /** לופ מוזיקה רך וסינתטי לעולם. לעולם לא במסך הפתרון (המסך עצמו קורא ל־stopMusic). */
  startMusic(notes: number[]) {
    if (!this.prefs.music || this.prefs.muted || this.prefs.calm || !this.ctx || !this.music || this.musicStop) return;
    const ctx = this.ctx;
    const music = this.music;
    let i = 0;
    const id = window.setInterval(() => {
      if (ctx.state !== 'running') return;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      const t = ctx.currentTime;
      osc.type = 'sine';
      osc.frequency.value = notes[i++ % notes.length]!;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.12, t + 0.3);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);
      osc.connect(g).connect(music);
      osc.start(t);
      osc.stop(t + 1.7);
      osc.onended = () => {
        osc.disconnect();
        g.disconnect();
      };
    }, 900);
    this.musicStop = () => window.clearInterval(id);
  }

  stopMusic() {
    this.musicStop?.();
    this.musicStop = null;
  }

  get speechGain() {
    return this.speech;
  }
}

export const audio = new AudioService();

/** רטט – רק במכשירים שתומכים (באייפון לא קיים), כבוי כברירת מחדל, ורק לאישור הצלחה קצר */
export function vibrateSuccess(enabled: boolean) {
  if (enabled && typeof navigator !== 'undefined' && 'vibrate' in navigator) navigator.vibrate(30);
}
