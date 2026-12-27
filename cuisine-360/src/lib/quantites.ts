import type { LigneIng, Recette, Unite } from './types';
import { INDEX, enBase } from './ingredients';

const nf = (n: number, d: number) => n.toLocaleString('fr-FR', { maximumFractionDigits: d });
const FR: [number, string][] = [[0.25, '¼'], [0.5, '½'], [0.75, '¾']];

/** Arrondi culinaire : au gramme sous 10, aux 5 g sous 250, aux 10 g au-delà. */
export function arrondir(q: number, u: Unite): number {
  if (u === 'g' || u === 'ml') return q < 10 ? Math.max(0.5, Math.round(q * 2) / 2) : q < 100 ? Math.round(q) : q < 250 ? Math.round(q / 5) * 5 : Math.round(q / 10) * 10;
  return Math.max(0.25, Math.round(q * 4) / 4);
}

export function formater(q: number | null, u: Unite): string {
  if (q == null) return '';
  const v = arrondir(q, u);
  if (u === 'g') return v >= 1000 ? `${nf(v / 1000, 2)} kg` : `${nf(v, 1)} g`;
  if (u === 'ml') return v >= 1000 ? `${nf(v / 1000, 2)} L` : v >= 100 && v % 10 === 0 ? `${nf(v / 10, 0)} cl` : `${nf(v, 1)} ml`;
  const e = Math.floor(v), f = FR.find(([x]) => Math.abs(v - e - x) < 0.01)?.[1] ?? '';
  const n = `${e || !f ? e : ''}${f}`;
  if (u === 'cs') return `${n} c. à s.`;
  if (u === 'cc') return `${n} c. à c.`;
  if (u === 'pincée') return `${n} pincée${v >= 2 ? 's' : ''}`;
  return n;
}

export const echelle = (l: LigneIng, facteur: number): LigneIng => ({ ...l, q: l.q == null ? null : l.q * facteur });

/** Les nombres entre [[ ]] d'une étape suivent les portions ; durées, températures et vitesses jamais. */
export const texteEtape = (t: string, facteur: number) =>
  t.replace(/\[\[(\d+(?:[.,]\d+)?)\s*(g|ml)?\]\]/g, (_, n, u) => formater(parseFloat(n.replace(',', '.')) * facteur, u ?? ''));

/** Alertes de capacité quand on change le nombre de portions. */
export function alertesPortions(r: Recette, portions: number): string[] {
  const f = portions / r.portions, a: string[] = [];
  const masse = r.ingredients.reduce((t, l) => t + (enBase(l) ?? 0), 0) * f;
  const pp = r.etapes.flatMap((e) => e.reglages).find((x) => x.app === 'pp');
  if (pp?.app === 'pp') {
    const farine = pp.farine * f;
    if (farine > 500) a.push(`Machine à pâtes : ${Math.round(farine)} g de farine dépassent les 500 g maximum. Fais ${Math.ceil(farine / 500)} fournées.`);
    if (farine < 200) a.push(`Machine à pâtes : ${Math.round(farine)} g de farine, sous le minimum de 200 g. Prépare au moins 200 g et sèche ou congèle le surplus.`);
  }
  if (r.appareils.includes('tm') && r.appareils.length === 1 && masse > 2000) a.push('Thermomix : le volume approche ou dépasse les 2,2 L du bol. Prépare en deux fois.');
  const ck = r.etapes.flatMap((e) => e.reglages).filter((x) => x.app === 'ck' && x.mode === 'pression');
  if (ck.length) {
    const gonfle = r.ingredients.some((l) => /^(riz|lentilles|pois-casses|pois-chiches-secs|quinoa|boulgour|pates|semoule|polenta)/.test(l.id) && !INDEX.get(l.id)?.cuit);
    if (masse > (gonfle ? 3000 : 4000)) a.push(gonfle ? 'Cookeo : avec un féculent qui gonfle, ne dépasse pas la moitié de la cuve. Cuis en deux fois.' : 'Cookeo : la capacité utile est de 4 L. Cuis en deux fois.');
    const liq = Math.min(...ck.map((x) => (x.app === 'ck' ? x.liquide ?? 999 : 999))) * f;
    if (liq < 200) a.push(`Cookeo : garde au moins 200 ml de liquide pour la mise sous pression (la recette réduite n'en compte que ${Math.round(liq)} ml).`);
  }
  if (r.appareils.includes('nj') && f > 1.5) a.push('Air Fryer : ne superpose pas les aliments. Au-delà d’une couche, utilise les grilles, le second tiroir ou deux fournées.');
  if (f !== 1) a.push('Durées, températures et vitesses restent celles de la recette d’origine : elles ne se multiplient pas. Vérifie la cuisson avant de servir.');
  return a;
}
