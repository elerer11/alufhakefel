import { lazy, Suspense, useEffect } from 'react';
import { useApp } from './appContext';
import { navigate, useRoute } from './router';
import { strings } from '../content/strings';
import { config } from '../domain/config';
import { audio } from '../services/audioService';
import { Notices } from '../ui/Notices';
import { WorldBackdrop } from '../ui/WorldBackdrop';
import { features } from './features';
import { HomeScreen } from './screens/HomeScreen';
import { WelcomeScreen } from './screens/WelcomeScreen';
import { SessionScreen } from '../learning/SessionScreen';
import { CalibrationScreen } from '../learning/CalibrationScreen';
import { LevelTestIntro } from '../learning/LevelTestIntro';
import { SummaryScreen } from '../learning/SummaryScreen';
import { AssessmentFeedback } from '../learning/AssessmentFeedback';
import { MasteryMap } from '../learning/MasteryMap';
import { ParentGate } from '../parent/ParentGate';
import { SettingsScreen } from '../parent/SettingsScreen';
import { KifliPage } from '../kifli/KifliPage';
import { ThemeSelect } from '../kifli/ThemeSelect';

const LabRoutes = lazy(() => import('../lab/LabRoutes'));
const LAB_ROUTES = new Set(['lab', 'lesson', 'consults', 'teach', 'game']);
const GameRoutes = lazy(() => import('../games/GameRoutes'));
const GAME_ROUTES = new Set(['practice', 'play', 'breaks']);
const ParentRoutes = lazy(() => import('../parent/ParentRoutes'));
const PARENT_ROUTES = new Set(['parent-area', 'print']);

/** מסכים שאין בהם מוזיקה (במסך הפתרון ובכיול – אף פעם) */
const NO_MUSIC = new Set(['session', 'calibrate']);
/** מסכים עם רקע עולם מלא (סעיף 2: מסכי בית ועולמות בלבד) */
const FULL_BACKDROP = new Set(['home', 'worlds', 'kifli', 'welcome', 'lab', 'practice', 'breaks']);

export function App() {
  const route = useRoute();
  const { envelope } = useApp();
  const music = !!envelope?.profile.preferences.music;
  const world = envelope?.profile.currentTheme ?? 'default_bootcamp';

  // מסכים שדורשים פרופיל פעיל
  useEffect(() => {
    if (!envelope && route.name !== 'welcome' && route.name !== 'parent') navigate('welcome', {}, { replace: true });
  }, [envelope, route.name]);

  // מוזיקת רקע: רק אם הופעלה, רק אחרי מחוות משתמש, ולעולם לא במסך הפתרון
  useEffect(() => {
    const wanted = music && !NO_MUSIC.has(route.name);
    if (!wanted) {
      audio.stopMusic();
      return;
    }
    const start = () => audio.startMusic([...config.audio.worldNotes[world]]);
    start();
    window.addEventListener('pointerdown', start);
    window.addEventListener('keydown', start);
    return () => {
      window.removeEventListener('pointerdown', start);
      window.removeEventListener('keydown', start);
      audio.stopMusic();
    };
  }, [music, route.name, world]);

  // מיקוד לתוכן הראשי במעבר מסך (קוראי מסך ומקלדת)
  useEffect(() => {
    const main = document.getElementById('main');
    if (main && !main.contains(document.activeElement)) main.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [route.name]);

  let screen;
  if (!envelope) screen = route.name === 'parent' ? <ParentGate route={route} /> : <WelcomeScreen key={`welcome:${route.params.step ?? ""}`} initialStep={route.params.step} />;
  else {
    switch (route.name) {
      case 'home':
        screen = <HomeScreen />;
        break;
      case 'session':
        screen = <SessionScreen />;
        break;
      case 'calibrate':
        screen = <CalibrationScreen route={route} />;
        break;
      case 'test-intro':
        screen = <LevelTestIntro key={location.hash} route={route} />;
        break;
      case 'summary':
        screen = <SummaryScreen />;
        break;
      case 'assessment-feedback':
        screen = <AssessmentFeedback />;
        break;
      case 'map':
        screen = <MasteryMap />;
        break;
      case 'parent':
        screen = <ParentGate key={location.hash} route={route} />;
        break;
      case 'settings':
        screen = <SettingsScreen />;
        break;
      case 'kifli':
        screen = <KifliPage />;
        break;
      case 'worlds':
        screen = features.worlds ? <ThemeSelect /> : <HomeScreen />;
        break;
      default:
        if (features.lab && LAB_ROUTES.has(route.name)) {
          screen = (
            <Suspense fallback={<p className="p-6 text-xl">{strings.app.loading}</p>}>
              <LabRoutes route={route} />
            </Suspense>
          );
          break;
        }
        if (PARENT_ROUTES.has(route.name)) {
          screen = (
            <Suspense fallback={<p className="p-6 text-xl">{strings.app.loading}</p>}>
              <ParentRoutes route={route} />
            </Suspense>
          );
          break;
        }
        if (features.games && GAME_ROUTES.has(route.name)) {
          screen = (
            <Suspense fallback={<p className="p-6 text-xl">{strings.app.loading}</p>}>
              <GameRoutes route={route} />
            </Suspense>
          );
          break;
        }
        screen = <WelcomeScreen key={`welcome:${route.params.step ?? ''}`} initialStep={route.params.step} />;
    }
  }

  return (
    <>
      <a href="#main" className="sr-only-focusable fixed top-2 z-50 rounded-xl bg-accent px-4 py-2 font-bold text-accent-ink" onClick={(e) => { e.preventDefault(); document.getElementById('main')?.focus(); }}>
        {strings.app.skipToContent}
      </a>
      <WorldBackdrop world={world} full={FULL_BACKDROP.has(route.name) || !envelope} />
      <Notices />
      {screen}
    </>
  );
}
