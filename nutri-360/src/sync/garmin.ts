/**
 * Garmin Connect — API personnelle OFFICIELLE (lecture seule, clé créée par l'utilisateur dans Garmin Connect).
 * Chemins et plafonds : client de référence github.com/garmin/connect-personal-api-python et document OpenAPI de Garmin.
 */
import type { Activite, Mesure, SanteJour, Sport } from '../lib/types';
import type { Groupe } from '../lib/fusion';
import { estJour, plus } from '../lib/dates';

export const GARMIN = 'https://personal.connectapi.garmin.com';
export const CHEMIN_JETON = '/personalapitoken-service/personal-api/personal-api-key/token';
export const PAGE_CLE = 'https://connect.garmin.com/app/settings/personalApiToken';
export class ErreurSync extends Error { constructor(message: string, readonly code: 'cle' | 'limite' | 'reseau' | 'absent' | 'serveur') { super(message); } }

export interface Reponse { statut: number; json: () => Promise<unknown>; octets: () => Promise<Uint8Array> }
/** Transport : relais personnel (PWA) ou requêtes natives (application iOS). */
export type Transport = (chemin: string) => Promise<Reponse>;

async function lire(t: Transport, chemin: string): Promise<unknown> {
  const r = await t(chemin);
  if (r.statut === 204 || r.statut === 404) return null;
  if (r.statut === 401 || r.statut === 403) throw new ErreurSync('Garmin refuse la clé : elle a expiré, a été supprimée ou est mal copiée.', 'cle');
  if (r.statut === 429) throw new ErreurSync('Garmin limite temporairement les requêtes. Réessaie dans quelques minutes.', 'limite');
  if (r.statut >= 400) throw new ErreurSync(`Garmin répond avec une erreur ${r.statut}.`, 'serveur');
  return r.json();
}

type O = Record<string, unknown>;
const o = (x: unknown): O => (x && typeof x === 'object' && !Array.isArray(x) ? (x as O) : {});
const l = (x: unknown): O[] => (Array.isArray(x) ? (x as O[]) : []);
const n = (x: unknown, min = 0, max = Infinity) => (typeof x === 'number' && Number.isFinite(x) && x >= min && x <= max ? x : undefined);
const mn = (x: unknown) => { const v = n(x); return v == null ? undefined : Math.round(v / 60); };
const pos = (x: unknown) => n(x, 1);
type Partiel = Partial<SanteJour> & { date: string };
const dates = (x: Partiel[]) => x.filter((d) => estJour(d.date));

export const lireResumes = (j: unknown): Partiel[] => dates((Array.isArray(j) ? l(j) : l(o(j).data)).map((d) => {
  const cal = o(d.calories), hr = o(d.heartRate), im = o(d.intensityMinutes), st = o(d.stress), bb = o(d.bodyBattery), tot = pos(cal.burnedTotal), act = n(cal.burnedActive), mo = n(im.moderate), vi = n(im.vigorous);
  return { date: String(d.calendarDate).slice(0, 10), pas: n(o(o(d.movement).steps).value), kcalActives: act, kcalRepos: tot != null && act != null ? tot - act : undefined, fcMin: pos(hr.minValue), fcMax: pos(hr.maxValue), fcRepos: pos(hr.restingValue),
    intensite: mo != null || vi != null ? (mo ?? 0) + 2 * (vi ?? 0) : undefined, stress: n(st.avgLevel, 0, 100), bbMax: n(bb.maxValue, 0, 100), bbMin: n(bb.minValue, 0, 100) };
}));
export const lireSommeil = (j: unknown): Partiel[] => dates(l(j).filter((d) => pos(d.sleepTimeSeconds)).map((d) => ({ date: String(d.calendarDate).slice(0, 10), sommeil: mn(d.sleepTimeSeconds), profond: mn(d.deepSleepSeconds), leger: mn(d.lightSleepSeconds), paradoxal: mn(d.remSleepSeconds), eveil: mn(d.awakeSleepSeconds), scoreSommeil: n(o(o(d.sleepScores).overall).value, 1, 100) })));
export const lireVfc = (j: unknown): Partiel[] => dates(l(o(j).hrvSummaries).map((d) => ({ date: String(d.calendarDate).slice(0, 10), vfc: pos(d.lastNightAvg) })));
export const lireHydratation = (j: unknown): Partiel[] => dates(l(j).map((d) => ({ date: String(d.calendarDate).slice(0, 10), eauMl: pos(d.valueInML) })));
/** Le schéma de cette route n'a pas pu être vérifié : lecture tolérante de la valeur précise ou arrondie, à plat ou sous « generic ». */
export const lireVo2 = (j: unknown): Partiel[] => dates(l(j).map((d) => { const g = Object.keys(o(d.generic)).length ? o(d.generic) : d; return { date: String(g.calendarDate ?? d.calendarDate).slice(0, 10), vo2: n(g.vo2MaxPreciseValue, 10, 100) ?? n(g.vo2MaxValue, 10, 100) ?? n(g.vO2MaxValue, 10, 100) }; }));
const kg = (x: unknown) => { const v = pos(x); return v == null ? undefined : Math.round(v / 10) / 100; };
export const lirePoids = (j: unknown): Mesure[] => l(o(j).dailyWeightSummaries).map((d) => { const w = o(d.latestWeight), date = String(d.summaryDate).slice(0, 10); return { id: `garmin|${date}`, date, source: 'garmin' as const, poids: kg(w.weight), gras: n(w.bodyFat, 1, 80), muscle: kg(w.muscleMass) }; }).filter((m) => estJour(m.date) && m.poids);

export function sportGarmin(t: string): Sport {
  if (/hyrox|hybrid/.test(t)) return 'hyrox'; if (/run|treadmill/.test(t)) return 'course'; if (/walk|hik/.test(t)) return 'marche'; if (/strength/.test(t)) return 'musculation';
  if (/indoor_cycling|spin|virtual_ride/.test(t)) return 'rpm'; return 'autre';
}
export const lireActivites = (j: unknown): Activite[] => (Array.isArray(j) ? l(j) : l(o(j).activityList)).map((a) => {
  const gmt = String(a.startTimeGMT ?? ''), t = String(o(a.activityType).typeKey ?? ''), d = pos(a.duration), date = new Date(gmt.replace(' ', 'T').replace(/(\.0)?$/, 'Z')), nom = typeof a.activityName === 'string' ? a.activityName : undefined;
  if (!d || Number.isNaN(+date) || a.activityId == null) return null;
  const mo = n(a.moderateIntensityMinutes), vi = n(a.vigorousIntensityMinutes), km = pos(a.distance);
  return { id: `garmin|${a.activityId}`, idExterne: String(a.activityId), source: 'garmin' as const, debut: date.toISOString(), min: Math.max(1, Math.round(d / 60)), sport: /hyrox/i.test(nom ?? '') ? 'hyrox' as const : /\brpm\b/i.test(nom ?? '') ? 'rpm' as const : sportGarmin(t), nom,
    kcal: pos(a.calories) && Math.round(a.calories as number), km: km && Math.round(km / 10) / 100, fcMoy: pos(a.averageHR), fcMax: pos(a.maxHR), intensite: mo != null || vi != null ? (mo ?? 0) + 2 * (vi ?? 0) : undefined };
}).filter((a) => a != null);

export interface Recolte { sante: Partiel[]; mesures: Mesure[]; activites: Activite[]; erreurs: Partial<Record<Groupe, string>>; interrogees: Groupe[] }
interface Route { groupes: Groupe[]; max: number; chemin: (a: string, b: string) => string; lire: (j: unknown) => Partial<Pick<Recolte, 'sante' | 'mesures' | 'activites'>> }
const q = (b: string, a: string, z: string, sup = '') => `${b}?startDate=${a}&endDate=${z}${sup}`;
export const ROUTES: Route[] = [
  { groupes: ['pas', 'calories', 'fc', 'fcRepos', 'stress', 'bodyBattery', 'intensite'], max: 90, chemin: (a, b) => q('/usersummary-service/v2/dailysummaries', a, b), lire: (j) => ({ sante: lireResumes(j) }) },
  { groupes: ['sommeil'], max: 31, chemin: (a, b) => q('/sleep-service/sleep/dailySleepSummariesByDate', a, b), lire: (j) => ({ sante: lireSommeil(j) }) },
  { groupes: ['vfc'], max: 31, chemin: (a, b) => `/hrv-service/hrv/daily/${a}/${b}`, lire: (j) => ({ sante: lireVfc(j) }) },
  { groupes: ['vo2'], max: 28, chemin: (a, b) => `/metrics-service/metrics/maxmet/daily/${a}/${b}`, lire: (j) => ({ sante: lireVo2(j).filter((x) => x.vo2) }) },
  { groupes: ['hydratation'], max: 28, chemin: (a, b) => `/usersummary-service/stats/hydration/daily/${a}/${b}`, lire: (j) => ({ sante: lireHydratation(j).filter((x) => x.eauMl) }) },
  { groupes: ['poids'], max: 90, chemin: (a, b) => `/weight-service/weight/range/${a}/${b}?includeAll=true`, lire: (j) => ({ mesures: lirePoids(j) }) },
  { groupes: ['activites'], max: 31, chemin: (a, b) => q('/activitylist-service/activities/search/activities', a, b, '&start=0&limit=99'), lire: (j) => ({ activites: lireActivites(j) }) },
];

/** Interroge uniquement les routes des données choisies. Une route en échec n'empêche pas les autres ; une clé refusée arrête tout. */
export async function recolter(t: Transport, de: string, a: string, groupes: Groupe[]): Promise<Recolte> {
  const r: Recolte = { sante: [], mesures: [], activites: [], erreurs: {}, interrogees: [] };
  for (const route of ROUTES) {
    const g = route.groupes.filter((x) => groupes.includes(x)); if (!g.length) continue; r.interrogees.push(...g);
    try {
      for (let d = de; d <= a; d = plus(d, route.max)) { const f = plus(d, route.max - 1), x = route.lire(await lire(t, route.chemin(d, f < a ? f : a))); r.sante.push(...(x.sante ?? [])); r.mesures.push(...(x.mesures ?? [])); r.activites.push(...(x.activites ?? [])); }
    } catch (e) { if (e instanceof ErreurSync && (e.code === 'cle' || e.code === 'limite' || e.code === 'reseau')) throw e; for (const x of g) r.erreurs[x] = e instanceof Error ? e.message : 'Réponse illisible.'; }
  }
  return r;
}
export async function fichierActivite(t: Transport, id: string): Promise<Uint8Array | null> { const r = await t(`/download-service/files/activity/${id}`); return r.statut === 200 ? r.octets() : null; }

const expiration = (jwt: string) => { try { return JSON.parse(atob(jwt.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).exp * 1000 as number; } catch { return Date.now() + 20 * 36e5; } };
export type Requete = (o: { url: string; method: 'GET' | 'POST'; headers: Record<string, string> }) => Promise<Reponse>;
/** Accès direct : la clé est échangée contre un jeton de 24 h gardé en mémoire seulement. */
export function transportDirect(cle: string, req: Requete): Transport {
  let jeton: { v: string; exp: number } | null = null;
  const obtenir = async () => {
    const r = await req({ url: GARMIN + CHEMIN_JETON, method: 'POST', headers: { Authorization: `ApiKey ${cle}`, Accept: '*/*' } });
    if (r.statut === 401 || r.statut === 403) throw new ErreurSync('Garmin refuse la clé : elle a expiré, a été supprimée ou est mal copiée.', 'cle');
    if (r.statut === 429) throw new ErreurSync('Garmin limite temporairement les requêtes. Réessaie dans quelques minutes.', 'limite');
    const v = new TextDecoder().decode(await r.octets()).trim().replace(/^"|"$/g, ''); if (r.statut >= 400 || v.split('.').length !== 3) throw new ErreurSync('Garmin n’a pas délivré de jeton d’accès.', 'serveur');
    return (jeton = { v, exp: expiration(v) });
  };
  return async (chemin) => { const j = jeton && jeton.exp - Date.now() > 36e5 ? jeton : await obtenir(); return req({ url: GARMIN + chemin, method: 'GET', headers: { Authorization: `Bearer ${j.v}`, Accept: chemin.startsWith('/download') ? '*/*' : 'application/json' } }); };
}
export const depuisFetch = (r: Response): Reponse => ({ statut: r.status, json: () => r.json(), octets: async () => new Uint8Array(await r.arrayBuffer()) });
export function transportRelais(url: string, jeton: string): Transport {
  const base = url.replace(/\/+$/, '');
  return async (chemin) => {
    let r: Response; try { r = await fetch(base + chemin, { headers: { Authorization: `Bearer ${jeton}` }, cache: 'no-store', referrerPolicy: 'no-referrer' }); } catch {
      if (navigator.onLine === false) throw new ErreurSync('Pas de connexion Internet.', 'reseau');
      // Le navigateur ne dit pas pourquoi il échoue : une requête neutre distingue une adresse fausse d'un relais qui refuse ce site.
      const la = await fetch(base + '/', { mode: 'no-cors', cache: 'no-store' }).then(() => true, () => false);
      throw new ErreurSync(la ? `Le relais répond, mais refuse ce site. Dans Cloudflare, ORIGINE doit valoir exactement ${location.origin}, sans barre finale ni espace.` : 'Relais introuvable. Vérifie son adresse.', 'reseau');
    }
    if (r.headers.get('x-relais') === 'refus') throw new ErreurSync('Le relais refuse l’accès : mot de passe du relais incorrect.', 'cle');
    return depuisFetch(r);
  };
}
