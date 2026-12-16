import { useEffect } from 'react';
import { useApp } from '../app/appContext';
import { navigate } from '../app/router';
import { gatePassed } from '../app/parentGateState';

/** בלי מעבר בשער ההורים – חזרה לשער, ואחריו לאותו מסך */
export function useParentAccess(next: string): boolean {
  const { clock } = useApp();
  const allowed = gatePassed(clock.now());
  useEffect(() => {
    if (!allowed) navigate('parent', { next }, { replace: true });
  }, [allowed, next]);
  return allowed;
}
