import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { zipSync, strToU8 } from 'fflate';
import { Encoder, Profile } from '@garmin/fitsdk';
import { ErreurSync, lireActivites, lirePoids, lireResumes, lireSommeil, lireVfc, lireVo2, recolter, transportDirect, type Reponse } from '../src/sync/garmin';
import { LecteurApple, importerFichier, lireActivitesCsv, lireFit, lireRaccourci } from '../src/sync/fichiers';
import { parSource, sommeilDe, sportApple } from '../src/sync/sante';
import { possible, synchroniser, recevoir } from '../src/sync/moteur';
import { Coffre, desceller, sceller } from '../src/client/coffre';
import { store } from '../src/client/store';
import { codeValide, lireProduit } from '../src/client/off';
import { lirePlats } from '../src/client/ia';
import relais from '../relais/worker.js';
import { TOUS } from '../src/lib/fusion';
import { jour, plus } from '../src/lib/dates';

const rep = (statut: number, corps: unknown = null): Reponse => ({ statut, json: async () => corps, octets: async () => new TextEncoder().encode(typeof corps === 'string' ? corps : JSON.stringify(corps)) });
const jwt = (exp: number) => `e30.${btoa(JSON.stringify({ exp }))}.x`;
afterEach(() => vi.unstubAllGlobals());

describe('lecture Garmin', () => {
  it('résumés quotidiens', () => { expect(lireResumes({ data: [{ calendarDate: '2026-06-01', movement: { steps: { value: 8123 } }, calories: { burnedTotal: 2900, burnedActive: 700 }, heartRate: { restingValue: 52, minValue: 47, maxValue: 160 }, intensityMinutes: { moderate: 20, vigorous: 15 }, stress: { avgLevel: 31 }, bodyBattery: { maxValue: 88, minValue: 20 } }, { calendarDate: 'x' }] })).toEqual([{ date: '2026-06-01', pas: 8123, kcalActives: 700, kcalRepos: 2200, fcMin: 47, fcMax: 160, fcRepos: 52, intensite: 50, stress: 31, bbMax: 88, bbMin: 20 }]); });
  it('stress négatif (donnée absente chez Garmin) ignoré', () => { expect(lireResumes({ data: [{ calendarDate: '2026-06-01', stress: { avgLevel: -1 } }] })[0].stress).toBeUndefined(); });
  it('sommeil, VFC, VO₂, poids', () => {
    expect(lireSommeil([{ calendarDate: '2026-06-01', sleepTimeSeconds: 25200, deepSleepSeconds: 3600, sleepScores: { overall: { value: 81 } } }])[0]).toMatchObject({ sommeil: 420, profond: 60, scoreSommeil: 81 }); expect(lireVfc({ hrvSummaries: [{ calendarDate: '2026-06-01', lastNightAvg: 48 }] })[0].vfc).toBe(48);
    expect(lireVo2([{ generic: { calendarDate: '2026-06-01', vo2MaxPreciseValue: 44.3 } }])[0].vo2).toBe(44.3); expect(lirePoids({ dailyWeightSummaries: [{ summaryDate: '2026-06-01', latestWeight: { weight: 99870, bodyFat: 27.4, muscleMass: 38000 } }] })[0]).toMatchObject({ poids: 99.87, gras: 27.4, muscle: 38 });
  });
  it('activités : heure UTC, sport, distances', () => { const a = lireActivites([{ activityId: 7, activityName: 'Hyrox du samedi', activityType: { typeKey: 'indoor_cardio' }, startTimeGMT: '2026-06-01 08:00:00', duration: 3600.4, distance: 5012, calories: 640.2, averageHR: 151 }, { activityId: 8, activityType: { typeKey: 'treadmill_running' }, startTimeGMT: '2026-06-02T08:00:00.0', duration: 1200 }]); expect(a[0]).toMatchObject({ id: 'garmin|7', sport: 'hyrox', debut: '2026-06-01T08:00:00.000Z', min: 60, km: 5.01, kcal: 640 }); expect(a[1].sport).toBe('course'); });
  it('n’interroge que les données choisies et découpe les périodes', async () => { const c: string[] = []; const r = await recolter(async (x) => { c.push(x); return rep(204); }, '2026-01-01', '2026-03-31', ['sommeil']); expect(c).toEqual(['01-01&endDate=2026-01-31', '02-01&endDate=2026-03-03', '03-04&endDate=2026-03-31'].map((x) => `/sleep-service/sleep/dailySleepSummariesByDate?startDate=2026-${x}`)); expect(r.interrogees).toEqual(['sommeil']); });
  it('une route en panne est signalée, une clé refusée arrête tout', async () => { const r = await recolter(async (x) => (x.includes('hrv') ? rep(500) : rep(200, [])), '2026-06-01', '2026-06-02', ['vfc', 'sommeil']); expect(r.erreurs).toEqual({ vfc: 'Garmin répond avec une erreur 500.' }); await expect(recolter(async () => rep(401), '2026-06-01', '2026-06-02', ['pas'])).rejects.toBeInstanceOf(ErreurSync); });
  it('jeton d’accès échangé une seule fois', async () => { const v: string[] = []; const t = transportDirect('ma-cle', async (o) => { v.push(`${o.method} ${o.headers.Authorization}`); return o.method === 'POST' ? rep(200, jwt(Date.now() / 1000 + 86400)) : rep(200, {}); }); await t('/a'); await t('/b'); expect(v.filter((x) => x.startsWith('POST'))).toEqual(['POST ApiKey ma-cle']); expect(v.filter((x) => x.startsWith('GET Bearer'))).toHaveLength(2); });
});

describe('fichiers', () => {
  it('FIT réel encodé par le SDK Garmin', async () => {
    const e = new Encoder(); e.onMesg(Profile.MesgNum.FILE_ID, { type: 'activity', manufacturer: 'garmin', timeCreated: new Date('2026-06-01T08:00:00Z') } as never); e.onMesg(Profile.MesgNum.SESSION, { timestamp: new Date('2026-06-01T09:00:00Z'), startTime: new Date('2026-06-01T08:00:00Z'), sport: 'running', subSport: 'treadmill', totalTimerTime: 2700, totalElapsedTime: 3600, totalDistance: 7500, totalCalories: 610, avgHeartRate: 148, maxHeartRate: 172 } as never);
    const f = e.close(), a = await lireFit(f); expect(a[0]).toMatchObject({ sport: 'course', min: 45, km: 7.5, kcal: 610, fcMoy: 148, fcMax: 172, debut: '2026-06-01T08:00:00.000Z' }); expect(a[0].recup).toBeUndefined(); expect((await lireFit(zipSync({ 'x.fit': f })))[0].km).toBe(7.5); await expect(lireFit(new Uint8Array(40))).rejects.toThrow();
  });
  it('CSV Garmin français', () => { const a = lireActivitesCsv('Type d\'activité,Date,Favori,Titre,Distance,Calories,Durée,Fréquence cardiaque moyenne\nCourse à pied,2026-06-01 08:00:00,false,"Orléans, bords de Loire","8,02","1,012",00:47:30,151\n'); expect(a[0]).toMatchObject({ sport: 'course', km: 8.02, kcal: 1012, min: 48, fcMoy: 151 }); expect(() => lireActivitesCsv('a,b\n1,2')).toThrow(/Colonnes/); });
  it('export Apple : pas non sommés entre appareils, nuit, kJ, lb', () => {
    const l = new LecteurApple('2026-05-01'), R = (t: string, src: string, d: string, v: string, u = '', f = d) => `<Record type="${t}" sourceName="${src}" unit="${u}" startDate="${d} +0200" endDate="${f} +0200" value="${v}"/>`, Q = 'HKQuantityTypeIdentifier';
    const x = '<HealthData>' + R(Q + 'StepCount', 'iPhone', '2026-06-01 10:00:00', '4000') + R(Q + 'StepCount', 'Connect', '2026-06-01 10:00:00', '6000') + R(Q + 'StepCount', 'Connect', '2026-06-01 12:00:00', '1000') + R(Q + 'ActiveEnergyBurned', 'Connect', '2026-06-01 10:00:00', '418.4', 'kJ') + R(Q + 'BodyMass', 'Balance', '2026-06-01 07:00:00', '220', 'lb') + R(Q + 'StepCount', 'iPhone', '2020-01-01 10:00:00', '9') + R('HKCategoryTypeIdentifierSleepAnalysis', 'Connect', '2026-06-01 23:30:00', 'HKCategoryValueSleepAnalysisAsleepCore', '', '2026-06-02 06:30:00')
      + '<Workout workoutActivityType="HKWorkoutActivityTypeRunning" duration="40" durationUnit="min" sourceName="Connect" startDate="2026-06-01 18:00:00 +0200" endDate="2026-06-01 18:40:00 +0200"><WorkoutStatistics type="HKQuantityTypeIdentifierDistanceWalkingRunning" sum="6.5" unit="km"/></Workout></HealthData>';
    for (let i = 0; i < x.length; i += 37) l.lire(x.slice(i, i + 37)); const r = l.finir(), j = (d: string) => r.sante.find((s) => s.date === d); expect(j('2026-06-01')).toMatchObject({ pas: 7000, kcalActives: 100 }); expect(j('2026-06-02')).toMatchObject({ sommeil: 420, leger: 420 }); expect(j('2020-01-01')).toBeUndefined(); expect(r.mesures[0].poids).toBeCloseTo(99.79); expect(r.activites[0]).toMatchObject({ sport: 'course', km: 6.5, min: 40 });
  });
  it('archives ZIP : Apple et export de compte Garmin', async () => {
    const d = plus(jour(), -3), z = zipSync({ 'apple_health_export/export.xml': strToU8(`<HealthData><Record type="HKQuantityTypeIdentifierStepCount" sourceName="i" startDate="${d} 10:00:00 +0000" endDate="${d} 10:01:00 +0000" value="1234"/></HealthData>`), 'apple_health_export/export_cda.xml': strToU8('<x/>') }); const r = await importerFichier(new File([z as BlobPart], 'export.zip')); expect(r.type).toBe('Export Apple Santé'); expect(r.sante[0].pas).toBe(1234);
    const g = zipSync({ 'DI_CONNECT/DI-Connect-Aggregator/UDSFile_1.json': strToU8(JSON.stringify([{ calendarDate: d, totalSteps: 9000, activeKilocalories: 500, restingHeartRate: 51, allDayStress: { aggregatorList: [{ type: 'TOTAL', averageStressLevel: 28 }] }, bodyBattery: { bodyBatteryStatList: [{ bodyBatteryStatType: 'HIGHEST', statsValue: 80 }] } }])) }); expect((await importerFichier(new File([g as BlobPart], 'g.zip'))).sante[0]).toMatchObject({ pas: 9000, stress: 28, bbMax: 80, fcRepos: 51 });
    await expect(importerFichier(new File([zipSync({ 'a.txt': strToU8('x') }) as BlobPart], 'a.zip'))).rejects.toThrow(/Aucune donnée/); await expect(importerFichier(new File(['x'], 'a.pdf'))).rejects.toThrow(/Format/);
  });
  it('Raccourcis : lignes valides lues, douteuses signalées', () => { const d = jour(), r = lireRaccourci(`NUTRI360\npas;${d};8 432\npoids;${d};99,4\nsommeil;${d};415\npas;hier;10\nstress;${d};20\nfc repos;${d};999`); expect(r.sante[0]).toMatchObject({ pas: 8432, sommeil: 415 }); expect(r.mesures[0].poids).toBe(99.4); expect(r.rejets).toHaveLength(3); });
});
describe('Apple Santé', () => {
  it('source la plus complète, phases, sports', () => { const s = (a: string, b: string, e: string, src: string) => ({ startDate: `2026-06-01T${a}:00`, endDate: `2026-06-01T${b}:00`, sleepState: e as never, sourceId: src }); expect(sommeilDe([s('00:00', '06:00', 'light', 'g'), s('06:00', '06:20', 'awake', 'g'), s('00:00', '05:00', 'asleep', 'i'), s('00:00', '08:00', 'inBed', 'i')])).toEqual([{ date: '2026-06-01', sommeil: 360, profond: undefined, paradoxal: undefined, leger: 360, eveil: 20 }]); expect(parSource([], () => '', () => 0).size).toBe(0); expect(sportApple('traditionalStrengthTraining')).toBe('musculation'); expect(sportApple('running')).toBe('course'); });
  it('données impossibles annoncées comme telles', () => { expect(['stress', 'bodyBattery', 'recup', 'intensite'].some((g) => possible(g as never, 'apple'))).toBe(false); expect(TOUS.every((g) => possible(g, 'garmin'))).toBe(true); });
});
describe('coffre', () => {
  it('aucune donnée lisible dans IndexedDB, code exigé, export sans clé', async () => {
    const c = await Coffre.ouvrir('t1'); await store.charger(c); await store.mettre('mesures', { id: 'a', date: '2026-06-01', poids: 99, source: 'manuel' }); await store.mettre('liaisons', { id: 'garmin', actif: true, secret: 'SECRET-123' });
    const brut = await new Promise<unknown[]>((ok) => { const r = indexedDB.open('t1'); r.onsuccess = () => { const q = r.result.transaction('enr').objectStore('enr').getAll(); q.onsuccess = () => { r.result.close(); ok(q.result); }; }; }); const vu = brut.map((x) => new TextDecoder().decode((x as { d: ArrayBuffer }).d)).join(); expect(brut).toHaveLength(2); expect(vu).not.toMatch(/poids|SECRET/);
    await store.definirCode('2468'); c.fermer(); const d = await Coffre.ouvrir('t1'); expect(d.ouvert).toBe(false); expect(await d.deverrouiller('0000')).toBe(false); expect(await d.deverrouiller('2468')).toBe(true); expect((await d.lire()).donnees).toHaveLength(2); await store.charger(d);
    const x = JSON.stringify(store.exporter()); expect(x).toContain('99'); expect(x).not.toContain('SECRET'); await expect(async () => store.importer({ format: 'autre' }, false)).rejects.toThrow(); expect(store.importer({ format: 'nutri360', v: 1, donnees: { mesures: [{ id: 'b', date: '2026-06-02', poids: 98 }] } }, false)).toBe(1); expect(store.lister('mesures')).toHaveLength(2); store.importer({ format: 'nutri360', v: 1, donnees: { mesures: [{ id: 'z' }] } }, true); expect(store.lister('mesures')).toHaveLength(1); expect(store.lire('liaisons', 'garmin')?.secret).toBe('SECRET-123');
  }, 20000);
  it('sauvegarde protégée', async () => { const s = await sceller({ a: 1 }, 'phrase'); expect(await desceller(s, 'phrase')).toEqual({ a: 1 }); await expect(desceller(s, 'autre')).rejects.toThrow(/incorrect/); }, 20000);
});
describe('synchronisation honnête', () => {
  it('ni sans consentement, ni sans accès, ni en cas d’échec', async () => {
    await store.charger(await Coffre.ouvrir('t2')); expect(await synchroniser('garmin')).toBeNull(); await store.mettre('liaisons', { id: 'garmin', actif: true, secret: 'x', url: 'https://r.test' }); expect(await synchroniser('garmin')).toBeNull();
    await store.mettre('liaisons', { id: 'apple', actif: true, consentement: '2026' }); expect(await synchroniser('apple')).toMatchObject({ ok: false, message: expect.stringMatching(/application iOS/) }); expect(store.lister('sante')).toHaveLength(0);
    await store.mettre('liaisons', { id: 'garmin', actif: true, secret: 'x', url: 'https://r.test', consentement: '2026', groupes: ['pas', 'recup'] }); vi.stubGlobal('fetch', async () => { throw new TypeError('x'); }); expect(await synchroniser('garmin')).toMatchObject({ ok: false, message: expect.stringMatching(/introuvable/) });
    vi.stubGlobal('location', { origin: 'https://site.test' }); vi.stubGlobal('fetch', async (_: string, o?: RequestInit) => { if (o?.mode === 'no-cors') return new Response(); throw new TypeError('x'); }); expect(await synchroniser('garmin')).toMatchObject({ ok: false, message: expect.stringMatching(/ORIGINE doit valoir exactement https:\/\/site\.test,/) });
    vi.stubGlobal('fetch', async (u: string) => (u.includes('dailysummaries') ? Response.json({ data: [{ calendarDate: jour(), movement: { steps: { value: 5000 } }, stress: { avgLevel: 40 } }] }) : Response.json([]))); const s = (await synchroniser('garmin'))!; expect(s.ok).toBe(true); expect(s.bilan.pas).toMatchObject({ etat: 'recu', n: 1 }); expect(s.bilan.recup!.etat).toBe('vide'); expect(store.lister('sante')).toHaveLength(1); expect(store.lister('sante')[0].stress).toBeUndefined(); await synchroniser('garmin'); expect(store.lister('sante')).toHaveLength(1);
    expect(recevoir({ sante: [], mesures: [], activites: [], erreurs: {}, interrogees: [] }, 'fichier', 'x').ok).toBe(false);
  });
});
describe('relais personnel', () => {
  const env = { GARMIN_API_KEY: 'k', JETON: 'j'.repeat(32), ORIGINE: 'https://a.github.io' }, rq = (c: string, o: Record<string, string> = {}, m = 'GET') => new Request('https://r.test' + c, { method: m, headers: { Origin: env.ORIGINE, Authorization: `Bearer ${env.JETON}`, ...o } }), ch = '/hrv-service/hrv/daily/2026-06-01/2026-06-02';
  it('refuse origine, jeton, méthode et chemin non prévus', async () => { const f = vi.fn(); vi.stubGlobal('fetch', f); expect((await relais.fetch(rq(ch, { Origin: 'https://b' }), env)).status).toBe(403); expect((await relais.fetch(rq(ch, { Authorization: 'Bearer z' }), env)).status).toBe(401); expect((await relais.fetch(rq(ch, {}, 'POST'), env)).status).toBe(405); expect((await relais.fetch(rq('/userprofile-service/x'), env)).status).toBe(404); expect((await relais.fetch(rq(ch), { ...env, JETON: 'court' })).status).toBe(500); expect(f).not.toHaveBeenCalled(); });
  it('transmet, sans jamais renvoyer la clé', async () => { vi.stubGlobal('fetch', async (u: string) => (u.includes('api-key/token') ? new Response(jwt(Date.now() / 1000 + 86400)) : Response.json({ ok: 1 }))); const r = await relais.fetch(rq(ch), env); expect(r.status).toBe(200); expect(r.headers.get('access-control-allow-origin')).toBe(env.ORIGINE); expect(await r.text()).toBe('{"ok":1}'); });
});
describe('produits et photo', () => {
  it('codes-barres', () => { expect(codeValide('3017620422003')).toBe(true); expect(codeValide('3017620422004')).toBe(false); expect(codeValide('96385074')).toBe(true); });
  it('valeur manquante signalée, jamais confondue avec zéro', () => { const p = lireProduit({ code: '3017620422003', product_name: 'Test', nutriments: { 'energy-kj_100g': 418.4, proteins_100g: 5, carbohydrates_100g: 10, fat_100g: 4 } })!; expect(p.kcal).toBe(100); expect(p.incomplet).toEqual(['fibres']); expect(lireProduit({ code: '3017620422003', product_name: 'X', nutriments: {} })!.incomplet).toHaveLength(5); });
  it('photo : énergie recalculée, valeurs bornées', () => { expect(lirePlats({ remarque: '', aliments: [{ nom: 'Riz', grammes: 200, proteines_100g: 2.5, glucides_100g: 28, lipides_100g: 0.3, fibres_100g: 0.4, confiance: 'moyenne' }, { nom: 'x', grammes: -4, proteines_100g: 0, glucides_100g: 0, lipides_100g: 0, fibres_100g: 0, confiance: 'basse' }] })).toEqual([expect.objectContaining({ g: 200, kcal: 126 })]); });
});
