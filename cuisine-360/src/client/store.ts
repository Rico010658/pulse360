'use client';
import { openDB, type IDBPDatabase } from 'idb';
import { useSyncExternalStore } from 'react';
import type { Appareil, Recette } from '../lib/types';
import { APPAREILS, CATEGORIES } from '../lib/types';
import type { Stock } from '../lib/frigo';
import type { Course } from '../lib/courses';
import type { Repas } from '../lib/menus';

export interface Prefs {
  appareils: string[]; adultes: number; enfants: number; sans: string[]; sansAllergenes: string[];
  yaourtiere: { nom: string; pots: number; ml: number }; voixAuto: boolean; appareilsPerso: Appareil[]; accueilVu: boolean;
}
export const PREFS_DEFAUT: Prefs = { appareils: APPAREILS.map((a) => a.id), adultes: 2, enfants: 2, sans: [], sansAllergenes: [], yaourtiere: { nom: 'Seb Multidélices Express YG661A00', pots: 12, ml: 125 }, voixAuto: false, appareilsPerso: [], accueilVu: false };

export interface Types {
  prefs: Partial<Prefs>; favori: { recette: string }; note: { recette: string; note?: number; commentaire?: string; testee?: boolean };
  dossier: { nom: string; recettes: string[] }; perso: { recette: Recette; de?: string }; stock: Omit<Stock, 'id'>; course: Omit<Course, 'id'>;
  repas: Omit<Repas, 'id'>; historique: { recette: string; titre: string; quand: number; portions: number }; vu: { recette: string; quand: number };
}
type T = keyof Types;
export interface Doc<K extends T = T> { id: string; type: K; donnees: Types[K]; maj: number; supprime: boolean }
export interface EtatServeur { sync: boolean; admin: boolean; ia: boolean; famille: boolean; estAdmin: boolean }

let db: IDBPDatabase | null = null;
const docs = new Map<string, Doc>(); const attente = new Set<string>();
let caches: Record<string, unknown> = {}, version = 0;
const etat = { pret: false, erreur: '', recettes: [] as Recette[], appareils: APPAREILS, categories: CATEGORIES, serveur: null as EtatServeur | null, sync: 'inactive' as 'inactive' | 'en cours' | 'ok' | 'hors ligne' | 'erreur', derniereSync: 0 };
const abonnes = new Set<() => void>();
const signaler = () => { version++; caches = {}; abonnes.forEach((f) => f()); };
const abonner = (f: () => void) => { abonnes.add(f); return () => { abonnes.delete(f); }; };
const memo = <V,>(cle: string, f: () => V): V => (caches[cle] ??= f()) as V;

export const useEtat = () => { useSyncExternalStore(abonner, () => version, () => 0); return etat; };
export const useDocs = <K extends T>(type: K): (Types[K] & { id: string })[] => { useSyncExternalStore(abonner, () => version, () => 0); return lire(type); };
export const lire = <K extends T>(type: K): (Types[K] & { id: string })[] => memo('t:' + type, () => [...docs.values()].filter((d) => d.type === type && !d.supprime).map((d) => ({ ...(d.donnees as Types[K]), id: d.id })));
export const usePrefs = (): Prefs => { useSyncExternalStore(abonner, () => version, () => 0); return lirePrefs(); };
export const lirePrefs = (): Prefs => memo('prefs', () => ({ ...PREFS_DEFAUT, ...(docs.get('prefs')?.donnees as Partial<Prefs>) }));
export const majPrefs = (p: Partial<Prefs>) => ecrire('prefs', 'prefs', { ...(docs.get('prefs')?.donnees as Partial<Prefs>), ...p });

/** Catalogue + recettes personnelles. */
export const toutes = (): Recette[] => memo('toutes', () => [...lire('perso').map((p) => p.recette), ...etat.recettes]);
export const useRecettes = () => { useSyncExternalStore(abonner, () => version, () => 0); return toutes(); };
export const parId = (id: string): Recette | undefined => memo('index', () => new Map(toutes().map((r) => [r.id, r]))).get(id);
export const tousAppareils = (): Appareil[] => memo('app', () => [...etat.appareils, ...lirePrefs().appareilsPerso]);
export const nomAppareil = (id: string) => { const a = tousAppareils().find((x) => x.id === id); return a?.court ?? id; };

export async function ecrire<K extends T>(type: K, id: string, donnees: Types[K]) { await ecrirePlusieurs(type, [{ id, ...donnees }]); }
export async function ecrirePlusieurs<K extends T>(type: K, l: (Types[K] & { id: string })[]) {
  if (!l.length) return;
  await poser(l.map(({ id, ...d }) => ({ id, type, donnees: d as unknown as Types[K], maj: suivant(id), supprime: false })));
}
export async function supprimer(...ids: string[]) { await poser(ids.flatMap((id) => { const d = docs.get(id); return d && !d.supprime ? [{ ...d, supprime: true, maj: suivant(id) }] : []; })); }
const suivant = (id: string) => Math.max(Date.now(), (docs.get(id)?.maj ?? 0) + 1);

async function poser(l: Doc[]) {
  if (!l.length) return;
  for (const d of l) { docs.set(d.id, d); attente.add(d.id); }
  signaler();
  try {
    const tx = db!.transaction(['docs', 'attente'], 'readwrite');
    for (const d of l) { tx.objectStore('docs').put(d); tx.objectStore('attente').put(d.maj, d.id); }
    await tx.done; etat.erreur = '';
  } catch { etat.erreur = 'Enregistrement impossible sur cet appareil : espace insuffisant ou navigation privée.'; signaler(); }
  programmer();
}

let minuterie: ReturnType<typeof setTimeout> | undefined;
const programmer = (ms = 1500) => { clearTimeout(minuterie); if (etat.serveur?.famille) minuterie = setTimeout(() => void synchroniser(), ms); };

let enCours: Promise<void> | null = null;
export const synchroniser = () => (enCours ??= faire().finally(() => { enCours = null; if (attente.size && etat.sync === 'ok') programmer(300); }));
async function faire() {
  if (!etat.serveur?.famille || !db) return;
  if (!navigator.onLine) { etat.sync = 'hors ligne'; signaler(); return; }
  etat.sync = 'en cours'; signaler();
  try {
    let depuis = ((await db.get('meta', 'rev')) as number) ?? 0, encore = true;
    while (encore) {
      const nb = attente.size;
      // Envois plafonnés à 2,5 Mo : les photos personnelles sont volumineuses.
      const envoi: Doc[] = []; let poids = 0;
      for (const i of attente) { const d = docs.get(i); if (!d) { attente.delete(i); continue; } const p = JSON.stringify(d).length; if (envoi.length && (poids + p > 2_500_000 || envoi.length >= 200)) break; envoi.push(d); poids += p; }
      const r = await appel<{ docs: Doc[]; rev: number; suite: boolean }>('/api/sync', { method: 'POST', body: JSON.stringify({ depuis, docs: envoi }) });
      const tx = db.transaction(['docs', 'attente', 'meta'], 'readwrite');
      for (const e of envoi) if (docs.get(e.id)?.maj === e.maj) { attente.delete(e.id); tx.objectStore('attente').delete(e.id); }
      for (const d of r.docs) { const l = docs.get(d.id); if (!l || d.maj > l.maj || (d.maj !== l.maj && !attente.has(d.id))) { docs.set(d.id, d); tx.objectStore('docs').put(d); } }
      tx.objectStore('meta').put(r.rev, 'rev'); await tx.done;
      depuis = r.rev; encore = r.suite || (attente.size > 0 && envoi.length < nb);
    }
    etat.sync = 'ok'; etat.derniereSync = Date.now();
  } catch (e) { etat.sync = navigator.onLine ? 'erreur' : 'hors ligne'; if (e instanceof ErreurReseau && e.statut === 401 && etat.serveur) etat.serveur = { ...etat.serveur, famille: false }; }
  signaler();
}

export class ErreurReseau extends Error { constructor(public statut: number, m: string) { super(m); } }
export async function appel<R>(url: string, o: RequestInit = {}): Promise<R> {
  let r: Response;
  try { r = await fetch(url, { ...o, headers: { ...(o.body ? { 'content-type': 'application/json' } : {}), ...o.headers } }); } catch { throw new ErreurReseau(0, 'Pas de connexion au serveur'); }
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new ErreurReseau(r.status, (j as { erreur?: string }).erreur ?? `Erreur ${r.status}`);
  return j as R;
}

export async function chargerServeur() { try { etat.serveur = await appel<EtatServeur>('/api/etat'); signaler(); await synchroniser(); } catch { /* hors ligne : l'application reste utilisable */ } }

interface Delta { recettes: Recette[]; retirees: string[]; appareils: Appareil[]; categories: typeof CATEGORIES }
async function composer() {
  const base = ((await db!.get('meta', 'base')) as Recette[] | undefined) ?? [], d = ((await db!.get('meta', 'delta')) as Delta | undefined);
  const m = new Map(base.map((r) => [r.id, r])); d?.retirees.forEach((i) => m.delete(i)); d?.recettes.forEach((r) => m.set(r.id, r));
  etat.recettes = [...m.values()]; etat.appareils = [...APPAREILS, ...(d?.appareils ?? [])]; etat.categories = [...CATEGORIES, ...(d?.categories ?? [])]; signaler();
}
/** Télécharge le catalogue si la version a changé, puis les ajouts du serveur. Tout reste consultable hors ligne. */
export async function actualiserCatalogue() {
  let change = false;
  try {
    const v = await appel<{ version: string }>('/data/version.json', { cache: 'no-cache' });
    if ((await db!.get('meta', 'version')) !== v.version) { const c = await appel<{ version: string; recettes: Recette[] }>(`/data/catalogue.json?v=${v.version}`); await db!.put('meta', c.recettes, 'base'); await db!.put('meta', c.version, 'version'); change = true; }
  } catch { /* on garde la version locale */ }
  try { const d = await appel<Delta>('/api/recettes', { cache: 'no-cache' }); if (JSON.stringify(d) !== JSON.stringify(await db!.get('meta', 'delta'))) { await db!.put('meta', d, 'delta'); change = true; } } catch { /* idem */ }
  if (change) await composer();
}

let demarrage: Promise<void> | null = null;
export const demarrer = () => (demarrage ??= (async () => {
  try {
    db = await openDB('cuisine360', 1, { upgrade(d) { d.createObjectStore('docs', { keyPath: 'id' }); d.createObjectStore('attente'); d.createObjectStore('meta'); } });
    for (const d of (await db.getAll('docs')) as Doc[]) docs.set(d.id, d);
    for (const k of await db.getAllKeys('attente')) attente.add(String(k));
    await composer();
  } catch { etat.erreur = 'Le stockage local est indisponible : quitte la navigation privée pour conserver tes données.'; }
  if (etat.recettes.length) { etat.pret = true; signaler(); }
  if (db) await actualiserCatalogue();
  etat.pret = true; signaler();
  void navigator.storage?.persist?.().catch(() => false);
  await chargerServeur();
  addEventListener('online', () => { void actualiserCatalogue(); void (etat.serveur ? synchroniser() : chargerServeur()); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { void synchroniser(); if (Date.now() - derniereActu > 36e5) { derniereActu = Date.now(); void actualiserCatalogue(); } } });
  setInterval(() => { if (document.visibilityState === 'visible') void synchroniser(); }, 60_000);
})());
let derniereActu = Date.now();

export const exporterDonnees = () => JSON.stringify({ format: 'cuisine360-personnel', version: 1, quand: new Date().toISOString(), docs: [...docs.values()].filter((d) => !d.supprime) }, null, 1);
const TYPES: T[] = ['prefs', 'favori', 'note', 'dossier', 'perso', 'stock', 'course', 'repas', 'historique', 'vu'];
export async function importerDonnees(t: string): Promise<number> {
  const j = JSON.parse(t) as { format?: string; docs?: Doc[] };
  if (j.format !== 'cuisine360-personnel' || !Array.isArray(j.docs)) throw new Error('Ce fichier n’est pas une sauvegarde Cuisine 360.');
  const ok = j.docs.filter((d) => d && typeof d.id === 'string' && TYPES.includes(d.type) && d.donnees && typeof d.donnees === 'object' && (d.type !== 'perso' || Array.isArray((d.donnees as Types['perso']).recette?.etapes)));
  await poser(ok.map((d) => ({ id: d.id, type: d.type, donnees: d.donnees, maj: suivant(d.id), supprime: false }))); return ok.length;
}
export const uid = () => crypto.randomUUID?.() ?? Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
