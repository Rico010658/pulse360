/**
 * Stockage local chiffré : chaque enregistrement est chiffré en AES-256-GCM avant d'entrer dans IndexedDB.
 * Sans code : la clé, non exportable, reste dans IndexedDB (protège d'une lecture brute du stockage, pas d'un iPhone déverrouillé).
 * Avec code : la clé est elle-même chiffrée par une clé dérivée du code (PBKDF2-SHA-256, 600 000 itérations) et n'est jamais écrite en clair.
 */
import { openDB, type IDBPDatabase } from 'idb';

const ITER = 600_000;
interface Enr { cle: string; iv: Uint8Array<ArrayBuffer>; d: ArrayBuffer }
interface Serrure { id: 'serrure'; cle?: CryptoKey; sel?: Uint8Array<ArrayBuffer>; iv?: Uint8Array<ArrayBuffer>; enveloppe?: ArrayBuffer }
const enc = new TextEncoder(), dec = new TextDecoder();
const alea = (n: number) => crypto.getRandomValues(new Uint8Array(n)) as Uint8Array<ArrayBuffer>;
const importer = (brut: BufferSource) => crypto.subtle.importKey('raw', brut, 'AES-GCM', false, ['encrypt', 'decrypt']);
async function deriver(code: string, sel: Uint8Array<ArrayBuffer>, iterations = ITER) {
  const k = await crypto.subtle.importKey('raw', enc.encode(code.normalize('NFKC')), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: sel, iterations }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

export class Coffre {
  private constructor(private db: IDBPDatabase, private cle: CryptoKey | null, public verrou: boolean) {}
  private file: Promise<unknown> = Promise.resolve();

  static async ouvrir(nom = 'nutri360'): Promise<Coffre> {
    const db = await openDB(nom, 1, { upgrade(d) { d.createObjectStore('enr', { keyPath: 'cle' }); d.createObjectStore('meta', { keyPath: 'id' }); } });
    let s = (await db.get('meta', 'serrure')) as Serrure | undefined;
    if (!s) {
      const cle = await importer(alea(32));
      // Deux onglets au premier lancement : le premier qui écrit gagne, l'autre reprend sa clé.
      const tx = db.transaction('meta', 'readwrite'); s = (await tx.store.get('serrure')) ?? { id: 'serrure', cle }; await tx.store.put(s); await tx.done;
    }
    return new Coffre(db, s!.cle ?? null, !s!.cle);
  }
  get ouvert() { return !!this.cle; }

  async deverrouiller(code: string): Promise<boolean> {
    const s = (await this.db.get('meta', 'serrure')) as Serrure;
    try { this.cle = await importer(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: s.iv! }, await deriver(code, s.sel!), s.enveloppe!)); return true; } catch { return false; }
  }
  private async chiffrer(cle: CryptoKey, id: string, v: unknown): Promise<Enr> {
    const iv = alea(12); return { cle: id, iv, d: await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(id) }, cle, enc.encode(JSON.stringify(v))) };
  }
  async lire(): Promise<{ donnees: [string, unknown][]; illisibles: number }> {
    const l = (await this.db.getAll('enr')) as Enr[]; let illisibles = 0;
    const r = await Promise.all(l.map(async (e) => { try { return [e.cle, JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: e.iv, additionalData: enc.encode(e.cle) }, this.cle!, e.d)))] as [string, unknown]; } catch { illisibles++; return null; } }));
    return { donnees: r.filter((x) => x != null), illisibles };
  }
  /** Les écritures sont sérialisées : la dernière valeur demandée est toujours la dernière écrite. */
  ecrire(ajouts: [string, unknown][], retraits: string[] = []): Promise<void> {
    const f = this.file.then(async () => {
      const e = await Promise.all(ajouts.map(([k, v]) => this.chiffrer(this.cle!, k, v)));
      const tx = this.db.transaction('enr', 'readwrite'); for (const x of e) tx.store.put(x); for (const k of retraits) tx.store.delete(k); await tx.done;
    });
    this.file = f.catch(() => undefined); return f;
  }
  /** Change la protection : nouvelle clé, tout est rechiffré dans une seule transaction. */
  definirCode(code: string | null, tout: [string, unknown][]): Promise<void> {
    const f = this.file.then(async () => {
      const brut = alea(32), cle = await importer(brut); let s: Serrure = { id: 'serrure', cle };
      if (code) { const sel = alea(16), iv = alea(12); s = { id: 'serrure', sel, iv, enveloppe: await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await deriver(code, sel), brut) }; }
      const e = await Promise.all(tout.map(([k, v]) => this.chiffrer(cle, k, v)));
      const tx = this.db.transaction(['enr', 'meta'], 'readwrite'); tx.objectStore('enr').clear(); for (const x of e) tx.objectStore('enr').put(x); tx.objectStore('meta').put(s); await tx.done;
      this.cle = cle; this.verrou = !!code; brut.fill(0);
    });
    this.file = f.catch(() => undefined); return f;
  }
  async effacer() { await this.file; const tx = this.db.transaction(['enr', 'meta'], 'readwrite'); tx.objectStore('enr').clear(); tx.objectStore('meta').clear(); await tx.done; }
  fermer() { this.db.close(); }
}

const b64 = (b: ArrayBuffer | Uint8Array) => { let s = ''; for (const o of new Uint8Array(b as ArrayBuffer)) s += String.fromCharCode(o); return btoa(s); };
const de64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)) as Uint8Array<ArrayBuffer>;
/** Sauvegarde protégée par mot de passe, relisible sur un autre appareil. */
export async function sceller(donnees: unknown, passe: string) {
  const sel = alea(16), iv = alea(12);
  return { format: 'nutri360-chiffre', v: 1, iterations: ITER, sel: b64(sel), iv: b64(iv), donnees: b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await deriver(passe, sel), enc.encode(JSON.stringify(donnees)))) };
}
export async function desceller(f: { iterations: number; sel: string; iv: string; donnees: string }, passe: string): Promise<unknown> {
  if (!(f.iterations >= 100_000 && f.iterations <= 5_000_000)) throw new Error('Sauvegarde non reconnue.');
  try { return JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: de64(f.iv) }, await deriver(passe, de64(f.sel), f.iterations), de64(f.donnees)))); } catch { throw new Error('Mot de passe incorrect ou fichier abîmé.'); }
}
