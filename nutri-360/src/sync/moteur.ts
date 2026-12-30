/** Orchestration : choix du canal, consentement, filtrage, enregistrement, compte rendu honnête donnée par donnée. */
import { store, uid, type EtatDonnee, type Liaison, type Synchro } from '../client/store';
import { GROUPES, METRIQUES, TOUS, filtrer, vide, type Groupe } from '../lib/fusion';
import type { SanteJour, Source } from '../lib/types';
import { jour, plus } from '../lib/dates';
import { ErreurSync, fichierActivite, recolter, transportDirect, transportRelais, type Recolte, type Requete, type Transport } from './garmin';
import { TYPES, demanderAcces, natif, recolterApple } from './sante';

/** Disponibilité réelle selon les API officielles. */
export const DISPO: Record<Groupe, { garmin: true | string; apple: true | string }> = {
  pas: { garmin: true, apple: true }, calories: { garmin: true, apple: true }, fc: { garmin: true, apple: true }, fcRepos: { garmin: true, apple: true },
  vfc: { garmin: true, apple: 'Lisible, mais Garmin ne recopie pas sa VFC dans Apple Santé : il faut une Apple Watch ou un autre capteur.' },
  sommeil: { garmin: true, apple: 'Durée et phases. Le score de sommeil Garmin n’existe pas dans Apple Santé.' }, poids: { garmin: 'Poids saisi dans Garmin Connect ; composition corporelle seulement avec une balance compatible.', apple: 'Poids et masse grasse.' },
  stress: { garmin: true, apple: '✗Donnée propre à Garmin, absente d’Apple Santé.' }, bodyBattery: { garmin: true, apple: '✗Donnée propre à Garmin, absente d’Apple Santé.' },
  vo2: { garmin: 'Après une course ou une marche rapide avec GPS.', apple: 'Uniquement si une source l’écrit dans Apple Santé.' }, activites: { garmin: true, apple: true }, intensite: { garmin: true, apple: '✗Donnée propre à Garmin, absente d’Apple Santé.' },
  recup: { garmin: 'Lu dans le fichier FIT de chaque activité : champ non documenté par Garmin, sans garantie.', apple: '✗Donnée propre à Garmin, absente d’Apple Santé.' }, hydratation: { garmin: 'Seulement si tu la saisis dans Garmin Connect.', apple: 'Seulement si une app l’enregistre.' },
};
export const possible = (g: Groupe, s: 'garmin' | 'apple') => !String(DISPO[g][s]).startsWith('✗');

function compte(r: Recolte, g: Groupe): number {
  if (g === 'poids') return r.mesures.length; if (g === 'activites') return r.activites.length; if (g === 'recup') return r.activites.filter((a) => a.recup).length;
  const ids = METRIQUES.filter((m) => m.groupe === g).map((m) => m.id); return new Set(r.sante.filter((s) => ids.some((i) => s[i] != null)).map((s) => s.date)).size;
}
/** Enregistre une récolte. Même source et même jour : le nouveau relevé complète l'ancien ; identifiants stables, donc aucun doublon. */
export function enregistrer(r: Recolte, source: Source, groupes: Groupe[]) {
  const maj = new Date().toISOString(), j = new Map<string, SanteJour>(); let n = 0;
  for (const s of r.sante) { const id = `${source}|${s.date}`, a = j.get(id) ?? store.lire('sante', id) ?? { id, date: s.date, source, maj }; j.set(id, { ...a, ...Object.fromEntries(Object.entries(s).filter(([, v]) => v != null)), id, source, maj } as SanteJour); }
  if (groupes.includes('recup') || groupes.includes('vo2')) for (const a of r.activites) { const date = jour(new Date(a.debut)), id = `${source}|${date}`; if (!a.recup && !a.vo2) continue; const s = j.get(id) ?? store.lire('sante', id) ?? { id, date, source, maj }; j.set(id, { ...s, maj, ...(a.recup ? { recup: a.recup } : {}), ...(a.vo2 && !s.vo2 ? { vo2: a.vo2 } : {}) }); }
  void store.modifier((t) => {
    for (const s of j.values()) { const f = filtrer(s, groupes); if (!vide(f)) { t.mettre('sante', f); n++; } }
    if (groupes.includes('poids')) for (const m of r.mesures) { t.mettre('mesures', m); n++; }
    if (groupes.includes('activites')) for (const a of r.activites) { const v = store.lire('activites', a.id); t.mettre('activites', { ...v, ...Object.fromEntries(Object.entries(a).filter(([, x]) => x != null)) } as typeof a); n++; }
  });
  return n;
}
export function journaliser(s: Omit<Synchro, 'id' | 'date'>) {
  const x: Synchro = { ...s, id: uid(), date: new Date().toISOString() };
  void store.modifier((t) => { t.mettre('synchro', x); for (const v of store.lister('synchro').sort((a, b) => b.date.localeCompare(a.date)).slice(40)) t.retirer('synchro', v.id); }); return x;
}
export const derniere = (source: Source, ok = true) => store.lister('synchro').filter((s) => s.source === source && (!ok || s.ok)).sort((a, b) => b.date.localeCompare(a.date))[0] as Synchro | undefined;

const requeteNative: Requete = async ({ url, method, headers }) => {
  const { CapacitorHttp } = await import('@capacitor/core'); const bin = !/json/.test(headers.Accept);
  try { const r = await CapacitorHttp.request({ url, method, headers, responseType: bin ? 'arraybuffer' : 'json', connectTimeout: 20000, readTimeout: 30000 }); return { statut: r.status, json: async () => (typeof r.data === 'string' ? JSON.parse(r.data) : r.data), octets: async () => Uint8Array.from(atob(String(r.data)), (c) => c.charCodeAt(0)) }; }
  catch { throw new ErreurSync('Garmin est injoignable. Vérifie la connexion.', 'reseau'); }
};
let direct: { cle: string; t: Transport } | null = null;
function transport(l: Liaison): Transport {
  if (!l.secret) throw new ErreurSync('Liaison Garmin non configurée.', 'cle');
  if (natif()) { if (direct?.cle !== l.secret) direct = { cle: l.secret, t: transportDirect(l.secret, requeteNative) }; return direct.t; }
  if (!l.url) throw new ErreurSync('Adresse du relais manquante.', 'cle'); return transportRelais(l.url, l.secret);
}
const occupe = new Set<string>();
/** Synchronise une liaison active. Ne renvoie un succès que si la source a réellement répondu. */
export async function synchroniser(source: 'garmin' | 'apple', auto = false): Promise<Synchro | null> {
  const l = store.lire('liaisons', source); if (!l?.actif || !l.consentement || occupe.has(source)) return null;
  occupe.add(source); const g = (l.groupes ?? TOUS).filter((x) => possible(x, source)), av = derniere(source), auj = jour();
  // Première fois : 90 jours. Ensuite, 3 jours de recouvrement, car une montre synchronisée tard complète les jours passés.
  const de = av ? [plus(av.date.slice(0, 10), -3), plus(auj, -365)].sort().pop()! : plus(auj, -89);
  try {
    let r: Recolte;
    if (source === 'apple') { if (!natif()) throw new ErreurSync('Apple Santé n’est accessible que depuis l’application iOS, pas depuis Safari.', 'absent'); await demanderAcces(g); r = await recolterApple(de, auj, g); }
    else {
      const t = transport(l); r = await recolter(t, de, auj, g);
      if (g.includes('recup')) {
        const { lireFit } = await import('./fichiers'); r.interrogees.push('recup');
        const liste = r.activites.length ? r.activites : [];
        for (const a of liste.filter((x) => !store.lire('activites', x.id)?.recup).sort((x, y) => y.debut.localeCompare(x.debut)).slice(0, 4)) try { const f = await fichierActivite(t, a.idExterne!), d = f && (await lireFit(f))[0]; if (d) { a.recup = d.recup; a.vo2 = d.vo2; } } catch { /* fichier absent : la donnée reste marquée « vide » */ }
      }
    }
    enregistrer(r, source, g);
    const bilan: Synchro['bilan'] = {}; for (const x of TOUS) { const n = compte(r, x); const etat: EtatDonnee = !g.includes(x) ? 'indisponible' : r.erreurs[x] ? 'erreur' : n ? 'recu' : 'vide'; if (g.includes(x) || !possible(x, source)) bilan[x] = { etat, n, note: r.erreurs[x] }; }
    const recus = Object.values(bilan).filter((b) => b!.etat === 'recu').length, errs = Object.keys(r.erreurs).length, tout = errs > 0 && errs >= r.interrogees.length;
    return journaliser({ source, auto, ok: !tout, bilan, message: tout ? 'Aucune donnée n’a pu être lue.' : recus ? `${recus} type${recus > 1 ? 's' : ''} de données reçu${recus > 1 ? 's' : ''}${errs ? `, ${errs} en erreur` : ''}.` : source === 'apple' ? 'Aucune donnée reçue. iOS ne précise pas si l’accès est refusé ou si les données manquent : vérifie Réglages > Santé > Accès aux données.' : 'Connexion réussie, mais aucune donnée sur la période.' });
  } catch (e) { return journaliser({ source, auto, ok: false, bilan: {}, message: e instanceof Error ? e.message : 'Échec de la synchronisation.' }); } finally { occupe.delete(source); }
}
/** À l'ouverture et au retour au premier plan : au plus une fois par heure et par source, échecs compris. */
export async function synchroAuto() {
  for (const s of ['garmin', 'apple'] as const) { const l = store.lire('liaisons', s); if (!l?.actif || l.auto === false || (s === 'apple' && !natif()) || navigator.onLine === false && s === 'garmin') continue; const d = derniere(s, false); if (!d || Date.now() - +new Date(d.date) > 36e5) await synchroniser(s, true); }
}
export function recevoir(r: Recolte, source: Source, fichier: string, groupes = TOUS): Synchro {
  const n = enregistrer(r, source, groupes), bilan: Synchro['bilan'] = {}; for (const g of TOUS) { const c = compte(r, g); if (c) bilan[g] = { etat: 'recu', n: c }; }
  return journaliser({ source, ok: n > 0, fichier, bilan, message: n ? Object.keys(bilan).map((g) => GROUPES[g as Groupe].toLowerCase()).join(', ') : 'Aucune donnée exploitable.' });
}
export { TYPES };
