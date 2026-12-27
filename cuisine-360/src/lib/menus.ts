import type { Recette } from './types';
import { saisonDuMois } from './types';
import { melanger, estVegetarienne } from './recherche';
import { jour } from './frigo';

export interface Repas { id: string; date: string; moment: 'midi' | 'soir'; recette: string; portions: number; /** Ingrédients déjà envoyés dans la liste de courses. */ liste?: boolean }
export const idRepas = (date: string, moment: string) => `p-${date}-${moment}`;

export function lundi(d: Date): Date { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; }
export const semaine = (debut: Date) => Array.from({ length: 7 }, (_, i) => jour(new Date(debut.getFullYear(), debut.getMonth(), debut.getDate() + i)));

const FAMILLE = ['via', 'poi', 'pla', 'pat', 'sou', 'fec', 'leg'];
/** Menu familial : de saison, rapide en semaine, poisson deux fois, repas sans viande, aucune répétition. */
export function proposerMenu(recettes: Recette[], jours: string[], o: { portions: number; appareils: string[]; sans?: string[]; sansAllergenes?: string[]; enfants?: boolean; deja?: Repas[]; graine: string; recents?: string[]; aimees?: string[] }): Repas[] {
  const saison = saisonDuMois(+jours[0].slice(5, 7));
  const base = recettes.filter((r) => FAMILLE.includes(r.categories[0]) || (r.categories[0] === 'anti' && r.categories.includes('pla')))
    .filter((r) => r.categories[0] !== 'anti' && r.repas.includes('Dîner') && r.unitePortions === 'personnes')
    .filter((r) => r.appareils.every((a) => o.appareils.includes(a)) && (!r.saisons.length || r.saisons.includes(saison)))
    .filter((r) => !r.ingredients.some((l) => o.sans?.includes(l.id)) && !r.allergenes.some((a) => o.sansAllergenes?.includes(a)))
    .filter((r) => !['leg', 'fec'].includes(r.categories[0]) || r.categories.includes('pla'));
  const poids = (r: Recette) => (o.enfants && r.categories.includes('enf') ? 2 : 0) + (o.aimees?.includes(r.id) ? 2 : 0) - (o.recents?.includes(r.id) ? 4 : 0) - (o.enfants && r.ingredients.some((l) => ['piment', 'harissa', 'curry-pate', 'bleu'].includes(l.id)) ? 1.5 : 0);
  const pris = new Set((o.deja ?? []).map((r) => r.recette)), occupe = new Set((o.deja ?? []).map((r) => r.id));
  const type = (r: Recette) => (r.categories[0] === 'sou' ? 'soupe' : r.categories.includes('poi') ? 'poisson' : estVegetarienne(r) ? 'vegetal' : r.appareils.includes('pp') ? 'pates' : 'viande');
  const quotas: Record<string, number> = { poisson: 3, vegetal: 4, soupe: 2, pates: 2, viande: 7 };
  const compte: Record<string, number> = {}; let dernier = ''; const out: Repas[] = [];
  jours.forEach((date, n) => (['midi', 'soir'] as const).forEach((moment) => {
    const id = idRepas(date, moment); if (occupe.has(id)) return;
    const [a, m, j] = date.split('-').map(Number), wd = new Date(a, m - 1, j).getDay(), we = wd === 0 || wd === 6;
    const max = we ? 100 : moment === 'soir' ? 50 : 40;
    const cible = (n === 1 || n === 4) && moment === 'soir' ? 'poisson' : (n === 0 || n === 3) && moment === 'soir' ? 'vegetal' : '';
    const cand = melanger(base.filter((r) => !pris.has(r.id) && r.prep + r.cuisson <= max && r.repos <= (we ? 120 : 30)), o.graine + id)
      .map((r) => { const t = type(r); return { r, t, s: poids(r) + (t === cible ? 6 : 0) - (t === dernier ? 2 : 0) - ((compte[t] ?? 0) >= quotas[t] ? 8 : 0) }; }).sort((x, y) => y.s - x.s);
    const c = cand[0]; if (!c) return;
    pris.add(c.r.id); compte[c.t] = (compte[c.t] ?? 0) + 1; dernier = c.t;
    out.push({ id, date, moment, recette: c.r.id, portions: o.portions });
  }));
  return out;
}
