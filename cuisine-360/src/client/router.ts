'use client';
import { useSyncExternalStore } from 'react';
const lire = () => (typeof location === 'undefined' ? '#/' : location.hash || '#/');
const sub = (f: () => void) => { addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); };
export function useRoute() {
  const h = useSyncExternalStore(sub, lire, () => '#/'), [chemin, q] = h.slice(1).split('?');
  return { chemin, morceaux: chemin.split('/').filter(Boolean).map((x) => { try { return decodeURIComponent(x); } catch { return x; } }), q: new URLSearchParams(q ?? ''), cle: h };
}
export const aller = (h: string) => { location.hash = h; };
export const remplacer = (h: string) => { history.replaceState(null, '', '#' + h); dispatchEvent(new HashChangeEvent('hashchange')); };
export const retour = () => { if (history.length > 1) history.back(); else aller('/'); };
