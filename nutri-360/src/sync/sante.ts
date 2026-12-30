/** Apple Santé, par HealthKit. Uniquement dans l'application iOS construite avec Capacitor : Safari n'y a aucun accès. */
import { Capacitor } from '@capacitor/core';
import type { HealthDataType, HealthSample, Workout } from '@capgo/capacitor-health';
import type { Activite, Mesure, SanteJour, Sport } from '../lib/types';
import type { Groupe } from '../lib/fusion';
import { ecart, jour, plus } from '../lib/dates';
import { moy } from '../lib/tendance';
import type { Recolte } from './garmin';

export const natif = () => Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'ios';
export const TYPES: Partial<Record<Groupe, HealthDataType[]>> = {
  pas: ['steps'], calories: ['calories', 'basalCalories'], fc: ['heartRate'], fcRepos: ['restingHeartRate'], vfc: ['heartRateVariability'], sommeil: ['sleep'], poids: ['weight', 'bodyFat'], vo2: ['vo2Max'], activites: ['workouts'], hydratation: ['dietaryWater'],
};
export async function demanderAcces(g: Groupe[]): Promise<void> {
  const { Health } = await import('@capgo/capacitor-health'); const d = await Health.isAvailable(); if (!d.available) throw new Error(d.reason ?? 'Apple Santé n’est pas disponible sur cet appareil.');
  await Health.requestAuthorization({ read: g.flatMap((x) => TYPES[x] ?? []), write: [] });
}
export function sportApple(t: string): Sport {
  if (/^running/.test(t)) return 'course'; if (/^(walking|hiking)/.test(t)) return 'marche'; if (/strength|weightlifting|coreTraining/i.test(t)) return 'musculation';
  if (/^(cycling|bikingStationary)/.test(t)) return 'rpm'; return 'autre';
}
/** Les durées se recouvrent quand plusieurs appareils mesurent : on garde, par jour, la source la plus complète. */
export function parSource<T extends { sourceId?: string; sourceName?: string }>(l: T[], cle: (x: T) => string, valeur: (x: T) => number): Map<string, T[]> {
  const m = new Map<string, Map<string, T[]>>(); for (const x of l) { const j = cle(x), s = x.sourceId ?? x.sourceName ?? '?'; if (!m.has(j)) m.set(j, new Map()); const k = m.get(j)!; k.set(s, [...(k.get(s) ?? []), x]); }
  return new Map([...m].map(([j, s]) => [j, [...s.values()].sort((a, b) => b.reduce((t, x) => t + valeur(x), 0) - a.reduce((t, x) => t + valeur(x), 0))[0]]));
}
type Segment = Pick<HealthSample, 'startDate' | 'endDate' | 'sleepState' | 'sourceId' | 'sourceName'>;
/** Nuit rattachée au jour du réveil : après 18 h, un segment compte pour le lendemain. */
export const nuit = (iso: string) => { const d = new Date(iso); return d.getHours() >= 18 ? plus(jour(d), 1) : jour(d); };
export function sommeilDe(l: Segment[]): (Partial<SanteJour> & { date: string })[] {
  const min = (x: Segment) => (+new Date(x.endDate) - +new Date(x.startDate)) / 6e4, dort = (x: Segment) => x.sleepState !== 'inBed' && x.sleepState !== 'awake';
  return [...parSource(l, (x) => nuit(x.endDate), (x) => (dort(x) ? min(x) : 0))].map(([date, s]) => {
    const t = (e: string) => { const v = s.filter((x) => x.sleepState === e).reduce((a, x) => a + min(x), 0); return v ? Math.round(v) : undefined; };
    return { date, sommeil: Math.round(s.filter(dort).reduce((a, x) => a + min(x), 0)) || undefined, profond: t('deep'), paradoxal: t('rem'), leger: t('light'), eveil: t('awake') };
  }).filter((x) => x.sommeil);
}
export async function recolterApple(de: string, a: string, groupes: Groupe[]): Promise<Recolte> {
  const { Health } = await import('@capgo/capacitor-health'); const debut = new Date(de + 'T00:00:00'), fin = new Date(plus(a, 1) + 'T00:00:00'), d = { startDate: debut.toISOString(), endDate: fin.toISOString() };
  const r: Recolte = { sante: [], mesures: [], activites: [], erreurs: {}, interrogees: groupes.filter((g) => TYPES[g]) };
  const lire = async (dataType: HealthDataType, limit = 20000) => (await Health.readSamples({ dataType, ...d, limit, ascending: true })).samples;
  const agr = async (dataType: HealthDataType, aggregation: ('sum' | 'average' | 'min' | 'max')[]) => (await Health.queryAggregated({ dataType, ...d, bucket: 'day', aggregation })).samples.map((s) => ({ date: jour(new Date(s.startDate)), v: s.values }));
  const rd = (x?: number) => (x ? Math.round(x) : undefined);
  const F: Partial<Record<Groupe, () => Promise<void>>> = {
    // HealthKit dédoublonne lui-même ses sources dans les sommes journalières.
    pas: async () => { r.sante.push(...(await agr('steps', ['sum'])).map((x) => ({ date: x.date, pas: rd(x.v.sum) }))); },
    calories: async () => {
      const act = new Map((await agr('calories', ['sum'])).map((x) => [x.date, rd(x.v.sum)])), rep = parSource(await lire('basalCalories'), (x) => jour(new Date(x.startDate)), (x) => x.value);
      for (const date of new Set([...act.keys(), ...rep.keys()])) r.sante.push({ date, kcalActives: act.get(date), kcalRepos: rd(rep.get(date)?.reduce((t, x) => t + x.value, 0)) });
    },
    fc: async () => { r.sante.push(...(await agr('heartRate', ['average', 'min', 'max'])).map((x) => ({ date: x.date, fcMoy: rd(x.v.average), fcMin: rd(x.v.min), fcMax: rd(x.v.max) }))); },
    fcRepos: async () => { r.sante.push(...(await agr('restingHeartRate', ['average'])).map((x) => ({ date: x.date, fcRepos: rd(x.v.average) }))); },
    vfc: async () => { r.sante.push(...[...parSource(await lire('heartRateVariability'), (x) => nuit(x.startDate), () => 1)].map(([date, s]) => ({ date, vfc: rd(moy(s.map((x) => x.value))) }))); },
    sommeil: async () => { r.sante.push(...sommeilDe(await lire('sleep'))); },
    vo2: async () => { r.sante.push(...(await lire('vo2Max')).map((x) => ({ date: jour(new Date(x.startDate)), vo2: Math.round(x.value * 10) / 10 }))); },
    hydratation: async () => { r.sante.push(...(await agr('dietaryWater', ['sum'])).map((x) => ({ date: x.date, eauMl: rd((x.v.sum ?? 0) * 1000) }))); },
    poids: async () => {
      const gras = new Map((await lire('bodyFat')).map((x) => [jour(new Date(x.startDate)), x.value]));
      const m = new Map<string, Mesure>(); for (const x of await lire('weight')) { const date = jour(new Date(x.startDate)); if (!m.has(date)) m.set(date, { id: `apple|${date}`, date, source: 'apple', poids: Math.round(x.value * 100) / 100, gras: gras.get(date) }); } r.mesures.push(...m.values());
    },
    activites: async () => { const { workouts } = await Health.queryWorkouts({ ...d, limit: 500, ascending: true }); r.activites.push(...workouts.map(activiteApple)); },
  };
  for (const g of r.interrogees) try { await F[g]!(); } catch (e) { r.erreurs[g] = e instanceof Error ? e.message : 'Lecture impossible.'; }
  r.sante = r.sante.filter((x) => ecart(de, x.date) >= 0 && Object.entries(x).some(([k, v]) => k !== 'date' && v != null)); return r;
}
export const activiteApple = (w: Workout): Activite => ({ id: `apple|${w.platformId ?? w.startDate}`, idExterne: w.platformId ?? w.startDate, source: 'apple', debut: new Date(w.startDate).toISOString(), min: Math.max(1, Math.round(w.duration / 60)), sport: sportApple(w.workoutType), nom: w.sourceName, kcal: w.totalEnergyBurned ? Math.round(w.totalEnergyBurned) : undefined, km: w.totalDistance ? Math.round(w.totalDistance / 10) / 100 : undefined });
