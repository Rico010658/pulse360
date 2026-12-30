import type { Macros, Nut } from './types';

/** Facteurs du règlement UE 1169/2011 : protéines 4, glucides 4, lipides 9, fibres 2, alcool 7 kcal/g. */
export const kcalDe = (m: Macros) => 4 * m.p + 4 * m.g + 9 * m.l + 2 * m.f + 7 * (m.a ?? 0);
export const ZERO: Nut = { kcal: 0, p: 0, g: 0, l: 0, f: 0 };
const CLES = ['kcal', 'p', 'g', 'l', 'f'] as const;
export const pour = (a: Nut, grammes: number): Nut => echelleNut(a, grammes / 100);
export const echelleNut = (a: Nut, k: number): Nut => Object.fromEntries(CLES.map((c) => [c, a[c] * k])) as unknown as Nut;
export const somme = (l: Nut[]): Nut => l.reduce<Nut>((t, x) => Object.fromEntries(CLES.map((c) => [c, t[c] + x[c]])) as unknown as Nut, ZERO);

/** Une fiche produit est suspecte si l'énergie affichée s'écarte de plus de 25 % de celle des macros. */
export function incoherence(n: Nut): string | null {
  const t = kcalDe(n);
  if (n.p + n.g + n.l > 105) return 'Le total des nutriments dépasse 100 g pour 100 g.';
  if (n.kcal > 905) return 'Plus de 900 kcal pour 100 g est impossible.';
  if (Math.max(t, n.kcal) > 40 && Math.abs(t - n.kcal) > 0.25 * Math.max(t, n.kcal)) return `L’énergie indiquée (${Math.round(n.kcal)} kcal) ne correspond pas aux nutriments (${Math.round(t)} kcal). Vérifie l’étiquette.`;
  return null;
}
