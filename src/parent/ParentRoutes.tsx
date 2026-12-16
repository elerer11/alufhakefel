import type { Route } from '../app/router';
import { ParentArea } from './ParentArea';
import { PrintPages } from './PrintPages';

/** אזור ההורים ודפי ההדפסה נטענים בנפרד (React.lazy), כדי שמסך הפתיחה והאימון ייטענו מהר. */
export default function ParentRoutes({ route }: { route: Route }) {
  return route.name === 'print' ? <PrintPages route={route} /> : <ParentArea />;
}
