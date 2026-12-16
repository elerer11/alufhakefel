import { config } from '../domain/config';
import { audio } from './audioService';

/**
 * הקראה בעברית (he-IL) עם window.speechSynthesis. תור שאפשר לבטל.
 * אם אין קול עברי – ההקראה לא זמינה (לא מקריאים באנגלית).
 * אין זיהוי דיבור.
 */
type Listener = () => void;

class SpeechService {
  private voice: SpeechSynthesisVoice | null = null;
  private ready = false;
  private listeners = new Set<Listener>();
  private speakingListeners = new Set<(speaking: boolean) => void>();
  speaking = false;

  init() {
    if (this.ready || typeof window === 'undefined' || !('speechSynthesis' in window)) {
      this.ready = true;
      return;
    }
    this.ready = true;
    const pick = () => {
      const voices = window.speechSynthesis.getVoices();
      this.voice = voices.find((v) => v.lang === 'he-IL') ?? voices.find((v) => v.lang.toLowerCase().startsWith('he')) ?? null;
      this.listeners.forEach((l) => l());
    };
    pick();
    window.speechSynthesis.addEventListener?.('voiceschanged', pick);
  }

  get available(): boolean {
    return this.voice !== null;
  }

  subscribe(l: Listener) {
    this.listeners.add(l);
    return () => void this.listeners.delete(l);
  }

  onSpeaking(l: (s: boolean) => void) {
    this.speakingListeners.add(l);
    return () => void this.speakingListeners.delete(l);
  }

  private setSpeaking(v: boolean) {
    this.speaking = v;
    audio.duck(v);
    this.speakingListeners.forEach((l) => l(v));
  }

  /** מקריא (ומבטל כל הקראה קודמת). הטקסט נבנה מהנתונים, לא מתווי הממשק. */
  speak(text: string) {
    if (!this.voice || audio.muted) return;
    this.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.voice = this.voice;
    u.lang = this.voice.lang;
    u.rate = config.speech.rate;
    u.pitch = config.speech.pitch;
    u.onstart = () => this.setSpeaking(true);
    u.onend = () => this.setSpeaking(false);
    u.onerror = () => this.setSpeaking(false);
    window.speechSynthesis.speak(u);
  }

  cancel() {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel();
    if (this.speaking) this.setSpeaking(false);
  }
}

export const speech = new SpeechService();
