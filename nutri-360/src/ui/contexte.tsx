import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { store, uid, useDonnees, type Reglages } from '../client/store';
import { calculer, type Etat } from '../lib/etat';
import { base, poidsActuel, progressive } from '../lib/besoins';
import { heure, jour } from '../lib/dates';
import type { Aliment, Entree, Jour, Moment, Profil } from '../lib/types';
import { pour } from '../lib/nutriments';

export const reglages = (): Reglages => store.lire('reglages', 'app') ?? { id: 'app', theme: 'auto', favoris: [] };
export const majReglages = (o: Partial<Reglages>) => store.mettre('reglages', { ...reglages(), ...o });
const Ctx = createContext<Etat | null>(null);
export const useEtat = () => useContext(Ctx)!;
/** Tout changement volontaire de profil recale la cible tout de suite ; sinon elle évolue par petits pas. */
const cleProfil = (p: Profil) => [p.sexe, p.taille, p.niveau, p.rythme, p.mode, p.final, p.age].join('|');
export function Fournisseur({ children }: { children: React.ReactNode }) {
  const d = useDonnees(), [t, setT] = useState(() => new Date());
  useEffect(() => { const f = () => setT(new Date()), i = setInterval(f, 60000), v = () => document.visibilityState === 'visible' && f(); document.addEventListener('visibilitychange', v); return () => { clearInterval(i); document.removeEventListener('visibilitychange', v); }; }, []);
  const p = d.profil.get('moi')!, r = d.reglages.get('app'), minute = jour(t) + t.getHours();
  const etat = useMemo(() => {
    const b = { profil: p, jours: d.jours, mesures: [...d.mesures.values()], sante: [...d.sante.values()], activites: [...d.activites.values()], fringales: [...d.fringales.values()] };
    const e = calculer(b, t), c = r?.cible, cle = cleProfil(p), n = c && c.cle === cle && c.date <= e.date ? progressive(c, e.base.kcal, e.date) : { date: e.date, kcal: e.base.kcal };
    return { ...calculer({ ...b, cibleBase: n.kcal }, t), nouvelle: { ...n, cle } };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p, r?.cible, d.jours, d.mesures, d.sante, d.activites, d.fringales, minute]);
  useEffect(() => { const c = r?.cible, n = etat.nouvelle; if (c?.kcal !== n.kcal || c?.date !== n.date || c?.cle !== n.cle) void majReglages({ cible: n }); }, [etat, r?.cible]);
  return <Ctx.Provider value={etat}>{children}</Ctx.Provider>;
}

export const lireJour = (id: string): Jour => store.lire('jours', id) ?? { id, entrees: [], eau: 0 };
export const majJour = (id: string, f: (j: Jour) => Jour) => store.mettre('jours', f(lireJour(id)));
export const entreeDe = (a: Aliment, qte: number, moment: Moment, o: Partial<Entree> = {}): Entree => { const n = pour(a, qte); return { id: uid(), moment, nom: a.marque ? `${a.nom} (${a.marque})` : a.nom, qte, kcal: n.kcal, p: n.p, g: n.g, l: n.l, f: n.f, ref: a.id, h: heure(), ...o }; };
export const ajouter = (date: string, l: Entree[]) => majJour(date, (j) => ({ ...j, entrees: [...j.entrees, ...l] }));
export const ajuster = (e: Entree, qte: number): Entree => { const k = qte / Math.max(0.01, e.qte); return { ...e, qte, kcal: e.kcal * k, p: e.p * k, g: e.g * k, l: e.l * k, f: e.f * k }; };
export const momentDe = (h = new Date().getHours()): Moment => (h < 11 ? 'pd' : h < 15 ? 'dej' : h < 18 ? 'col' : 'din');
export const poidsDepart = () => { const p = store.lire('profil', 'moi')!; return poidsActuel(store.lister('mesures'), p).kg; };
export { base };
