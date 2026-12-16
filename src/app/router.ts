import { useEffect, useState } from 'react';

/** ניתוב ב־hash, כך שרענון לא דורש הגדרת שרת. */
export type Route = { name: string; params: Record<string, string> };

export function parseHash(hash: string): Route {
  const clean = hash.replace(/^#\/?/, '');
  const [path = '', query = ''] = clean.split('?');
  const params = Object.fromEntries(new URLSearchParams(query));
  return { name: path || 'welcome', params };
}

export function navigate(name: string, params: Record<string, string> = {}, opts: { replace?: boolean } = {}) {
  const q = new URLSearchParams(params).toString();
  const hash = `#/${name}${q ? `?${q}` : ''}`;
  if (opts.replace) history.replaceState(null, '', hash);
  else location.hash = hash;
  if (opts.replace) window.dispatchEvent(new HashChangeEvent('hashchange'));
}

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parseHash(location.hash));
  useEffect(() => {
    const on = () => setRoute(parseHash(location.hash));
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}
