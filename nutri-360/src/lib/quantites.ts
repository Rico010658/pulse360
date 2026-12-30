import type { Aliment, Conversion, LigneIng, Profil, Recette } from './types';

/** Masse d'une cuillère à soupe rase (g). La cuillère à café en fait le tiers. */
function cuillere(id: string, a?: Aliment): number {
  if (/^huile/.test(id)) return 14; if (/^farine|maizena|cacao|chapelure|lait-poudre|poudre$/.test(id)) return 8; if (/^sucre|cassonade|semoule/.test(id)) return 13;
  if (/miel|sirop|confiture|concentre|caramel|creme-marron/.test(id)) return 20; if (/^levure|bicarbonate|agar/.test(id)) return 10;
  if (/^(curry|curcuma|cumin|paprika|paprika-fume|ras-hanout|piment|cannelle|muscade|quatre-epices|pain-epices|herbes-provence|origan|thym|romarin|persil|basilic|coriandre|ciboulette|menthe|aneth|poivre|cafe)$/.test(id)) return 5;
  if (/sesame|graines|flocons|coco-rape|amandes|noi|pignons/.test(id)) return 9;
  return a?.placard || a ? 15 : 15;
}
export function grammesDe(l: LigneIng, a?: Aliment): number {
  if (l.q == null) return 0;
  if (l.u === 'g') return l.q; if (l.u === 'ml') return l.q * (/^huile/.test(l.id) ? 0.92 : 1);
  if (l.u === 'cs') return l.q * cuillere(l.id, a); if (l.u === 'cc') return (l.q * cuillere(l.id, a)) / 3;
  if (l.u === 'pincée') return l.q * 0.4;
  return l.q * (a?.piece ?? 0);
}
export const arrondi = (g: number) => (g < 10 ? Math.max(0.5, Math.round(g * 2) / 2) : g < 100 ? Math.round(g) : g < 300 ? Math.round(g / 5) * 5 : Math.round(g / 10) * 10);
export const nb = (n: number, d = 0) => n.toLocaleString('fr-FR', { maximumFractionDigits: d });
export const poids = (g: number) => (g >= 1000 ? `${nb(g / 1000, 2)} kg` : `${nb(arrondi(g), 1)} g`);

export const versCuit = (cru: number, c: Conversion) => cru * c.k;
export const versCru = (cuit: number, c: Conversion) => cuit / c.k;

/** Part de chacun, en « portions standard ». Les enfants reçoivent une part d'appétit, jamais un objectif calorique. */
export function partage(r: Recette, p: Pick<Profil, 'adultes' | 'appetitEnfants' | 'enfants'>, kcalVisees: number) {
  const moi = Math.min(1.5, Math.max(0.6, kcalVisees / Math.max(1, r.nut.kcal)));
  const autres = Math.max(0, p.adultes - 1) + Array.from({ length: p.enfants }, (_, i) => p.appetitEnfants[i] ?? 0.6).reduce((a, b) => a + b, 0);
  const total = moi + autres;
  return { moi: Math.round(moi * 20) / 20, autres, total, fraction: moi / total, facteur: total / r.portions };
}
export const texteEtape = (t: string, k: number) => t.replace(/\[\[(\d+(?:[.,]\d+)?)\s*(g|ml)?\]\]/g, (_, n, u) => `${nb(arrondi(parseFloat(n.replace(',', '.')) * k), 1)}${u ? ' ' + u : ''}`);
export const minutes = (m: number) => { m = Math.round(m); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ' ' + String(m % 60).padStart(2, '0') : ''}`; };
