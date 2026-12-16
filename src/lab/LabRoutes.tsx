import type { Route } from '../app/router';
import { ArrayArchitects } from '../games/arrayArchitects/ArrayArchitects';
import { BridgeBuilder } from '../games/bridgeBuilder/BridgeBuilder';
import { NumberDetectives } from '../games/numberDetectives/NumberDetectives';
import { KifliConsults } from './KifliConsults';
import { LabHome } from './LabHome';
import { LessonScreen } from './LessonScreen';
import { TeachKifli } from './TeachKifli';

/** כל מסכי המעבדה – נטענים כקובץ נפרד (ה־Service Worker שומר גם אותו לעבודה offline) */
export default function LabRoutes({ route }: { route: Route }) {
  switch (route.name) {
    case 'lesson':
      return <LessonScreen key={location.hash} route={route} />;
    case 'consults':
      return <KifliConsults />;
    case 'teach':
      return <TeachKifli route={route} />;
    case 'game':
      if (route.params.id === 'arrayArchitects') return <ArrayArchitects key="aa" />;
      if (route.params.id === 'bridgeBuilder') return <BridgeBuilder key="bb" />;
      if (route.params.id === 'numberDetectives') return <NumberDetectives key="nd" />;
      return <LabHome route={{ name: 'lab', params: {} }} />;
    default:
      return <LabHome route={route} />;
  }
}
