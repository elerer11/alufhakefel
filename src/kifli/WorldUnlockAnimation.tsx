import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import confetti from 'canvas-confetti';
import { useApp } from '../app/appContext';
import { navigate } from '../app/router';
import { strings, txt } from '../content/strings';
import { config } from '../domain/config';
import { groupCelebrations } from '../domain/kifli';
import type { Milestone } from '../domain/scoring';
import { audio } from '../services/audioService';
import { Button } from '../ui/Button';
import { Kifli } from '../ui/Kifli';
import { kifliLook } from '../ui/kifliLook';
import { WorldScene } from '../ui/WorldScene';
import { features } from '../app/features';

const SEEN_KEY = 'aluf_hakefel_celebrated_session';

function alreadyShown(sessionId: string): boolean {
  try {
    return sessionStorage.getItem(SEEN_KEY) === sessionId;
  } catch {
    return false;
  }
}
function markShown(sessionId: string) {
  try {
    sessionStorage.setItem(SEEN_KEY, sessionId);
  } catch {
    /* אחסון חסום – החגיגה פשוט עלולה להופיע שוב אחרי רענון */
  }
}

function hasVisible(ms: readonly Milestone[]) {
  const g = groupCelebrations(ms);
  return g.worlds.length > 0 || g.kifliStage !== null || (features.games && g.games.length > 0);
}

const motionReduced = (calm: boolean, reducedPref: boolean) =>
  calm || reducedPref || (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

/**
 * חגיגת פתיחה (סעיף 8.2): חגיגה אחת לכל מה שנפתח יחד, עד 5 שניות, דילוג מיידי,
 * קונפטי מוגבל (לא במצב רגוע ולא בתנועה מופחתת – שם תמונה סטטית), ובחירה ״לנסות עכשיו״ או ״להמשיך״.
 * לעולם לא עוברת אוטומטית למשחק.
 */
export function WorldUnlockAnimation({ sessionId, celebrations }: { sessionId: string; celebrations: readonly Milestone[] }) {
  const { envelope, update } = useApp();
  const [open, setOpen] = useState(() => hasVisible(celebrations) && !alreadyShown(sessionId));
  const [animating, setAnimating] = useState(true);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fireRef = useRef<confetti.CreateTypes | null>(null);
  const continueRef = useRef<HTMLButtonElement>(null);
  const p = envelope?.profile;
  const still = p ? motionReduced(p.preferences.calm, p.preferences.reducedMotion) : true;

  useEffect(() => {
    const d = dialogRef.current;
    if (!open || !d) return;
    markShown(sessionId);
    if (!d.open) d.showModal();
    // המיקוד על ״להמשיך״ – בחירה בטוחה שלא מעבירה מסך
    continueRef.current?.focus();
    if (p?.preferences.effects) audio.play('level_up');
    if (still) return;
    if (canvasRef.current) {
      // בלי worker – ה־CSP לא מתיר worker מ־blob
      fireRef.current = confetti.create(canvasRef.current, { resize: true, useWorker: false });
      void fireRef.current({ particleCount: config.celebration.confettiParticles, spread: 70, origin: { y: 0.35 }, disableForReducedMotion: true });
    }
    const t = window.setTimeout(() => setAnimating(false), config.celebration.maxMs);
    return () => {
      window.clearTimeout(t);
      fireRef.current?.reset();
    };
  }, [open, sessionId, still, p?.preferences.effects]);

  if (!open || !p) return null;
  const all = groupCelebrations(celebrations);
  // משחקי ההפסקה מוצגים רק כשהם קיימים באפליקציה – לא מכריזים על משחק שאי אפשר למצוא
  const g = { ...all, games: features.games ? all.games : [] };
  const W = strings.worlds;
  const U = strings.unlock;
  const niqqud = p.preferences.niqqud;
  const newestWorld = g.worlds[g.worlds.length - 1] ?? null;
  const title = g.hatch ? txt(U.hatch, niqqud) : txt(U.title, niqqud);

  const close = () => {
    dialogRef.current?.close();
    setOpen(false);
  };
  const tryNow = () => {
    if (newestWorld) {
      update((e) => {
        if (e.profile.unlockedThemes.includes(newestWorld)) e.profile.currentTheme = newestWorld;
      });
      if (p.preferences.effects) audio.play('world');
      close();
      navigate('home');
      return;
    }
    close();
    navigate('kifli');
  };
  const skip = () => {
    setAnimating(false);
    fireRef.current?.reset();
  };

  const kifliLookNow = kifliLook(p);
  const enter = still || !animating ? false : { scale: 0.6, opacity: 0 };

  return (
    <dialog
      ref={dialogRef}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      aria-labelledby="unlock-title"
      data-testid="unlock-celebration"
      className="glass m-auto max-h-[90dvh] overflow-y-auto p-5 text-ink backdrop:bg-black/60"
      style={{ width: 'min(94vw, 32rem)' }}
    >
      <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true" />
      <div className="relative flex flex-col items-center gap-3 text-center">
        <h2 id="unlock-title" className="text-3xl font-extrabold text-glow-amber">
          {title}
        </h2>
        <motion.div initial={enter} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.8 }}>
          <Kifli {...kifliLookNow} world={newestWorld ?? kifliLookNow.world} pose="happy" size={140} />
        </motion.div>
        <ul className="flex w-full flex-col gap-2 text-lg">
          {g.kifliStage && <li className="font-bold">{U.kifli(txt(strings.kifliPage.stageNames[g.kifliStage - 1]!, niqqud))}</li>}
          {g.worlds.map((w) => (
            <li key={w} className="flex flex-col items-center gap-1" data-world={w}>
              <WorldScene world={w} className="h-24 w-full rounded-2xl" />
              <span className="font-bold">{U.world(txt(W.names[w], niqqud))}</span>
            </li>
          ))}
          {g.games.map((game) => (
            <li key={game}>{U.game(U.games[game])}</li>
          ))}
          {g.games.length > 0 && <li className="text-base text-ink-muted">{U.gamesLater}</li>}
        </ul>
        <div className="grid w-full gap-2 sm:grid-cols-2">
          <Button variant="primary" onClick={tryNow}>
            {newestWorld ? txt(U.tryNow, niqqud) : txt(U.seeKifli, niqqud)}
          </Button>
          <Button onClick={close} ref={continueRef}>
            {txt(U.continue, niqqud)}
          </Button>
        </div>
        {animating && !still && (
          <Button variant="ghost" onClick={skip}>
            {U.skip}
          </Button>
        )}
      </div>
    </dialog>
  );
}
