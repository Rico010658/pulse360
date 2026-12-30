import type { Mesure } from './types';
import { ecart, plus } from './dates';

export interface Point { date: string; poids: number; tendance: number }

/** Une pesée par jour : la saisie manuelle l'emporte, sinon la première de la journée (à jeun en principe). */
export function pesees(mesures: Mesure[]): { date: string; poids: number }[] {
  const m = new Map<string, Mesure>();
  for (const x of mesures) {
    if (!x.poids) continue; const e = m.get(x.date);
    if (!e || (x.source === 'manuel') > (e.source === 'manuel') || ((x.source === 'manuel') === (e.source === 'manuel') && (x.h ?? '') < (e.h ?? ''))) m.set(x.date, x);
  }
  return [...m.values()].map((x) => ({ date: x.date, poids: x.poids! })).sort((a, b) => a.date.localeCompare(b.date));
}

/** Lissage exponentiel tenant compte des jours sans pesée (constante de temps : 10 jours). */
export function lisser(p: { date: string; poids: number }[]): Point[] {
  let t = 0, avant = '';
  return p.map((x) => { t = avant ? t + (1 - Math.exp(-ecart(avant, x.date) / 10)) * (x.poids - t) : x.poids; avant = x.date; return { ...x, tendance: t }; });
}

/** Pente en kg/semaine par régression linéaire sur la fenêtre. Null si les données ne suffisent pas. */
export function pente(p: { date: string; poids: number }[], fin: string, jours = 28, min = 5): number | null {
  const x = p.filter((q) => q.date > plus(fin, -jours) && q.date <= fin);
  if (x.length < min || ecart(x[0].date, x[x.length - 1].date) < 13) return null;
  const xs = x.map((q) => ecart(x[0].date, q.date)), mx = moy(xs), my = moy(x.map((q) => q.poids));
  const num = xs.reduce((s, v, i) => s + (v - mx) * (x[i].poids - my), 0), den = xs.reduce((s, v) => s + (v - mx) ** 2, 0);
  return (num / den) * 7;
}
export const moy = (l: number[]) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : 0);
export const moyOu = (l: (number | undefined)[]) => { const x = l.filter((v): v is number => v != null); return x.length ? moy(x) : undefined; };

export const imc = (kg: number, cm: number) => kg / (cm / 100) ** 2;

/** Moins de 200 g par semaine en valeur absolue sur au moins 3 semaines. */
export function stagnation(p: { date: string; poids: number }[], fin: string): boolean {
  const s = pente(p, fin, 28, 6); const x = p.filter((q) => q.date > plus(fin, -28) && q.date <= fin);
  return s != null && Math.abs(s) < 0.2 && ecart(x[0].date, x[x.length - 1].date) >= 20;
}
export function dateAtteinte(actuel: number, cible: number, kgSem: number | null, auj: string): string | null {
  if (kgSem == null || actuel <= cible) return null;
  if (kgSem > -0.1) return null;
  const j = Math.ceil(((actuel - cible) / -kgSem) * 7);
  return j > 1500 ? null : plus(auj, j);
}
