import type { Route } from '../app/router';
import { BalloonParty } from './balloons/BalloonParty';
import { BreakZone } from './breaks/BreakZone';
import { Breakout } from './breakout/Breakout';
import { Pong } from './pong/Pong';
import { Snake } from './snake/Snake';
import { StarCatcher } from './starCatcher/StarCatcher';
import { HundredChart } from './hundred/HundredChart';
import { FamilyMemory } from './memory/FamilyMemory';
import { MovementBreak } from './movement/MovementBreak';
import { PracticeMenu } from './PracticeMenu';
import { Raceway } from './raceway/Raceway';
import { WordProblems } from './stories/WordProblems';

/** לוח התרגול, משחקי הלמידה, הפסקת התנועה, מרכז ההפסקות ומשחקי ההפסקה – נטענים כקובץ נפרד (ה־Service Worker שומר גם אותו) */
export default function GameRoutes({ route }: { route: Route }) {
  if (route.name === 'play') {
    switch (route.params.id) {
      case 'raceway':
        return <Raceway key={location.hash} route={route} />;
      case 'balloons':
        return <BalloonParty key={location.hash} route={route} />;
      case 'stories':
        return <WordProblems key={location.hash} route={route} />;
      case 'memory':
        return <FamilyMemory key="memory" />;
      case 'hundred':
        return <HundredChart key="hundred" />;
      case 'movement':
        return <MovementBreak key="movement" from={route.params.from} />;
      case 'starCatcher':
        return <StarCatcher key="starCatcher" />;
      case 'breakout':
        return <Breakout key="breakout" />;
      case 'snake':
        return <Snake key="snake" />;
      case 'pong':
        return <Pong key="pong" />;
    }
  }
  if (route.name === 'breaks') return <BreakZone />;
  return <PracticeMenu />;
}
