import type { LigneIng, Recette, Unite } from './types';
import { INDEX, enBase, nomIng, versionCuite } from './ingredients';
import { formater } from './quantites';

export type Etat = 'cru' | 'cuit' | 'surgele' | 'autre';
export interface Stock {
  id: string; ing: string; nom?: string; q: number | null; u: Unite; etat: Etat; lieu: 'frigo' | 'congel' | 'placard';
  /** Date limite AAAA-MM-JJ. DLC : ne plus consommer après. DDM : qualité seulement. */
  date?: string; typeDate?: 'DLC' | 'DDM';
  /** Date de cuisson d'un reste. */
  prepareLe?: string;
}

export const jour = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const ecartJours = (de: string, a: string) => Math.round((Date.UTC(+a.slice(0, 4), +a.slice(5, 7) - 1, +a.slice(8, 10)) - Date.UTC(+de.slice(0, 4), +de.slice(5, 7) - 1, +de.slice(8, 10))) / 864e5);

export interface Avis { niveau: 'ok' | 'vite' | 'stop'; texte: string; reste?: number }
/** Restes : 3 jours au réfrigérateur (Anses) ; poisson cuit : 1 jour, par prudence. */
export function avisSecurite(s: Stock, auj: string): Avis {
  if (s.date && (s.typeDate ?? 'DLC') === 'DLC' && s.lieu !== 'congel') {
    const r = ecartJours(auj, s.date);
    if (r < 0) return { niveau: 'stop', texte: 'DLC dépassée : à jeter, ne pas cuisiner', reste: r };
    if (r <= 2 && s.etat !== 'cuit') return { niveau: 'vite', texte: r === 0 ? 'À consommer aujourd’hui' : `À consommer sous ${r} j`, reste: r };
  }
  if (s.etat === 'cuit' && s.lieu !== 'congel') {
    if (!s.prepareLe) return { niveau: 'vite', texte: 'Date de cuisson inconnue : si elle remonte à plus de 3 jours, ne pas consommer' };
    const max = versionCuite(s.ing) === 'poisson-cuit' || s.ing === 'poisson-cuit' ? 1 : 3, r = max - ecartJours(s.prepareLe, auj);
    if (r < 0) return { niveau: 'stop', texte: `Cuit depuis plus de ${max} j : à jeter, ne pas cuisiner`, reste: r };
    return { niveau: 'vite', texte: r === 0 ? 'Reste à terminer aujourd’hui' : `Reste à terminer sous ${r} j`, reste: r };
  }
  if (s.date && s.typeDate === 'DDM' && ecartJours(auj, s.date) < 0) return { niveau: 'ok', texte: 'DDM dépassée : consommable si l’emballage est intact et l’aspect normal' };
  return { niveau: 'ok', texte: '' };
}

/** Identifiants qu'un produit du stock peut couvrir, selon son état. */
export function couvre(s: Stock): string[] {
  if (s.etat === 'cuit') return [versionCuite(s.ing)];
  const l = [s.ing];
  const surg: Record<string, string> = { 'haricots-verts': 'haricots-verts-surg', epinards: 'epinards-surg', framboise: 'framboise-surg' };
  for (const [frais, froid] of Object.entries(surg)) { if (s.ing === froid) l.push(frais); if (s.ing === frais && s.etat === 'surgele') l.push(froid); }
  return l;
}

export interface Manque { ligne: LigneIng; raison: 'absent' | 'insuffisant'; dispo?: string }
export interface Substitution { ligne: LigneIng; par: string }
export interface Resultat {
  recette: Recette; groupe: 'immediat' | 'presque' | 'alternative'; manque: Manque[]; substitutions: Substitution[];
  utilises: number; urgents: number; conseils: string[]; score: number;
}

/** Quantité disponible en g/ml (null = présent sans quantité, undefined = absent). */
function dispo(id: string, stock: Stock[]): number | null | undefined {
  const l = stock.filter((s) => couvre(s).includes(id));
  if (!l.length) return undefined;
  let t = 0;
  for (const s of l) { const b = enBase({ id: s.ing, q: s.q, u: s.u }); if (b == null) return null; t += b; }
  return t;
}

/** On cherche d'abord un repas : les sauces et les bases passent après. */
const PLATS = ['via', 'poi', 'pla', 'sou', 'leg', 'ent'];
export function analyserFrigo(recettes: Recette[], stockTotal: Stock[], opt: { auj: string; portions?: number; placard?: boolean; maxManque?: number }): Resultat[] {
  const stock = stockTotal.filter((s) => avisSecurite(s, opt.auj).niveau !== 'stop');
  const urgent = new Set(stock.filter((s) => avisSecurite(s, opt.auj).niveau === 'vite').flatMap(couvre));
  const res: Resultat[] = [];
  for (const recette of recettes) {
    const f = (opt.portions ?? recette.portions) / recette.portions;
    const facteur = recette.unitePortions === 'personnes' ? f : 1;
    const manque: Manque[] = [], substitutions: Substitution[] = [], conseils: string[] = [];
    let utilises = 0, partiels = 0, urgents = 0, principaux = 0;
    for (const l0 of recette.ingredients) {
      const l = { ...l0, q: l0.q == null ? null : l0.q * facteur }, i = INDEX.get(l.id);
      if (['eau', 'sel', 'poivre'].includes(l.id)) continue;
      const placard = !!i?.placard; if (!placard) principaux++;
      const d = dispo(l.id, stock), besoin = enBase(l);
      const suffit = d === null || (d !== undefined && (besoin == null || d >= besoin * 0.9));
      if (suffit) {
        if (!placard) utilises++;
        if (urgent.has(l.id)) urgents++;
        const s = stock.find((x) => couvre(x).includes(l.id));
        if (s && (s.etat === 'surgele' || s.lieu === 'congel') && ['bo', 'po'].includes(i?.rayon ?? '')) conseils.push(`${nomIng(l)} : décongeler au réfrigérateur la veille, cuire à cœur, ne pas recongeler cru.`);
        continue;
      }
      if (placard && opt.placard !== false) continue;
      const par = (i?.substituts ?? []).find((x) => { const q = dispo(x, stock); return q === null || (q !== undefined && (besoin == null || q >= besoin * 0.8)); });
      if (par) { substitutions.push({ ligne: l, par }); if (!placard) utilises++; if (urgent.has(par)) urgents++; }
      else if (d !== undefined && d !== null && besoin) { manque.push({ ligne: { ...l, q: besoin - d, u: i?.liquide ? 'ml' : 'g' }, raison: 'insuffisant', dispo: formater(d, i?.liquide ? 'ml' : 'g') }); partiels++; if (urgent.has(l.id)) urgents++; }
      else manque.push({ ligne: l, raison: 'absent' });
    }
    if (!utilises && !partiels) continue;
    if (manque.length > (opt.maxManque ?? 4)) continue;
    if (!urgents && principaux && (utilises + partiels) / principaux < 0.3) continue;
    if (stock.some((s) => s.etat === 'cuit' && couvre(s).some((c) => recette.ingredients.some((l) => l.id === c)))) conseils.push('Reste cuit : réchauffer à cœur, bien fumant, une seule fois.');
    const groupe = substitutions.length ? 'alternative' : manque.length ? 'presque' : 'immediat';
    res.push({ recette, groupe, manque, substitutions, utilises, urgents, conseils: [...new Set(conseils)], score: urgents * 3 + utilises - manque.length * 1.5 - substitutions.length * 0.5 + (PLATS.includes(recette.categories[0]) ? 1.5 : recette.categories[0] === 'sau' ? -2 : 0) });
  }
  return res.sort((a, b) => b.score - a.score || a.recette.prep - b.recette.prep);
}

/** Déduit du stock ce qu'une recette a consommé. Renvoie les lignes modifiées (q = 0 : à retirer). */
export function consommer(r: Recette, portions: number, stock: Stock[]): Stock[] {
  const out: Stock[] = [], f = portions / r.portions;
  for (const l of r.ingredients) {
    let besoin = enBase({ ...l, q: l.q == null ? null : l.q * f }); if (besoin == null) continue;
    for (const s of stock.filter((x) => couvre(x).includes(l.id)).sort((a, b) => (a.date ?? '9') < (b.date ?? '9') ? -1 : 1)) {
      if (besoin <= 0) break;
      const b = enBase({ id: s.ing, q: s.q, u: s.u }); if (b == null || !s.q) continue;
      const pris = Math.min(b, besoin), q = Math.round(s.q * (1 - pris / b) * 100) / 100;
      besoin -= pris; out.push({ ...s, q: b - pris < b * 0.02 ? 0 : q });
    }
  }
  return out;
}
