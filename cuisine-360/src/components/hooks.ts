'use client';
import { useMemo } from 'react';
import type { Recette } from '../lib/types';
import { useDocs, useEtat, usePrefs, useRecettes } from '../client/store';
/** Recettes réalisables avec les appareils du foyer, sans les ingrédients ni allergènes exclus dans les réglages. */
export function useCompatibles(): Recette[] {
  const l = useRecettes(), p = usePrefs();
  return useMemo(() => l.filter((r) => r.appareils.every((a) => p.appareils.includes(a) || !['tm', 'ck', 'nj', 'yt', 'pp'].includes(a)) && !r.ingredients.some((i) => p.sans.includes(i.id)) && !r.allergenes.some((a) => p.sansAllergenes.includes(a))), [l, p]);
}
export const useStock = () => useDocs('stock');
export const usePortionsFoyer = () => { const p = usePrefs(); return p.adultes + p.enfants; };
export const useIA = () => { const s = useEtat().serveur; return !!(s?.ia && s.famille); };
/** « 12 pots », « 8 parts » : seules les recettes comptées en personnes suivent la taille du foyer. */
export const portionsPour = (r: Recette, foyer: number) => (r.unitePortions === 'personnes' ? foyer : r.portions);
