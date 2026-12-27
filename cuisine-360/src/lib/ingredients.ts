import brut from '../generated/ingredients.json';
import type { Ingredient, LigneIng, Unite } from './types';
import { normaliser, pluriel, racine } from './texte';

export const INGREDIENTS = brut as unknown as Ingredient[];
export const INDEX = new Map(INGREDIENTS.map((i) => [i.id, i]));

export const nomIng = (l: { id: string; nom?: string; q?: number | null; u?: Unite }) => {
  const nom = l.nom ?? INDEX.get(l.id)?.nom ?? l.id.replace(/^x:/, '');
  return l.u === '' && l.q != null && l.q >= 2 ? pluriel(nom) : nom;
};

/** Équivalents entre un aliment cru du référentiel et sa version « reste cuit ». */
const CUITS: Record<string, string> = {
  'riz': 'riz-cuit', 'riz-arborio': 'riz-cuit', 'riz-rond': 'riz-cuit', 'pates': 'pates-cuites', 'pdt': 'pdt-cuites',
  'semoule': 'semoule-cuite', 'lentilles-vertes': 'lentilles-cuites', 'lentilles-corail': 'lentilles-cuites', 'pain': 'pain-rassis',
};
export function versionCuite(id: string): string {
  const i = INDEX.get(id);
  if (!i || i.cuit) return id;
  if (CUITS[id]) return CUITS[id];
  if (/poulet|cuisse|pilon|dinde/.test(id)) return 'poulet-cuit';
  if (i.rayon === 'bo') return 'viande-cuite';
  if (['saumon', 'cabillaud', 'colin', 'truite'].includes(id)) return 'poisson-cuit';
  if (i.legume) return 'legumes-cuits';
  return id;
}

/** Retrouve un ingrédient du référentiel à partir d'un texte libre. */
export function trouverIngredient(texte: string): Ingredient | undefined {
  const r = racine(texte);
  if (!r) return;
  const exact = INGREDIENTS.find((i) => racine(i.nom) === r || i.id === r);
  if (exact) return exact;
  // tous les mots saisis présents dans le nom, le plus employé gagne
  const mots = r.split(' ').filter((m) => m.length > 2);
  if (!mots.length) return;
  const c = INGREDIENTS.filter((i) => { const n = ` ${racine(i.nom)} `; return mots.every((m) => n.includes(` ${m} `)); });
  return c.sort((a, b) => +b.nom.startsWith(texte.trim()) - +a.nom.startsWith(texte.trim()) || b.usage - a.usage || a.nom.length - b.nom.length)[0];
}

export function suggererIngredients(saisie: string, max = 8): Ingredient[] {
  const s = normaliser(saisie);
  if (s.length < 2) return [];
  return INGREDIENTS.map((i) => { const n = normaliser(i.nom); return { i, p: n === s || racine(i.nom) === racine(s) ? 0 : n.startsWith(s) || n.includes(' ' + s) ? 1 : n.includes(s) ? 2 : 9 }; })
    .filter((x) => x.p < 9).sort((a, b) => a.p - b.p || b.i.usage - a.i.usage || a.i.nom.length - b.i.nom.length).slice(0, max).map((x) => x.i);
}

export const EN_G: Record<Unite, number> = { g: 1, ml: 1, cs: 15, cc: 5, 'pincée': 0.5, '': 0 };
/** Quantité ramenée en grammes (ou ml) ; null si inconnue. */
export function enBase(l: { id: string; q: number | null; u: Unite }): number | null {
  if (l.q == null) return null;
  if (l.u === '') { const p = INDEX.get(l.id)?.piece; return p ? l.q * p : null; }
  return l.q * EN_G[l.u];
}

export const allergenesDe = (ings: LigneIng[]) => [...new Set(ings.flatMap((l) => INDEX.get(l.id)?.allergenes ?? []))].sort();

export function coutEstime(ings: LigneIng[]): number {
  let t = 0;
  for (const l of ings) {
    const i = INDEX.get(l.id); if (!i || l.q == null) continue;
    if (i.piece) t += (l.u === '' ? l.q : l.q * EN_G[l.u] / i.piece) * i.prix;
    else t += (enBase(l) ?? 0) / 1000 * i.prix;
  }
  return t;
}
export const niveauBudget = (coutParPortion: number): 1 | 2 | 3 => (coutParPortion < 1.6 ? 1 : coutParPortion < 3.6 ? 2 : 3);

/** Saisons où tous les produits saisonniers de la recette sont disponibles (vide = toute l'année). */
export function saisonsDe(ings: LigneIng[]): string[] {
  const listes = ings.map((l) => INDEX.get(l.id)?.mois).filter((m): m is number[] => !!m);
  if (!listes.length) return [];
  const S: [string, number[]][] = [['Printemps', [3, 4, 5]], ['Été', [6, 7, 8]], ['Automne', [9, 10, 11]], ['Hiver', [12, 1, 2]]];
  const ok = S.filter(([, ms]) => listes.every((l) => ms.filter((m) => l.includes(m)).length >= 1)).map(([n]) => n);
  return ok.length === 4 ? [] : ok;
}
