import type { LigneIng, Rayon, Recette, Unite } from './types';
import { INDEX, enBase, nomIng } from './ingredients';
import { avisSecurite, couvre, type Stock } from './frigo';
import { racine } from './texte';

export interface Course { id: string; ing: string; nom?: string; q: number | null; u: Unite; rayon: Rayon; coche: boolean; recettes: string[]; manuel?: boolean }
export interface LigneAchat extends Course { achat: number | null; uAchat: Unite; enStock: boolean; complet: boolean }

/** Additionne deux quantités du même produit ; passe en g/ml si les unités diffèrent. */
export function additionner(id: string, a: { q: number | null; u: Unite }, b: { q: number | null; u: Unite }): { q: number | null; u: Unite } {
  if (a.q == null) return b; if (b.q == null) return a;
  if (a.u === b.u) return { q: a.q + b.q, u: a.u };
  const x = enBase({ q: a.q, u: a.u, id }), y = enBase({ q: b.q, u: b.u, id });
  if (x == null || y == null) return a;
  return { q: x + y, u: INDEX.get(id)?.liquide || a.u === 'ml' || b.u === 'ml' ? 'ml' : 'g' };
}

export const cleCourse = (l: { id: string; nom?: string }) => 'c-' + (INDEX.has(l.id) ? l.id : 'x:' + racine(l.nom ?? l.id).replace(/ /g, '-'));

/** Fusionne des ingrédients dans la liste existante. Renvoie uniquement les lignes créées ou modifiées. */
export function fusionner(liste: Course[], ajouts: LigneIng[], source: string, manuel = false): Course[] {
  const m = new Map(liste.map((c) => [c.id, c])), modifies = new Map<string, Course>();
  for (const l of ajouts) {
    if (['eau', 'sel', 'poivre'].includes(l.id) && !manuel) continue;
    const id = cleCourse(l), ex = modifies.get(id) ?? m.get(id);
    // une ligne déjà cochée est considérée achetée : on repart du nouveau besoin
    const base = ex && !ex.coche ? additionner(l.id, ex, l) : { q: l.q, u: l.u };
    modifies.set(id, { id, ing: l.id, ...(l.nom ? { nom: l.nom } : {}), ...base, rayon: INDEX.get(l.id)?.rayon ?? ex?.rayon ?? 'ep', coche: false,
      recettes: [...new Set([...(ex && !ex.coche ? ex.recettes : []), ...(source ? [source] : [])])], ...(manuel || ex?.manuel ? { manuel: true } : {}) });
  }
  return [...modifies.values()];
}
export const lignesRecette = (r: Recette, portions: number): LigneIng[] => r.ingredients.map((l) => ({ ...l, q: l.q == null ? null : (l.q * portions) / r.portions }));

/** Besoin moins stock utilisable. Le stock est déduit à l'affichage : ajouter deux recettes ne le déduit donc pas deux fois. */
export function aAcheter(liste: Course[], stock: Stock[], auj: string): LigneAchat[] {
  const bon = stock.filter((s) => avisSecurite(s, auj).niveau !== 'stop');
  return liste.map((c) => {
    const s = bon.filter((x) => couvre(x).includes(c.ing) || (x.ing.startsWith('x:') && cleCourse({ id: x.ing, nom: x.nom }) === c.id));
    const neutre = { ...c, achat: c.q, uAchat: c.u, enStock: s.length > 0, complet: false };
    if (!s.length || c.coche) return { ...neutre, enStock: false };
    if (c.manuel && !c.recettes.length) return neutre;
    const besoin = enBase({ id: c.ing, q: c.q, u: c.u });
    if (besoin == null || s.some((x) => enBase({ id: x.ing, q: x.q, u: x.u }) == null)) return { ...neutre, complet: true };
    const reste = besoin - s.reduce((t, x) => t + enBase({ id: x.ing, q: x.q, u: x.u })!, 0);
    if (reste <= besoin * 0.02) return { ...neutre, achat: 0, complet: true };
    const k = reste / besoin, piece = c.u === '';
    return { ...neutre, achat: piece ? Math.ceil(c.q! * k - 0.05) : c.q! * k };
  });
}
/** À la pièce, on n'achète pas une demi-carotte. */
export const quantiteAchat = (l: { achat: number | null; uAchat: Unite }) => (l.achat == null ? null : l.uAchat === '' ? Math.ceil(l.achat - 0.05) : l.achat);
export const texteListe = (l: LigneAchat[], f: (q: number | null, u: Unite) => string) => l.filter((x) => !x.complet && !x.coche).map((x) => `• ${nomIng({ id: x.ing, nom: x.nom, q: quantiteAchat(x), u: x.uAchat })}${x.achat ? ` : ${f(quantiteAchat(x), x.uAchat)}` : ''}`).join('\n');
