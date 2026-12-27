import type { Recette } from './types';
import { INDEX, nomIng } from './ingredients';
import { racine } from './texte';

export interface Filtres {
  texte?: string; appareils?: string[]; tousAppareils?: boolean; categories?: string[]; avec?: string[]; sans?: string[]; sansAllergenes?: string[];
  prepMax?: number; cuissonMax?: number; totalMax?: number; portionsMin?: number; difficulte?: number[]; budget?: number[]; repas?: string[]; saison?: string; origine?: string[];
}
export const total = (r: Recette) => r.prep + r.cuisson + r.repos;
export const actif = (r: Recette) => r.prep + r.cuisson;

const memo = new WeakMap<Recette, string>();
const index = (r: Recette) => {
  let s = memo.get(r);
  if (!s) memo.set(r, (s = ` ${racine(r.titre)} | ${r.ingredients.map((l) => racine(nomIng(l))).join(' ')} `));
  return s;
};

export function filtrer(liste: Recette[], f: Filtres): Recette[] {
  const mots = racine(f.texte ?? '').split(' ').filter((m) => m && !['de', 'la', 'le', 'du', 'des', 'au', 'aux', 'a', 'et', 'les', 'l', 'd'].includes(m));
  const inter = (a: string[] | undefined, b: string[]) => !a?.length || a.some((x) => b.includes(x));
  const res = liste.filter((r) => {
    const s = mots.length ? index(r) : '';
    const ids = r.ingredients.map((l) => l.id);
    return mots.every((m) => s.includes(' ' + m))
      && (f.tousAppareils ? (f.appareils ?? []).every((a) => r.appareils.includes(a)) : inter(f.appareils, r.appareils))
      && inter(f.categories, r.categories)
      && (f.avec ?? []).every((i) => ids.includes(i))
      && !(f.sans ?? []).some((i) => ids.includes(i))
      && !(f.sansAllergenes ?? []).some((a) => r.allergenes.includes(a))
      && (!f.prepMax || r.prep <= f.prepMax) && (!f.cuissonMax || r.cuisson <= f.cuissonMax) && (!f.totalMax || total(r) <= f.totalMax)
      && (!f.portionsMin || r.portions >= f.portionsMin)
      && (!f.difficulte?.length || f.difficulte.includes(r.difficulte)) && (!f.budget?.length || f.budget.includes(r.budget))
      && inter(f.repas, r.repas) && (!f.saison || !r.saisons.length || r.saisons.includes(f.saison))
      && inter(f.origine, [r.origine]);
  });
  if (!mots.length) return res;
  const score = (r: Recette) => { const t = racine(r.titre).split(' '); return mots.reduce((n, m) => n + (t.includes(m) ? 3 : t.some((x) => x.startsWith(m)) ? 2 : 0), 0) + (t[0]?.startsWith(mots[0]) ? 1 : 0); };
  return res.map((r) => [score(r), r] as const).sort((a, b) => b[0] - a[0]).map((x) => x[1]);
}

/** Tirage stable pour une journée donnée. */
export function alea(graine: string) {
  let h = 2166136261;
  for (const c of graine) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  return () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return (h >>> 0) / 4294967296; };
}
export function melanger<T>(l: T[], graine: string): T[] {
  const a = [...l], r = alea(graine);
  for (let i = 0; i < 5; i++) r();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
export const estVegetarienne = (r: Recette) => !r.ingredients.some((l) => { const i = INDEX.get(l.id); return !!i && (i.rayon === 'bo' || i.rayon === 'po' || i.allergenes.some((a) => ['poisson', 'crustacés', 'mollusques'].includes(a)) || ['lardons', 'jambon', 'jambon-cru', 'chorizo', 'gelatine', 'bouillon-volaille', 'bouillon-boeuf'].includes(l.id)); });
