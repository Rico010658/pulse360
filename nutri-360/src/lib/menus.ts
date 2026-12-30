import type { Course, Idee, Moment, Nut, Prevu, Profil, Recette, Stock } from './types';
import { MOMENTS } from './types';
import { ALIMENT, IDEE, IDEES, RECETTE, RECETTES, adapter, ingredientsG, nutIdee } from './catalogue';
import { partage } from './quantites';
import { plus } from './dates';

const PLATS = ['via', 'poi', 'pla', 'pat', 'sou', 'fec', 'leg', 'ent'];
const VIANDES = ['bo', 'po'];
export const estPlat = (r: Recette) => r.unitePortions === 'personnes' && (PLATS.includes(r.categories[0]) || (r.categories[0] === 'anti' && r.categories.some((c) => ['pla', 'via', 'poi', 'sou'].includes(c)))) && r.repas.some((x) => x === 'Déjeuner' || x === 'Dîner') && !pateNature(r);
/** Pâtes fraîches sans garniture : une base à cuisiner, pas un repas. */
export const pateNature = (r: Recette) => r.appareils.includes('pp') && !r.categories.includes('pla');
/** Ingrédients qui sont des restes : on ne les achète pas, la recette n'est proposée que s'ils sont en stock. */
export const RESTES = /^(legumes-cuits|riz-cuit|pates-cuites|viande-cuite|poulet-cuit|poisson-cuit|puree-reste|pain-rassis|pdt-cuites|semoule-cuite|lentilles-cuites)$/;
export const estPoisson = (r: Recette) => r.categories.includes('poi') || r.ingredients.some((l) => ALIMENT.get(l.id)?.rayon === 'po');
export const sansViande = (r: Recette) => !r.ingredients.some((l) => { const a = ALIMENT.get(l.id); return VIANDES.includes(a?.rayon ?? '') || /jambon|lardon|chorizo|saumon|poulet|viande|crevette|calamar|colin|thon|sardine|merguez|chipolata/.test(l.id); });
const saison = (d: string) => { const m = +d.slice(5, 7); return m >= 3 && m <= 5 ? 'Printemps' : m >= 6 && m <= 8 ? 'Été' : m >= 9 && m <= 11 ? 'Automne' : 'Hiver'; };
const hasard = (s: string) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };
export const kcalMoment = (m: Moment, kcal: number) => kcal * MOMENTS.find((x) => x.id === m)!.part;

export function compatible(r: Recette, p: Profil): boolean {
  return r.appareils.every((a) => p.appareils.includes(a)) && !r.ingredients.some((l) => p.sans.includes(l.id)) && !r.allergenes.some((a) => p.allergenes.includes(a));
}
/** Part (0 à 1) des ingrédients principaux déjà à la maison. */
export function couverture(r: Recette, stock: Stock[]): { part: number; manque: string[] } {
  const s = new Set(stock.map((x) => x.id)), p = ingredientsG(r).filter((l) => !l.a.placard && l.g > 5), m = p.filter((l) => !s.has(l.id) && !(l.a.sub ?? []).some((x) => s.has(x)));
  return { part: p.length ? 1 - m.length / p.length : 1, manque: m.map((l) => l.a.nom) };
}
export interface Contexte { p: Profil; stock: Stock[]; date: string; recents?: string[]; favoris?: string[]; graine?: string; max?: number; budgetPart?: number }
/** Classe les plats adaptés à un repas : équilibre d'abord, puis stock, temps, coût, goûts et variété. */
export function proposer(c: Contexte, kcal: number, reste?: Nut): { r: Recette; score: number; raisons: string[] }[] {
  const { p, date } = c, sa = saison(date);
  return RECETTES.filter((r) => estPlat(r) && compatible(r, p) && (!r.saisons.length || r.saisons.includes(sa)) && r.prep + r.cuisson <= (c.max ?? p.tempsSemaine) && r.repos <= 60 && r.ingredients.every((l) => !RESTES.test(l.id) || c.stock.some((s) => s.id === l.id)))
    .map((r) => {
      const x: string[] = []; const part = partage(r, p, kcal).moi, n = r.nut, dens = (n.p * 4) / n.kcal; let s = 0;
      const rapport = kcal / n.kcal; s -= rapport < 0.6 ? (0.6 - rapport) * 14 : rapport > 1.5 ? Math.min(4, (rapport - 1.5) * 4) : 0;
      s += Math.min(3, dens * 11) + Math.min(2, (n.f * part) / 5); if (dens >= 0.24) x.push('Riche en protéines'); if (n.f * part >= 8) x.push('Riche en fibres');
      if ((n.l * 9) / n.kcal > 0.5) s -= 2;
      if (reste && reste.p > 45 && dens > 0.22) s += 1; if (reste && reste.f > 14 && n.f * part > 7) s += 1;
      const cv = couverture(r, c.stock); if (c.stock.length) { s += cv.part * 4; if (cv.part >= 0.6) x.push(cv.manque.length ? `Il manque ${cv.manque.length} ingrédient${cv.manque.length > 1 ? 's' : ''}` : 'Tout est à la maison'); }
      const vieux = c.stock.filter((k) => k.date && k.date <= plus(date, 3) && r.ingredients.some((l) => l.id === k.id)); if (vieux.length) { s += 3; x.push(`Utilise ${ALIMENT.get(vieux[0].id)?.nom.toLowerCase()} à finir`); }
      if (r.prix > (c.budgetPart ?? 4)) s -= (r.prix - (c.budgetPart ?? 4)) * 1.5; else if (r.prix < 1.8) x.push('Économique');
      if (r.prep + r.cuisson <= 25) { s += 0.5; x.push('Rapide'); }
      if (p.enfants && r.categories.includes('enf')) s += 1; if (p.enfants && r.ingredients.some((l) => ['piment', 'harissa', 'curry-pate'].includes(l.id))) s -= 1.5;
      if (c.favoris?.includes(r.id)) { s += 2; x.push('Dans tes favoris'); } if (c.recents?.includes(r.id)) s -= 6;
      return { r, score: s + hasard((c.graine ?? date) + r.id) * 2.5, raisons: x.slice(0, 3) };
    }).sort((a, b) => b.score - a.score);
}
export function idees(genre: 'pd' | 'co', kcal: number, p: Profil, graine: string, evite: string[] = []): Idee[] {
  return IDEES.filter((i) => i.genre === genre && !i.ing.some((x) => p.sans.includes(x.id) || interdit(x.id, p)))
    .map((i) => ({ i, s: -Math.abs(nutIdee(i).kcal - kcal) / 120 - (evite.includes(i.id) ? 4 : 0) + hasard(graine + i.id) * 1.5 })).sort((a, b) => b.s - a.s).map((x) => adapter(x.i, kcal));
}
const LAIT = /^(a-)?(lait|yaourt|skyr|fromage|petit-suisse|emmental|camembert|beurre|creme|whey)/;
function interdit(id: string, p: Profil) {
  const a = p.allergenes; return (a.includes('lait') && LAIT.test(id)) || (a.includes('œufs') && /oeuf/.test(id)) || (a.includes('gluten') && /pain|flocons|muesli|cereales|biscotte/.test(id)) || (a.includes('fruits à coque') && /amande|noix|noisette/.test(id)) || (a.includes('arachides') && /cacahu/.test(id)) || (a.includes('sésame') && /houmous|sesame/.test(id));
}

export const idPrevu = (d: string, m: Moment) => `${d}|${m}`;
/** Compose les menus, puis remplace les plats les plus chers tant que la liste de courses dépasse le budget. */
export function genererMenu(c: Omit<Contexte, 'date'>, jours: string[], kcal: number, garder: Prevu[], budget?: number): Prevu[] {
  let m = composer(c, jours, kcal, garder, budget); if (!budget) return m;
  const plafond = budget * (new Set([...jours, ...garder.map((g) => g.date)]).size / 7), cout = (x: Prevu[]) => budgetDe(listeCourses([...garder, ...x], c.p, kcal, c.stock)); let prix = cout(m); const vus = new Set<string>(); let progres = false;
  while (prix > plafond) {
    const cher = m.filter((x) => RECETTE.has(x.ref) && !x.reste && !vus.has(x.id)).sort((a, b) => RECETTE.get(b.ref)!.prix * (b.double ? 2 : 1) - RECETTE.get(a.ref)!.prix * (a.double ? 2 : 1))[0]; if (!cher) { if (!progres) break; progres = false; vus.clear(); continue; }
    vus.add(cher.id); const avant = RECETTE.get(cher.ref)!, we = (new Date(cher.date + 'T12:00').getDay() + 6) % 7 > 4;
    const choix = proposer({ ...c, date: cher.date, recents: [...(c.recents ?? []), ...garder.map((g) => g.ref), ...m.map((x) => x.ref)], max: we ? 90 : cher.moment === 'din' ? c.p.tempsSemaine : Math.min(40, c.p.tempsSemaine), budgetPart: avant.prix * 0.6 }, kcalMoment(cher.moment, kcal))
      .map((x) => x.r).filter((r) => r.prix < avant.prix * 0.95 && r.nut.kcal * partage(r, c.p, kcalMoment(cher.moment, kcal)).moi > kcalMoment(cher.moment, kcal) * 0.88 && !m.some((x) => x.ref === r.id) && (!estPoisson(avant) || estPoisson(r)) && (!sansViande(avant) || sansViande(r)) && !(cher.double && estPoisson(r))).slice(0, 8);
    // On garde, parmi les huit plats les mieux adaptés, celui qui allège le plus la liste réelle (stock déduit).
    const essais = choix.map((r) => m.map((x) => (x.id === cher.id || x.reste === cher.id ? { ...x, ref: r.id } : x))).map((x) => ({ x, p: cout(x) })).sort((a, b) => a.p - b.p);
    if (essais[0] && essais[0].p < prix - 0.05) { const bon = essais.filter((e) => e.p <= plafond).pop() ?? essais[0]; m = bon.x; prix = bon.p; progres = true; }
  }
  return m;
}
/** Menu équilibré : 2 poissons et 3 repas sans viande par semaine au moins, restes réutilisés, budget suivi. */
function composer(c: Omit<Contexte, 'date'>, jours: string[], kcal: number, garder: Prevu[], budget?: number): Prevu[] {
  const out: Prevu[] = [], pris = new Set([...(c.recents ?? []), ...garder.map((g) => g.ref)]), occupe = new Set(garder.map((g) => g.id)); const pd: string[] = [], co: string[] = [];
  const parts = (r: Recette) => partage(r, c.p, kcalMoment('din', kcal)).total;
  let depense = 0; const nbPlats = jours.length * 2, parPlat = budget ? (budget * (jours.length / 7) * 0.72) / nbPlats : undefined;
  jours.forEach((date, n) => {
    const w = (new Date(date + 'T12:00').getDay() + 6) % 7, we = w > 4;
    for (const m of ['pd', 'dej', 'col', 'din'] as Moment[]) {
      const id = idPrevu(date, m); if (occupe.has(id) || out.some((o) => o.id === id)) continue;
      if (m === 'pd' || m === 'col') { const l = m === 'pd' ? pd : co, i = idees(m === 'pd' ? 'pd' : 'co', kcalMoment(m, kcal), c.p, (c.graine ?? '') + id, l.slice(-4))[0]; if (i) { l.push(i.id); out.push({ id, date, moment: m, ref: i.id }); } continue; }
      const faits = out.filter((o) => RECETTE.has(o.ref) && !o.reste).length, marge = parPlat ? ((parPlat * (faits + 1) - depense) / parts(RECETTES[0])) + 0.4 : undefined;
      const tous = proposer({ ...c, date, graine: (c.graine ?? '') + id, recents: [...pris], max: we ? 90 : m === 'din' ? c.p.tempsSemaine : Math.min(40, c.p.tempsSemaine), budgetPart: marge }, kcalMoment(m, kcal)); const assez = tous.filter((x) => x.r.nut.kcal * partage(x.r, c.p, kcalMoment(m, kcal)).moi > kcalMoment(m, kcal) * 0.88), l = assez.length > 5 ? assez : tous;
      const veut = m === 'din' && (w === 1 || w === 4) ? 'poisson' : (m === 'dej' && (w === 0 || w === 3)) || (m === 'din' && w === 2) ? 'vege' : '';
      const e = (veut === 'poisson' ? l.find((x) => estPoisson(x.r)) : veut === 'vege' ? l.find((x) => sansViande(x.r) && x.r.nut.p >= 10) : undefined) ?? l[0]; if (!e) continue;
      // Un dîner sur trois en semaine est cuisiné en double pour le déjeuner du lendemain.
      const demain = plus(date, 1), idd = idPrevu(demain, 'dej'), double = m === 'din' && (w === 0 || w === 3) && n + 1 < jours.length && !occupe.has(idd) && !estPoisson(e.r);
      out.push({ id, date, moment: m, ref: e.r.id, ...(double ? { double: true } : {}) }); pris.add(e.r.id); depense += e.r.prix * parts(e.r) * (double ? 2 : 1);
      if (double) out.push({ id: idd, date: demain, moment: 'dej', ref: e.r.id, reste: id });
    }
  });
  return out;
}

/** Quantités à acheter : besoins du planning moins les quantités en stock, par rayon. */
export function listeCourses(prevus: Prevu[], p: Profil, kcal: number, stock: Stock[], avant: Course[] = []): Course[] {
  const b = new Map<string, number>(), add = (id: string, g: number) => b.set(id, (b.get(id) ?? 0) + g);
  const membres = 1 + Math.max(0, p.adultes - 1) + Array.from({ length: p.enfants }, (_, i) => p.appetitEnfants[i] ?? 0.6).reduce((x, y) => x + y, 0);
  for (const x of prevus) {
    if (x.reste) continue; const r = RECETTE.get(x.ref);
    if (r) { const k = partage(r, p, kcalMoment(x.moment, kcal)).facteur * (x.double ? 2 : 1); for (const l of ingredientsG(r)) if (l.g) add(l.id, l.g * k); }
    else if (IDEE.has(x.ref)) for (const l of adapter(IDEE.get(x.ref)!, kcalMoment(x.moment, kcal)).ing) add(l.id, l.g * (x.moment === 'pd' ? membres : 1));
  }
  const s = new Map(stock.filter((x) => !x.reste).map((x) => [x.id, x.g])), ex = new Map(avant.map((c) => [c.id, c])); const out: Course[] = [];
  for (const [id, g] of b) {
    if (['eau', 'sel', 'poivre'].includes(id)) continue; const a = ALIMENT.get(id)!; if (s.has(id) && s.get(id) == null) continue;
    const q = g - (s.get(id) ?? 0); if (q <= g * 0.03) continue;
    out.push({ id, nom: a.nom, rayon: a.rayon ?? rayonDe(id), g: Math.round(q), coche: (ex.get(id)?.coche ?? false) && Math.abs((ex.get(id)?.g ?? 0) - q) < q * 0.1 });
  }
  return [...out, ...avant.filter((c) => c.manuel)];
}
const rayonDe = (id: string) => (/skyr|yaourt|emmental|petit-suisse|camembert|houmous/.test(id) ? 'fr' : /kiwi|clementine|raisin/.test(id) ? 'fl' : 'ep') as Course['rayon'];
export const prixDe = (id: string, g: number) => { const a = ALIMENT.get(id); return !a?.prix ? (g / 1000) * 5 : a.piece ? (g / a.piece) * a.prix : (g / 1000) * a.prix; };
export const budgetDe = (l: Course[]) => l.reduce((t, c) => t + (c.g ? prixDe(c.id, c.g) : 0), 0);
export const quantiteCourse = (c: Course) => { const a = ALIMENT.get(c.id); if (!c.g) return ''; return a?.piece && !/^(blanc|poulet)/.test(c.id) ? `${Math.max(1, Math.ceil(c.g / a.piece - 0.05))}` : c.g >= 950 ? `${(Math.ceil(c.g / 50) / 20).toLocaleString('fr-FR')} kg` : `${c.g < 20 ? Math.ceil(c.g) : Math.ceil(c.g / 10) * 10} g`; };
export { IDEE, RECETTE };
