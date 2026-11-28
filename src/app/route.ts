import { useEffect, useState } from 'react';

/** Routing via hash (#/curriculum/<id>): funziona offline e su qualsiasi hosting statico. */
export type Route = { page: 'home' | 'area' | 'curriculum' | 'sources' | 'backup'; id: string | null };

const PAGES = ['home', 'area', 'curriculum', 'sources', 'backup'] as const;

export function parseHash(hash: string): Route {
  const [, page, id] = hash.replace(/^#/, '').split('/');
  const p = (PAGES as readonly string[]).includes(page) ? (page as Route['page']) : 'home';
  return { page: p, id: id ? decodeURIComponent(id) : null };
}

export const href = (page: Route['page'], id?: string | null) => `#/${page}${id ? `/${encodeURIComponent(id)}` : ''}`;
export const go = (page: Route['page'], id?: string | null) => {
  window.location.hash = href(page, id);
};

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parseHash(window.location.hash));
  useEffect(() => {
    const on = () => setRoute(parseHash(window.location.hash));
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}
