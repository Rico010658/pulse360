/** Imports de fichiers : FIT, export complet Garmin, activités CSV, export Apple Santé, texte de l'app Raccourcis. Tout est lu sur l'appareil. */
import { Unzip, UnzipInflate, unzipSync } from 'fflate';
import type { Activite, Mesure, SanteJour, Sport } from '../lib/types';
import { estJour, jour, plus } from '../lib/dates';
import { sportGarmin, type Recolte } from './garmin';
import { activiteApple, nuit, sommeilDe } from './sante';
import { norm } from '../lib/catalogue';

const neuve = (): Recolte => ({ sante: [], mesures: [], activites: [], erreurs: {}, interrogees: [] });
type Partiel = Partial<SanteJour> & { date: string };

/* ---------- FIT (SDK officiel Garmin) ---------- */
type Msg = Record<string, unknown>;
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
export async function lireFit(octets: Uint8Array): Promise<Activite[]> {
  const { Decoder, Stream } = await import('@garmin/fitsdk'); let b = octets;
  if (b[0] === 0x50 && b[1] === 0x4b) { const z = unzipSync(b, { filter: (f) => /\.fit$/i.test(f.name) }), k = Object.keys(z)[0]; if (!k) throw new Error('Aucun fichier .fit dans cette archive.'); b = z[k]; }
  const s = Stream.fromByteArray(b as unknown as number[]); if (!Decoder.isFIT(s)) throw new Error('Ce fichier n’est pas au format FIT.');
  const { messages } = new Decoder(s).read({ includeUnknownData: true }) as unknown as { messages: Record<string, Msg[]> };
  // Message 140 : récupération (champ 9, minutes) et VO₂ max (champ 7). Garmin ne le documente pas : valeurs gardées seulement si plausibles.
  const p = (messages['140'] ?? [])[0] ?? {}, rec = num(p['9']), v = num(p['7']), vo2 = v ? Math.round((v * 35) / 65536) / 10 : undefined;
  return (messages.sessionMesgs ?? []).map((x) => {
    const debut = x.startTime instanceof Date ? x.startTime : null, t = num(x.totalTimerTime) ?? num(x.totalElapsedTime); if (!debut || !t) return null;
    const sp = `${x.sport ?? ''} ${x.subSport ?? ''}`.replace(/([A-Z])/g, '_$1').toLowerCase(), km = num(x.totalDistance), nom = typeof x.sportProfileName === 'string' ? x.sportProfileName : undefined;
    const sport: Sport = /hyrox/i.test(nom ?? '') ? 'hyrox' : /strength/.test(sp) ? 'musculation' : /cycling/.test(sp) && /indoor|spin/.test(sp) ? 'rpm' : sportGarmin(sp);
    return { id: `fichier|${debut.toISOString()}`, idExterne: debut.toISOString(), source: 'fichier' as const, debut: debut.toISOString(), min: Math.max(1, Math.round(t / 60)), sport, nom, kcal: num(x.totalCalories), km: km ? Math.round(km / 10) / 100 : undefined,
      fcMoy: num(x.avgHeartRate), fcMax: num(x.maxHeartRate), recup: rec && rec > 0 && rec <= 5760 ? Math.round(rec / 6) / 10 : undefined, vo2: vo2 && vo2 > 15 && vo2 < 90 ? vo2 : undefined };
  }).filter((x) => x != null);
}

/* ---------- Export complet du compte Garmin (demandé sur garmin.com) ---------- */
/** Format non documenté par Garmin : lecture tolérante, on ne garde que les champs reconnus et plausibles. */
export function lireExportGarmin(json: unknown): { sante: Partiel[]; mesures: Mesure[] } {
  const sante: Partiel[] = [], mesures: Mesure[] = []; const mn = (x: unknown) => { const v = num(x); return v ? Math.round(v / 60) : undefined; };
  const voir = (x: unknown, prof = 0) => {
    if (Array.isArray(x)) { x.forEach((y) => voir(y, prof + 1)); return; } if (!x || typeof x !== 'object' || prof > 4) return; const d = x as Msg & Record<string, any>;
    const brut = d.calendarDate ?? d.metaData?.calendarDate, date = typeof brut === 'string' ? brut.slice(0, 10) : typeof brut === 'number' ? new Date(brut).toISOString().slice(0, 10) : '';
    if (!estJour(date)) { Object.values(d).forEach((y) => { if (y && typeof y === 'object') voir(y, prof + 1); }); return; }
    const st = (d.allDayStress?.aggregatorList as Msg[] | undefined)?.find((a) => a.type === 'TOTAL'), bb = (t: string) => num((d.bodyBattery?.bodyBatteryStatList as Msg[] | undefined)?.find((a) => a.bodyBatteryStatType === t)?.statsValue);
    const m = num(d.moderateIntensityMinutes), v = num(d.vigorousIntensityMinutes), so = (num(d.deepSleepSeconds) ?? 0) + (num(d.lightSleepSeconds) ?? 0) + (num(d.remSleepSeconds) ?? 0), stress = num(st?.averageStressLevel);
    const p: Partiel = { date, pas: num(d.totalSteps), kcalActives: num(d.activeKilocalories), kcalRepos: num(d.bmrKilocalories), fcRepos: num(d.restingHeartRate) || undefined, fcMin: num(d.minHeartRate) || undefined, fcMax: num(d.maxHeartRate) || undefined, intensite: m != null || v != null ? (m ?? 0) + 2 * (v ?? 0) : undefined,
      stress: stress != null && stress >= 0 ? stress : undefined, bbMax: bb('HIGHEST'), bbMin: bb('LOWEST'), sommeil: so ? Math.round(so / 60) : undefined, profond: mn(d.deepSleepSeconds), leger: mn(d.lightSleepSeconds), paradoxal: mn(d.remSleepSeconds), eveil: mn(d.awakeSleepSeconds), scoreSommeil: num(d.sleepScores?.overallScore),
      vo2: num(d.vo2MaxValue), eauMl: num(d.valueInML) || undefined };
    if (Object.entries(p).some(([k, y]) => k !== 'date' && y != null)) sante.push(p);
    const g = num(d.weight?.weight); if (g && g > 25000 && g < 350000) mesures.push({ id: `fichier|${date}`, date, source: 'fichier', poids: Math.round(g / 10) / 100, gras: num(d.weight.bodyFat) });
  };
  voir(json); return { sante, mesures };
}

/* ---------- CSV des activités (Garmin Connect web, en français ou en anglais) ---------- */
export function lireCsv(t: string): string[][] {
  t = t.replace(/^\uFEFF/, ''); const p = t.slice(0, t.indexOf('\n') < 0 ? undefined : t.indexOf('\n')), sep = (p.match(/;/g)?.length ?? 0) > (p.match(/,/g)?.length ?? 0) ? ';' : ',';
  const out: string[][] = [[]]; let c = '', q = false;
  for (let i = 0; i < t.length; i++) { const x = t[i]; if (q) { if (x === '"') { if (t[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += x; } else if (x === '"') q = true; else if (x === sep) { out[out.length - 1].push(c); c = ''; } else if (x === '\n') { out[out.length - 1].push(c.replace(/\r$/, '')); c = ''; out.push([]); } else c += x; }
  out[out.length - 1].push(c); return out.filter((l) => l.some((x) => x.trim()));
}
export function lireActivitesCsv(t: string): Activite[] {
  const [tete, ...l] = lireCsv(t), h = (tete ?? []).map(norm), col = (...n: string[]) => h.findIndex((x) => n.includes(x));
  const c = { type: col('type d activite', 'activity type'), date: col('date'), titre: col('titre', 'title'), km: col('distance'), kcal: col('calories'), duree: col('duree', 'time', 'heure', 'temps'), fc: col('frequence cardiaque moyenne', 'fc moyenne', 'avg hr'), fx: col('frequence cardiaque maximale', 'fc maximale', 'fc max', 'max hr') };
  if (c.type < 0 || c.date < 0 || c.duree < 0) throw new Error('Colonnes non reconnues. Utilise « Exporter au format CSV » dans la liste des activités de Garmin Connect.');
  const n = (x?: string) => { if (!x) return undefined; const s = x.replace(/[\s\u00a0\u202f]/g, ''), v = parseFloat(/,\d{3}$/.test(s) && !s.includes('.') ? s.replace(',', '') : s.replace(',', '.')); return Number.isFinite(v) && v > 0 ? v : undefined; };
  return l.map((x) => {
    const d = new Date(x[c.date].replace(' ', 'T')), [s, m, hh] = x[c.duree].split(':').reverse().map((y) => parseFloat(y.replace(',', '.'))), min = ((hh || 0) * 3600 + (m || 0) * 60 + (s || 0)) / 60; if (Number.isNaN(+d) || !min) return null;
    const ty = norm(x[c.type]), titre = c.titre >= 0 ? x[c.titre] : undefined;
    const sport: Sport = /hyrox/i.test(titre ?? '') ? 'hyrox' : /\brpm\b/i.test(titre ?? '') ? 'rpm' : /course|run|tapis/.test(ty) ? 'course' : /marche|randonnee|walk|hik/.test(ty) ? 'marche' : /muscu|strength/.test(ty) ? 'musculation' : /interieur|indoor|spinning/.test(ty) && /velo|cycl/.test(ty) ? 'rpm' : 'autre';
    return { id: `fichier|${d.toISOString()}`, idExterne: d.toISOString(), source: 'fichier' as const, debut: d.toISOString(), min: Math.max(1, Math.round(min)), sport, nom: titre, kcal: n(x[c.kcal]), km: n(x[c.km]), fcMoy: n(x[c.fc]), fcMax: n(x[c.fx]) };
  }).filter((x) => x != null);
}

/* ---------- Export Apple Santé (export.zip), lu au fil de l'eau : il peut dépasser 1 Go ---------- */
const attr = (l: string, n: string) => { const m = l.match(new RegExp(` ${n}="([^"]*)"`)); return m?.[1].replace(/&amp;/g, '&').replace(/&quot;/g, '"'); };
const iso = (s = '') => s.replace(/^(\S+) (\S+) ([+-]\d{2})(\d{2})$/, '$1T$2$3:$4');
export class LecteurApple {
  private reste = ''; private cumul = new Map<string, Map<string, number>>(); private mesure = new Map<string, number[]>(); private som: Parameters<typeof sommeilDe>[0] = []; private act: Activite[] = []; private wk: Record<string, string> | null = null; private poids = new Map<string, Mesure>(); private gras = new Map<string, number>(); lignes = 0;
  constructor(private depuis: string) {}
  lire(t: string, fin = false) { this.reste += t; const i = fin ? this.reste.length : this.reste.lastIndexOf('>') + 1; for (const l of this.reste.slice(0, i).match(/<[^>]+>/g) ?? []) this.balise(l); this.reste = this.reste.slice(i); }
  private add(k: string, src: string, v: number) { if (!this.cumul.has(k)) this.cumul.set(k, new Map()); const m = this.cumul.get(k)!; m.set(src, (m.get(src) ?? 0) + v); }
  private balise(l: string) {
    if (l.startsWith('<Record ')) {
      const type = attr(l, 'type')?.replace(/^HK(Quantity|Category)TypeIdentifier/, ''), d = attr(l, 'startDate') ?? '', date = d.slice(0, 10); if (!type || plus(date, 1) < this.depuis || !estJour(date)) return;
      const src = attr(l, 'sourceName') ?? '?', u = attr(l, 'unit') ?? '', brut = attr(l, 'value') ?? '', v = parseFloat(brut); this.lignes++;
      if (type === 'SleepAnalysis') { const e = brut.replace('HKCategoryValueSleepAnalysis', ''); this.som.push({ startDate: iso(d), endDate: iso(attr(l, 'endDate')), sourceName: src, sleepState: e === 'InBed' ? 'inBed' : e === 'Awake' ? 'awake' : e === 'AsleepDeep' ? 'deep' : e === 'AsleepREM' ? 'rem' : e === 'AsleepCore' ? 'light' : 'asleep' }); return; }
      if (!Number.isFinite(v)) return; const kc = /^kJ$/i.test(u) ? v / 4.184 : v;
      if (type === 'StepCount') this.add(`${date}|pas`, src, v); else if (type === 'ActiveEnergyBurned') this.add(`${date}|kcalActives`, src, kc); else if (type === 'BasalEnergyBurned') this.add(`${date}|kcalRepos`, src, kc);
      else if (type === 'DietaryWater') this.add(`${date}|eauMl`, src, u === 'L' ? v * 1000 : /fl_oz/.test(u) ? v * 29.57 : v);
      else if (type === 'HeartRate') { const m = this.mesure.get(`${date}|fc`) ?? [0, 0, 999, 0]; this.mesure.set(`${date}|fc`, [m[0] + v, m[1] + 1, Math.min(m[2], v), Math.max(m[3], v)]); }
      else if (type === 'RestingHeartRate' || type === 'VO2Max' || type === 'HeartRateVariabilitySDNN') { const k = type === 'RestingHeartRate' ? `${date}|fcRepos` : type === 'VO2Max' ? `${date}|vo2` : `${nuit(iso(d))}|vfc`; const m = this.mesure.get(k) ?? [0, 0]; this.mesure.set(k, [m[0] + v, m[1] + 1]); }
      else if (type === 'BodyMass') { if (!this.poids.has(date)) this.poids.set(date, { id: `fichier|${date}`, date, source: 'fichier', poids: Math.round((u === 'lb' ? v * 0.45359 : v) * 100) / 100 }); } else if (type === 'BodyFatPercentage') this.gras.set(date, Math.round((v <= 1 ? v * 100 : v) * 10) / 10);
    } else if (l.startsWith('<Workout ')) {
      if ((attr(l, 'startDate') ?? '').slice(0, 10) < this.depuis) { this.wk = null; return; }
      const f = parseFloat(attr(l, 'duration') ?? '0') * (attr(l, 'durationUnit') === 'min' ? 60 : attr(l, 'durationUnit') === 'hr' ? 3600 : 1);
      this.wk = { t: (attr(l, 'workoutActivityType') ?? '').replace('HKWorkoutActivityType', ''), d: iso(attr(l, 'startDate')), f: iso(attr(l, 'endDate')), s: String(f), src: attr(l, 'sourceName') ?? '', k: attr(l, 'totalEnergyBurned') ?? '', m: '' }; if (l.endsWith('/>')) this.clore();
    } else if (this.wk && l.startsWith('<WorkoutStatistics ')) { const ty = attr(l, 'type') ?? '', v = parseFloat(attr(l, 'sum') ?? ''); if (v && /ActiveEnergy/.test(ty)) this.wk.k = String(/^kJ$/i.test(attr(l, 'unit') ?? '') ? v / 4.184 : v); if (v && /Distance/.test(ty)) this.wk.m = String(attr(l, 'unit') === 'mi' ? v * 1609 : attr(l, 'unit') === 'm' ? v : v * 1000); }
    else if (l === '</Workout>') this.clore();
  }
  private clore() { const w = this.wk; this.wk = null; if (!w) return; this.act.push({ ...activiteApple({ workoutType: (w.t.charAt(0).toLowerCase() + w.t.slice(1)) as never, duration: +w.s, startDate: w.d, endDate: w.f, sourceName: w.src, totalEnergyBurned: +w.k || undefined, totalDistance: +w.m || undefined }), id: `fichier|${w.d}`, source: 'fichier' }); }
  finir(): Recolte {
    this.lire('', true); const r = neuve(), j = new Map<string, Partiel>(), mettre = (date: string, o: Partial<SanteJour>) => { if (date >= this.depuis) j.set(date, { ...(j.get(date) ?? { date }), ...o }); };
    // iPhone et montre comptent les mêmes pas : on retient la source la plus complète du jour, jamais la somme.
    for (const [k, m] of this.cumul) { const [d, c] = k.split('|'); mettre(d, { [c]: Math.round(Math.max(...m.values())) }); }
    for (const [k, m] of this.mesure) { const [d, c] = k.split('|'), v = m[0] / m[1]; mettre(d, c === 'fc' ? { fcMoy: Math.round(v), fcMin: Math.round(m[2]), fcMax: Math.round(m[3]) } : { [c]: c === 'vo2' ? Math.round(v * 10) / 10 : Math.round(v) }); }
    for (const s of sommeilDe(this.som)) mettre(s.date, s);
    r.sante = [...j.values()]; r.activites = this.act; r.mesures = [...this.poids.values()].filter((m) => m.date >= this.depuis).map((m) => ({ ...m, gras: this.gras.get(m.date) })); return r;
  }
}

/** Parcourt une archive sans la charger entièrement ; `voulu` choisit les fichiers, `morceau` reçoit leur contenu. */
async function parcourir(f: Blob, voulu: (nom: string) => boolean, morceau: (nom: string, d: Uint8Array, fin: boolean) => void, avance?: (p: number) => void) {
  let erreur: Error | null = null; const z = new Unzip((x) => { if (!voulu(x.name)) return; x.ondata = (e, d, fin) => { if (e) erreur = e; else morceau(x.name, d, fin); }; x.start(); }); z.register(UnzipInflate);
  const l = f.stream().getReader(); let lu = 0;
  for (;;) { const { done, value } = await l.read(); if (erreur) throw erreur; if (done) { z.push(new Uint8Array(0), true); break; } lu += value.length; z.push(value); avance?.(lu / f.size); }
}
export async function importerFichier(f: File, avance?: (p: number) => void, profondeur = 400): Promise<Recolte & { type: string }> {
  const nom = f.name.toLowerCase(), depuis = plus(jour(), -profondeur), tete = new Uint8Array(await f.slice(0, 4).arrayBuffer()), zip = tete[0] === 0x50 && tete[1] === 0x4b;
  if (/\.fit$/.test(nom)) return { ...neuve(), activites: await lireFit(new Uint8Array(await f.arrayBuffer())), type: 'Activité FIT' };
  if (/\.csv$/.test(nom)) return { ...neuve(), activites: lireActivitesCsv(await f.text()), type: 'Activités Garmin (CSV)' };
  if (/\.xml$/.test(nom)) { const a = new LecteurApple(depuis), d = new TextDecoder(), l = f.stream().getReader(); let lu = 0; for (;;) { const { done, value } = await l.read(); if (done) break; lu += value.length; a.lire(d.decode(value, { stream: true })); avance?.(lu / f.size); } if (!a.lignes) throw new Error('Aucune donnée Apple Santé dans ce fichier.'); return { ...a.finir(), type: 'Export Apple Santé' }; }
  if (!zip) throw new Error('Format non reconnu. Formats acceptés : .fit, .zip, .csv, .xml.');
  const a = new LecteurApple(depuis), dec = new TextDecoder(), r = neuve(), json = new Map<string, Uint8Array[]>(), fits: Uint8Array[] = []; let vuG = false;
  await parcourir(f, (n) => /(^|\/)(export|exportation|exporter)\.xml$/i.test(n) || (/\.xml$/i.test(n) && !/cda|electro/i.test(n)) || /\.fit$/i.test(n) || (/DI_CONNECT/i.test(n) && /(UDSFile|sleepData|hydration|MetricsMaxMet|userBioMetrics)[^/]*\.json$/i.test(n)), (n, d, fin) => {
    if (/\.xml$/i.test(n)) a.lire(dec.decode(d, { stream: !fin }));
    else { const l = json.get(n) ?? []; l.push(d); json.set(n, l); if (fin) { json.delete(n); const t = new Uint8Array(l.reduce((s, x) => s + x.length, 0)); let p = 0; for (const x of l) { t.set(x, p); p += x.length; } if (/\.fit$/i.test(n)) { if (fits.length < 500) fits.push(t); } else { vuG = true; try { const e = lireExportGarmin(JSON.parse(new TextDecoder().decode(t))); r.sante.push(...e.sante.filter((s) => s.date >= depuis)); r.mesures.push(...e.mesures.filter((s) => s.date >= depuis)); } catch { r.erreurs.activites = 'Un fichier de l’archive est illisible.'; } } } }
  }, avance);
  for (const x of fits) try { r.activites.push(...await lireFit(x)); } catch { /* fichier FIT sans activité */ }
  if (a.lignes) return { ...a.finir(), type: 'Export Apple Santé' };
  if (!vuG && !r.activites.length) throw new Error('Aucune donnée reconnue dans cette archive.');
  return { ...r, type: vuG ? 'Export du compte Garmin' : 'Activité FIT' };
}

/* ---------- App Raccourcis : texte copié puis collé ---------- */
const CLES: Record<string, keyof SanteJour> = { pas: 'pas', 'kcal actives': 'kcalActives', 'calories actives': 'kcalActives', 'kcal repos': 'kcalRepos', 'calories repos': 'kcalRepos', fc: 'fcMoy', 'fc repos': 'fcRepos', vfc: 'vfc', sommeil: 'sommeil', vo2: 'vo2', eau: 'eauMl' };
const BORNES: Partial<Record<keyof SanteJour, [number, number]>> = { pas: [0, 150000], kcalActives: [0, 9000], kcalRepos: [300, 5000], fcMoy: [25, 220], fcRepos: [25, 130], vfc: [3, 300], sommeil: [10, 1200], vo2: [10, 95], eauMl: [50, 15000] };
/** Une ligne par donnée : « clé;date;valeur ». Dates AAAA-MM-JJ ou JJ/MM/AAAA. Toute ligne douteuse est signalée, jamais devinée. */
export function lireRaccourci(t: string): Recolte & { rejets: string[] } {
  const r = { ...neuve(), rejets: [] as string[] }, j = new Map<string, Partiel>();
  for (const brut of t.split(/\r?\n/)) {
    const l = brut.trim(); if (!l || /^nutri/i.test(l)) continue; const [k, d, v] = l.split(';').map((x) => x.trim()); const m = d?.match(/^(\d{2})\/(\d{2})\/(\d{4})/), date = m ? `${m[3]}-${m[2]}-${m[1]}` : (d ?? '').slice(0, 10), x = parseFloat((v ?? '').replace(/[\s\u00a0\u202f]/g, '').replace(',', '.')), c = norm(k);
    if (!estJour(date) || !Number.isFinite(x) || date > plus(jour(), 1)) { r.rejets.push(l); continue; }
    if (c === 'poids' && x > 25 && x < 350) { r.mesures.push({ id: `apple|${date}`, date, source: 'apple', poids: x }); continue; }
    const id = CLES[c], b = id && BORNES[id]; if (!id || !b || x < b[0] || x > b[1]) { r.rejets.push(l); continue; } j.set(date, { ...(j.get(date) ?? { date }), [id]: id === 'vo2' ? x : Math.round(x) });
  }
  r.sante = [...j.values()]; return r;
}
