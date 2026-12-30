import { useSyncExternalStore } from 'react';
import type { Activite, Aliment, Course, Fringale, Jour, Mesure, Message, Prevu, Profil, RepasFavori, SanteJour, Source, Stock } from '../lib/types';
import type { Groupe } from '../lib/fusion';
import { Coffre } from './coffre';

export interface Reglages { id: 'app'; theme: 'auto' | 'clair' | 'sombre'; guide?: boolean; derniereSauvegarde?: string; cible?: { date: string; kcal: number; cle: string }; favoris: string[]; courbe?: boolean }
/** Réglages d'une liaison. Les clés d'accès sont chiffrées comme le reste et exclues des exports. */
export interface Liaison { id: 'garmin' | 'apple' | 'ia'; actif: boolean; mode?: 'relais' | 'natif' | 'direct'; url?: string; secret?: string; groupes?: Groupe[]; auto?: boolean; consentement?: string; partage?: { journal: boolean; sante: boolean; poids: boolean } }
export type EtatDonnee = 'recu' | 'vide' | 'indisponible' | 'erreur';
export interface Synchro { id: string; source: Source; date: string; ok: boolean; message: string; auto?: boolean; bilan: Partial<Record<Groupe, { etat: EtatDonnee; n?: number; note?: string }>>; fichier?: string }

export interface Collections {
  profil: Profil; reglages: Reglages; jours: Jour; mesures: Mesure; sante: SanteJour; activites: Activite; aliments: Aliment; repasFav: RepasFavori;
  planning: Prevu; stock: Stock; courses: Course; coach: Message; fringales: Fringale; liaisons: Liaison; synchro: Synchro;
}
export type Coll = keyof Collections;
export const COLLS: Coll[] = ['profil', 'reglages', 'jours', 'mesures', 'sante', 'activites', 'aliments', 'repasFav', 'planning', 'stock', 'courses', 'coach', 'fringales', 'liaisons', 'synchro'];

type Donnees = { [K in Coll]: Map<string, Collections[K]> };
const neuf = () => Object.fromEntries(COLLS.map((c) => [c, new Map()])) as unknown as Donnees;

class Store {
  d = neuf(); version = 0; illisibles = 0; erreur = ''; coffre!: Coffre;
  private abonnes = new Set<() => void>(); private canal = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('nutri360') : null;
  abonner = (f: () => void) => { this.abonnes.add(f); return () => { this.abonnes.delete(f); }; };
  private signaler() { this.version++; this.abonnes.forEach((f) => f()); }

  async charger(c: Coffre) {
    this.coffre = c; const { donnees, illisibles } = await c.lire(); this.d = neuf(); this.illisibles = illisibles;
    for (const [k, v] of donnees) { const i = k.indexOf('/'), coll = k.slice(0, i) as Coll; this.d[coll]?.set(k.slice(i + 1), v as never); }
    if (this.canal) this.canal.onmessage = () => { void this.charger(c); };
    this.signaler();
  }
  lister<K extends Coll>(c: K): Collections[K][] { return [...this.d[c].values()]; }
  lire<K extends Coll>(c: K, id: string): Collections[K] | undefined { return this.d[c].get(id); }

  modifier(f: (t: { mettre: <K extends Coll>(c: K, v: Collections[K]) => void; retirer: (c: Coll, id: string) => void }) => void): Promise<boolean> {
    const plus = new Map<string, unknown>(), moins = new Set<string>();
    f({
      // Une nouvelle Map par collection modifiée : les calculs mémorisés détectent le changement par référence.
      mettre: (c, v) => { this.d[c] = new Map(this.d[c]).set(v.id, v as never) as never; plus.set(`${c}/${v.id}`, v); moins.delete(`${c}/${v.id}`); },
      retirer: (c, id) => { const m = new Map(this.d[c] as Map<string, unknown>); m.delete(id); this.d[c] = m as never; plus.delete(`${c}/${id}`); moins.add(`${c}/${id}`); },
    });
    this.signaler();
    return this.coffre.ecrire([...plus], [...moins]).then(() => { this.canal?.postMessage(1); return true; }, (e) => { this.erreur = `Enregistrement impossible : ${e?.name === 'QuotaExceededError' ? 'espace insuffisant sur l’iPhone' : e?.message ?? e}. Exporte tes données depuis les réglages.`; this.signaler(); return false; });
  }
  mettre<K extends Coll>(c: K, v: Collections[K]) { return this.modifier((t) => t.mettre(c, v)); }
  retirer(c: Coll, id: string) { return this.modifier((t) => t.retirer(c, id)); }

  tout(): [string, unknown][] { return COLLS.flatMap((c) => [...(this.d[c] as Map<string, unknown>)].map(([id, v]) => [`${c}/${id}`, v] as [string, unknown])); }
  async definirCode(code: string | null) { await this.coffre.definirCode(code, this.tout()); this.signaler(); }

  /** Copie complète, sans aucune clé d'accès. */
  exporter() {
    const o: Record<string, unknown[]> = {};
    for (const c of COLLS) o[c] = this.lister(c).map((v) => { if (c !== 'liaisons') return v; const { secret: _s, ...r } = v as Liaison; return { ...r, actif: false }; });
    return { format: 'nutri360', v: 1, date: new Date().toISOString(), donnees: o };
  }
  /** Restaure une copie : fusionne par identifiant, ou remplace tout. Refuse un fichier étranger avant de toucher aux données. */
  importer(f: unknown, remplacer: boolean): number {
    const x = f as { format?: string; v?: number; donnees?: Record<string, { id?: string }[]> };
    if (x?.format !== 'nutri360' || x.v !== 1 || !x.donnees) throw new Error('Ce fichier n’est pas une sauvegarde NUTRI 360.');
    for (const c of COLLS) if (x.donnees[c] && (!Array.isArray(x.donnees[c]) || x.donnees[c].some((v) => typeof v?.id !== 'string'))) throw new Error(`Sauvegarde abîmée (rubrique ${c}).`);
    let n = 0;
    void this.modifier((t) => {
      if (remplacer) for (const c of COLLS) if (c !== 'liaisons') for (const id of this.d[c].keys()) t.retirer(c, id);
      for (const c of COLLS) for (const v of x.donnees![c] ?? []) { if (c === 'liaisons' && this.d.liaisons.has(v.id!)) continue; t.mettre(c, v as never); n++; }
    });
    return n;
  }
}
export const store = new Store();
/** Abonne le composant au store ; renvoie les collections. */
export function useDonnees() { useSyncExternalStore(store.abonner, () => store.version); return store.d; }
export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
