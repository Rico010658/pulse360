import type { Activite, Jour, Mesure, Nut, Profil } from './types';
import { ecart, plus } from './dates';
import { imc, lisser, moy, pente, pesees } from './tendance';

/** Coefficients d'activité appliqués au métabolisme de base (hors compensation au jour le jour). */
export const NIVEAUX = {
  sedentaire: { nap: 1.35, nom: 'Peu actif', detail: 'Travail assis, moins de 5 000 pas, pas de sport' },
  leger: { nap: 1.45, nom: 'Légèrement actif', detail: '5 000 à 8 000 pas ou 1 à 2 séances par semaine' },
  modere: { nap: 1.58, nom: 'Actif', detail: '8 000 pas et 3 à 4 séances par semaine' },
  actif: { nap: 1.72, nom: 'Très actif', detail: 'Métier physique ou 5 séances et plus par semaine' },
} as const;
export const RYTHMES = {
  doux: { part: 0.1, nom: 'Doux', detail: 'Environ 10 % sous la dépense' }, modere: { part: 0.15, nom: 'Modéré', detail: 'Environ 15 %, conseillé' },
  soutenu: { part: 0.2, nom: 'Soutenu', detail: 'Environ 20 %, sur une durée limitée' },
} as const;
export const DEFICIT_MAX = 600;
/** Énergie mobilisée par kg de poids corporel : ordre de grandeur usuel, utilisé seulement pour des projections. */
export const KCAL_KG = 7700;

export const ageActuel = (p: Pick<Profil, 'age' | 'ageLe'>, auj: string) => p.age + Math.max(0, Math.floor(ecart(p.ageLe, auj) / 365.25));
/** Métabolisme de base, équation de Mifflin-St Jeor (1990). */
export const metabolisme = (sexe: 'h' | 'f', kg: number, cm: number, age: number) => 10 * kg + 6.25 * cm - 5 * age + (sexe === 'h' ? 5 : -161);
/** Poids de référence pour les protéines : poids d'IMC 25 + 40 % de l'excédent. */
export function poidsReference(kg: number, cm: number) { const n = 25 * (cm / 100) ** 2; return kg <= n ? kg : n + 0.4 * (kg - n); }

export type Phase = 'perte' | 'maintien';
export function phase(p: Profil, kg: number): Phase {
  if (p.mode !== 'auto') return p.mode === 'perte' && imc(kg, p.taille) > 20 ? 'perte' : 'maintien';
  return kg > p.final + 0.5 && imc(kg, p.taille) > 20 ? 'perte' : 'maintien';
}

export const kcalJour = (j?: Jour) => (j ? j.entrees.reduce((t, e) => t + e.kcal, 0) : 0);
/** Un jour sert au calcul s'il est déclaré complet, ou s'il compte 3 moments et une énergie plausible. */
export const jourComplet = (j: Jour | undefined, bmr: number) => !!j && (j.complet ?? (new Set(j.entrees.map((e) => e.moment)).size >= 3 && kcalJour(j) >= bmr * 0.5));

export interface Depense { kcal: number; bmr: number; formule: number; montre?: number; bilan?: number; joursMontre: number; joursBilan: number; confiance: 'faible' | 'moyenne' | 'bonne'; methode: string }
/**
 * Dépense quotidienne estimée. Trois voies, de la plus générale à la plus personnelle :
 * formule, moyenne 14 jours de la montre (poids limité : ces capteurs se trompent), puis bilan réel apports / évolution du poids.
 */
export function depense(p: Profil, kg: number, auj: string, jours: Map<string, Jour>, mesures: Mesure[], montre: { date: string; kcal: number }[]): Depense {
  const bmr = metabolisme(p.sexe, kg, p.taille, ageActuel(p, auj)), formule = bmr * NIVEAUX[p.niveau].nap;
  const m = montre.filter((x) => x.date < auj && x.date >= plus(auj, -14) && x.kcal > bmr * 0.9 && x.kcal < bmr * 3);
  const vm = m.length >= 7 ? moy(m.map((x) => x.kcal)) : undefined;
  let est = vm ? formule * 0.65 + vm * 0.35 : formule;
  let vb: number | undefined, nbJ = 0;
  for (const fen of [28, 42]) {
    const c = Array.from({ length: fen }, (_, i) => jours.get(plus(auj, -1 - i))).filter((j) => jourComplet(j, bmr)) as Jour[];
    const s = pente(pesees(mesures), auj, fen, 8);
    if (c.length >= 18 && s != null) { nbJ = c.length; vb = moy(c.map(kcalJour)) - (s * KCAL_KG) / 7; break; }
  }
  if (vb) { const w = Math.min(0.6, nbJ / 45); est = est * (1 - w) + vb * w; }
  // Garde-fou : un journal incomplet ne doit pas faire chuter l'estimation.
  est = Math.min(formule * 1.2, Math.max(formule * 0.85, est));
  return { kcal: Math.round(est), bmr: Math.round(bmr), formule: Math.round(formule), montre: vm && Math.round(vm), bilan: vb && Math.round(vb), joursMontre: m.length, joursBilan: nbJ,
    confiance: vb && nbJ >= 24 ? 'bonne' : vb || vm ? 'moyenne' : 'faible',
    methode: ['formule de Mifflin-St Jeor', vm && 'moyenne de la montre sur 14 jours', vb && 'évolution réelle de ton poids'].filter(Boolean).join(' + ') };
}

export type TypeJour = 'repos' | 'seance' | 'grosse';
/** Le type de journée dépend de paliers de durée, pas des calories brûlées affichées par la montre. */
export function typeJour(act: Activite[], prevu?: TypeJour): TypeJour {
  const sport = act.filter((a) => a.sport !== 'marche' || a.min >= 60), min = sport.reduce((t, a) => t + a.min, 0);
  const reel: TypeJour = min >= 80 ? 'grosse' : min >= 30 ? 'seance' : 'repos';
  const o = { repos: 0, seance: 1, grosse: 2 }; return prevu && o[prevu] > o[reel] ? prevu : reel;
}
/** Complément forfaitaire, volontairement inférieur à la dépense de la séance. */
export const COMPLEMENT: Record<TypeJour, number> = { repos: 0, seance: 100, grosse: 200 };
export const NOM_JOUR: Record<TypeJour, string> = { repos: 'Jour de repos', seance: 'Jour de séance', grosse: 'Grosse journée sportive' };

export interface Cible extends Nut { phase: Phase; type: TypeJour; deficit: number; plancher: boolean; base: number }
/** Base quotidienne, hors complément sportif. */
export function base(p: Profil, d: Depense, kg: number) {
  const ph = phase(p, kg), part = ph === 'perte' ? RYTHMES[p.rythme].part : 0;
  const voulu = Math.min(DEFICIT_MAX, d.kcal * part), sol = Math.max(d.bmr, p.sexe === 'h' ? 1600 : 1300);
  const kcal = Math.max(d.kcal - voulu, Math.min(sol, d.kcal));
  return { kcal: Math.round(kcal / 10) * 10, phase: ph, deficit: Math.round(d.kcal - kcal), plancher: d.kcal - voulu < sol };
}
/** Évite les à-coups : au plus 100 kcal de variation par semaine entamée. */
export function progressive(avant: { date: string; kcal: number } | undefined, kcal: number, auj: string): { date: string; kcal: number } {
  if (!avant) return { date: auj, kcal };
  const sem = Math.floor(ecart(avant.date, auj) / 7);
  if (sem < 1 || Math.abs(kcal - avant.kcal) < 20) return avant;
  const max = 100 * sem; return { date: auj, kcal: avant.kcal + Math.max(-max, Math.min(max, kcal - avant.kcal)) };
}
export function cible(p: Profil, kg: number, b: ReturnType<typeof base>, kcalBase: number, type: TypeJour): Cible {
  const ref = poidsReference(kg, p.taille), kcal = Math.round((kcalBase + COMPLEMENT[type]) / 10) * 10;
  // Maladie rénale signalée : référence générale de 0,83 g/kg, à fixer avec le médecin.
  const pr = Math.round(ref * (p.suivi?.rein ? 0.83 : b.phase === 'perte' ? 1.6 : 1.3));
  const l = Math.round(Math.max((kcalBase * 0.35) / 9, 0.7 * ref)), f = 30;
  return { ...b, base: kcalBase, kcal, p: pr, l, f, g: Math.max(100, Math.round((kcal - 4 * pr - 9 * l - 2 * f) / 4)), type };
}

export function projection(kg: number, cibleKg: number, deficit: number, auj: string): string | null {
  if (kg <= cibleKg || deficit < 100) return null;
  // La dépense baisse avec le poids : on réduit l'écart de 15 % pour ne pas promettre trop tôt.
  return plus(auj, Math.ceil(((kg - cibleKg) * KCAL_KG) / (deficit * 0.85)));
}
export const poidsActuel = (mesures: Mesure[], p: Profil) => { const l = lisser(pesees(mesures)); return l.length ? { kg: l[l.length - 1].tendance, dernier: l[l.length - 1].poids, date: l[l.length - 1].date } : { kg: p.poidsInitial, dernier: p.poidsInitial, date: p.debut }; };
/** Calories d'une séance saisie à la main, nettes du repos : (MET − 1) × kg × h. */
export const kcalActivite = (met: number, kg: number, min: number) => Math.round((met - 1) * kg * (min / 60));
