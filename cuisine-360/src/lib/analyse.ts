/** Transforme une recette écrite en texte simple en recette structurée. Utilisé par le catalogue, le carnet et l'administration. */
import type { Etape, LigneIng, Recette, Reglage, Unite } from './types';
import { INDEX, allergenesDe, coutEstime, enBase, niveauBudget, saisonsDe, trouverIngredient } from './ingredients';
import { racine, slug } from './texte';

const NOMS_FIL: Record<string, string> = { spaghetti: 'Spaghetti', fettuccine: 'Fettuccine', penne: 'Penne', lasagne: 'Lasagne' };
const NOMS_PRG: Record<string, string> = { maxcrisp: 'Max Crisp', airfry: 'Air Fry', roast: 'Roast', bake: 'Bake', reheat: 'Reheat', dehydrate: 'Dehydrate' };

export function lireLigneIng(t: string): LigneIng | null {
  const m = t.trim().match(/^(?:(\d+\/\d+|\d+(?:[.,]\d+)?|[½¼¾])\s*)?(kg|g|ml|cl|l|cs|cc|pincées?|c\.? ?à ?s\.?|c\.? ?à ?c\.?|cuill[eè]res? à soupe|cuill[eè]res? à café)?(?![a-zà-ÿ])(?:\s+(?:de |d['’]|du |des )?|\s*$)?(.*)$/i);
  if (!m) return null;
  const nom = m[3].trim(); if (!nom) return null;
  let q: number | null = null;
  if (m[1]) q = m[1] === '½' ? 0.5 : m[1] === '¼' ? 0.25 : m[1] === '¾' ? 0.75 : m[1].includes('/') ? +m[1].split('/')[0] / +m[1].split('/')[1] : parseFloat(m[1].replace(',', '.'));
  let u: Unite = ''; const b = (m[2] ?? '').toLowerCase();
  if (q != null) {
    if (b === 'kg') { q *= 1000; u = 'g'; } else if (b === 'l') { q *= 1000; u = 'ml'; } else if (b === 'cl') { q *= 10; u = 'ml'; }
    else if (b === 'g' || b === 'ml') u = b;
    else if (b === 'cs' || /soupe|à ?s/.test(b)) u = 'cs'; else if (b === 'cc' || /café|à ?c/.test(b)) u = 'cc'; else if (b.startsWith('pinc')) u = 'pincée';
  }
  const ref = INDEX.get(nom) ?? trouverIngredient(nom);
  if (ref) return { id: ref.id, q, u };
  return { id: 'x:' + slug(nom), nom, q, u };
}

export const cles = (l: LigneIng): string[] => {
  const i = INDEX.get(l.id);
  if (i) return i.cles;
  return [racine(l.nom ?? l.id).split(' ').filter((m) => m.length > 2)[0] ?? racine(l.id)];
};

/** Associe à chaque étape les ingrédients qu'elle cite pour la première fois. */
export function repartir(textes: string[], ings: LigneIng[]): string[][] {
  const partages = new Set(textes.flatMap((t) => [...t.matchAll(/\{([\w-]+):[\d.]+\}/g)].map((m) => m[1])));
  const restants = new Set(ings.map((l) => l.id).filter((id) => !partages.has(id)));
  return textes.map((t) => {
    const s = ` ${racine(t.replace(/\{[^}]*\}/g, ' '))} `, pris: string[] = [];
    for (const m of t.matchAll(/\{([^}]+)\}/g)) { const id = m[1].split(':')[0]; if (restants.has(id) || (partages.has(id) && m[1].includes(':'))) pris.push(id); }
    // clés longues d'abord : « patate douce » avant « patate », « sucre vanillé » avant « sucre »
    const cand = ings.filter((l) => restants.has(l.id) && !pris.includes(l.id)).flatMap((l) => cles(l).map((k) => ({ l, k }))).sort((a, b) => b.k.length - a.k.length);
    let reste = s;
    for (const { l, k } of cand) if (!pris.includes(l.id) && reste.includes(` ${k} `)) { pris.push(l.id); if (cand.some((c) => c.l.id !== l.id && c.k !== k && k.includes(c.k))) reste = reste.replaceAll(` ${k} `, '  '); }
    const groupe = (re: RegExp, f: (id: string) => boolean) => { if (re.test(s)) ings.forEach((l) => { if (restants.has(l.id) && !pris.includes(l.id) && f(l.id)) pris.push(l.id); }); };
    groupe(/ legume /, (id) => !!INDEX.get(id)?.legume);
    groupe(/ epice /, (id) => !!INDEX.get(id)?.cles.includes('epice'));
    groupe(/ (herbe|aromate) /, (id) => !!INDEX.get(id)?.herbe);
    groupe(/ (assaisonner|saler|salez|poivrer) /, (id) => id === 'sel' || id === 'poivre');
    groupe(/ (huiler|huilee?|huilez) /, (id) => id.startsWith('huile'));
    groupe(/ (beurrer|beurree?|beurrez) /, (id) => id === 'beurre');
    groupe(/ (tous|tout) (les |le )?(ingredient|reste)|reste des ingredient/, () => true);
    pris.forEach((id) => restants.delete(id));
    return ings.map((l) => l.id).filter((id) => pris.includes(id));
  });
}

const duree = (x: string) => { const m = x.match(/^(\d+)m(\d+)$/); if (m) return +m[1] * 60 + +m[2]; return /^\d+s$/.test(x) ? parseInt(x) : /^\d+(m|min)?$/.test(x) ? parseInt(x) * 60 : /^\d+h$/.test(x) ? parseInt(x) * 3600 : NaN; };

/** « tm 5m 100 v1 inv » · « ck pression 12 » · « nj 1 airfry 200 18 r9 grille sync » · « pp penne » · « yt 8 » (ou express, faisselles) · « feu 3 » */
export function lireReglage(t: string): Reglage | { attente: number } | null {
  const m = t.trim().split(/\s+/), a = m[0];
  if (a === 'tm') {
    const r: Extract<Reglage, { app: 'tm' }> = { app: 'tm', sec: duree(m[1]), vitesse: 0 };
    for (const x of m.slice(2)) {
      if (/^\d+$/.test(x)) r.temp = +x; else if (/^v[\d.]+$/.test(x)) r.vitesse = +x.slice(1);
      else if (x === 'varoma') r.varoma = true; else if (x === 'mijotage') { r.mijotage = true; r.vitesse = 0.5; }
      else if (x === 'inv') r.inverse = true; else if (x === 'petrin') r.petrin = true; else if (x === 'turbo') r.turbo = true;
      else if (x === 'fouet') r.fouet = true; else if (x === 'panier') r.panier = true; else return null;
    }
    return r;
  }
  if (a === 'ck') return { app: 'ck', mode: m[1] as 'dorer', min: +m[2] };
  if (a === 'nj') {
    const r: Extract<Reglage, { app: 'nj' }> = { app: 'nj', tiroir: m[1] as '1', programme: NOMS_PRG[m[2]] as 'Bake', temp: +m[3], min: +m[4] };
    for (const x of m.slice(5)) { if (/^r\d+$/.test(x)) r.retourner = +x.slice(1); else if (x === 'grille') r.grille = true; else if (x === 'sync') r.sync = true; else if (x === 'match') r.match = true; else return null; }
    return r;
  }
  if (a === 'yt') return { app: 'yt', heures: +m[1], programme: m[2] === 'express' ? 'Yaourts Express' : m[2] === 'faisselles' ? 'Faisselles' : 'Yaourts' };
  if (a === 'pp') return { app: 'pp', filiere: NOMS_FIL[m[1]] ?? m[1], farine: 0, liquide: +(m[2] ?? 0) };
  if (a === 'feu') return { app: 'feu', min: +m[1] };
  if (a === 't') return { attente: duree(m[1]) };
  return null;
}

export const secondes = (r: Reglage) => (r.app === 'tm' ? r.sec : r.app === 'yt' ? r.heures * 3600 : r.app === 'pp' ? 0 : r.min * 60);

const CONSERV: Record<string, string> = {
  des: 'Au réfrigérateur, bien couvert, 3 jours maximum. Sorti plus de 2 heures à température ambiante, mieux vaut ne pas le garder.',
  gat: '3 jours sous cloche ou en boîte hermétique ; au réfrigérateur s’il contient de la crème ou des fruits frais.',
  pai: '2 jours dans un torchon propre. Se congèle très bien en tranches, dès refroidissement complet.',
  yao: '7 jours au réfrigérateur, pots fermés. Attends au moins 4 heures au frais avant de déguster.',
  gla: 'À déguster aussitôt. Au congélateur : 2 semaines en boîte fermée, sans recongeler une glace fondue.',
  sau: 'Au réfrigérateur dans un bocal propre et fermé, 3 jours maximum. Se congèle en petites portions si elle ne contient ni œuf ni crème.',
  ape: 'À consommer de préférence le jour même ; sinon 2 jours au réfrigérateur dans une boîte fermée.',
  pat: 'Pâtes crues farinées : 24 heures au réfrigérateur ou 1 mois au congélateur. Plat cuisiné : 3 jours au réfrigérateur.',
  sou: '3 jours au réfrigérateur, ou 2 mois au congélateur en portions. Réchauffe jusqu’à frémissement.',
  poi: 'À consommer aussitôt ; les restes se gardent 1 jour au réfrigérateur, mis au froid dans les 2 heures.',
};
const CONSERV_DEF = 'Au réfrigérateur dans les 2 heures, puis 3 jours maximum. Réchauffe à cœur, bien fumant, une seule fois.';

export interface Brouillon {
  titre: string; categories: string[]; prep: number; difficulte: 1 | 2 | 3; portions?: number; unitePortions?: string; repos?: number;
  ingredients: LigneIng[]; etapes: { texte: string; reglages: Reglage[]; minuteur?: number }[];
  accessoires?: string[]; conseils?: string[]; variantes?: string[]; conservation?: string;
  origine?: Recette['origine']; source?: string; ajoutLe: string; id?: string; repas?: string[]; photo?: Recette['photo']; cookidoo?: string;
}

/** Complète un brouillon : ingrédients par étape, durées, allergènes, budget, saisons, accessoires, conservation. */
export function completer(b: Brouillon): Recette {
  const parEtape = repartir(b.etapes.map((e) => e.texte), b.ingredients);
  let liquide = 0;
  const etapes: Etape[] = b.etapes.map((e, n) => {
    for (const id of parEtape[n]) if (INDEX.get(id)?.liquide || ['jus-orange'].includes(id)) liquide += enBase(b.ingredients.find((l) => l.id === id)!) ?? 0;
    const parts = Object.fromEntries([...e.texte.matchAll(/\{([\w-]+):([\d.]+)\}/g)].map((m) => [m[1], +m[2]]));
    const reglages = e.reglages.map((r) => {
      if (r.app === 'ck' && (r.mode === 'pression' || r.mode === 'vapeur')) return { ...r, liquide: Math.round(liquide) };
      if (r.app === 'pp') {
        const du = b.ingredients.filter((l) => parEtape.slice(0, n + 1).flat().includes(l.id));
        const farine = du.filter((l) => /^(farine|semoule-ble)/.test(l.id)).reduce((t, l) => t + (parts[l.id] ?? enBase(l) ?? 0), 0);
        const liq = du.filter((l) => ['eau', 'oeuf', 'epinards', 'betterave', 'concentre'].includes(l.id)).reduce((t, l) => t + (enBase(l) ?? 0), 0);
        return { ...r, farine, liquide: r.liquide || Math.round(liq) };
      }
      return r;
    });
    const s = Math.max(0, ...reglages.map(secondes));
    const minuteur = e.minuteur ?? (s >= 20 ? s : undefined);
    return { texte: e.texte.replace(/\{[^}]*\}/g, '').replace(/\s+([.,])/g, '$1').trim(), ing: parEtape[n], ...(Object.keys(parts).length ? { parts } : {}), reglages, ...(minuteur ? { minuteur } : {}) };
  });
  const regs = etapes.flatMap((e) => e.reglages);
  const ordre = ['tm', 'ck', 'nj', 'yt', 'pp'];
  const appareils = [...new Set(regs.map((r) => (r.app === 'autre' ? r.nom : r.app)).filter((a) => a !== 'feu'))].sort((x, y) => ordre.indexOf(x) - ordre.indexOf(y));
  const chauffe = (r: Reglage) => (r.app === 'tm' ? (r.temp || r.varoma ? r.sec / 60 : 0) : r.app === 'yt' || r.app === 'pp' ? 0 : r.min);
  const cuisson = Math.round(etapes.reduce((t, e) => t + Math.max(0, ...e.reglages.map(chauffe)), 0));
  const yt = regs.find((r) => r.app === 'yt');
  const acc = new Set(b.accessoires ?? []);
  for (const r of regs) {
    if (r.app === 'tm') { if (r.fouet) acc.add('Fouet du Thermomix'); if (r.varoma && /varoma/i.test(etapes.map((e) => e.texte).join())) acc.add('Varoma'); if (r.panier) acc.add('Panier cuisson'); }
    if (r.app === 'nj') { if (r.grille) acc.add('Grilles superposées'); else if (r.programme !== 'Bake') acc.add('Plaques à croustiller'); }
    if (r.app === 'yt') acc.add('Pots de yaourtière'); if (r.app === 'pp') acc.add(`Filière ${r.filiere.toLowerCase()}`); if (r.app === 'feu') acc.add('Casserole ou poêle');
  }
  const portions = b.portions ?? 4, c = b.categories[0];
  const sucre = ['des', 'gat', 'gla', 'yao'].includes(c);
  const repas = b.repas ?? (c === 'ape' ? ['Apéritif'] : c === 'yao' ? ['Petit-déjeuner', 'Dessert', 'Goûter'] : c === 'pai' ? ['Petit-déjeuner', 'Goûter'] : c === 'gat' ? ['Goûter', 'Dessert'] : sucre ? ['Dessert', 'Goûter'] : ['Déjeuner', 'Dîner']);
  const cout = coutEstime(b.ingredients) / portions;
  return {
    id: b.id ?? slug(b.titre), titre: b.titre, appareils, categories: b.categories, portions, unitePortions: b.unitePortions ?? 'personnes',
    prep: b.prep, cuisson, repos: (b.repos ?? 0) + (yt?.app === 'yt' ? yt.heures * 60 : 0), difficulte: b.difficulte,
    budget: sucre || ['pai', 'sau', 'ape'].includes(c) ? niveauBudget(cout * 2) : niveauBudget(cout), repas, saisons: saisonsDe(b.ingredients),
    ingredients: b.ingredients, accessoires: [...acc], etapes, conseils: b.conseils ?? [], conservation: b.conservation || CONSERV[c] || CONSERV_DEF,
    allergenes: allergenesDe(b.ingredients), variantes: b.variantes ?? [], origine: b.origine ?? 'ia', source: b.source ?? 'Cuisine 360, rédaction assistée par IA', ajoutLe: b.ajoutLe,
    ...(b.photo ? { photo: b.photo } : {}), ...(b.cookidoo ? { cookidoo: b.cookidoo } : {}),
  };
}

/** Format du catalogue :
 *  # Titre | catégories | préparation | difficulté | p8 parts | repos 60 | reserve
 *  600g blanc-poulet, 1 oignon, sel
 *  - Étape | réglage & réglage
 *  ! conseil   ~ variante   > conservation   @ accessoire */
export function lireCatalogue(texte: string, ajoutLe: string): { recettes: Recette[]; reserve: Set<string>; erreurs: string[] } {
  const recettes: Recette[] = [], reserve = new Set<string>(), erreurs: string[] = [];
  for (const bloc of texte.split(/^# /m).slice(1)) {
    const lignes = bloc.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('//'));
    const [titre, cats, prep, diff, ...opt] = lignes[0].split('|').map((x) => x.trim());
    const b: Brouillon = { titre, categories: cats.split(',').map((x) => x.trim()), prep: +prep, difficulte: +diff as 1, ingredients: [], etapes: [], conseils: [], variantes: [], accessoires: [], ajoutLe };
    let res = false;
    for (const o of opt) { const p = o.match(/^p(\d+)\s*(.*)$/); if (p) { b.portions = +p[1]; if (p[2]) b.unitePortions = p[2]; } else if (o.startsWith('repos ')) b.repos = +o.slice(6); else if (o === 'reserve') res = true; else erreurs.push(`${titre} : option « ${o} »`); }
    for (const l of lignes.slice(1)) {
      const k = l[0], v = l.slice(1).trim();
      if (k === '-') {
        const i = v.lastIndexOf('|'); const e: Brouillon['etapes'][0] = { texte: i < 0 ? v : v.slice(0, i).trim(), reglages: [] };
        if (i >= 0) for (const x of v.slice(i + 1).split('&')) { const r = lireReglage(x); if (!r) erreurs.push(`${titre} : réglage « ${x} »`); else if ('attente' in r) e.minuteur = r.attente; else e.reglages.push(r); }
        b.etapes.push(e);
      } else if (k === '!') b.conseils!.push(v); else if (k === '~') b.variantes!.push(v); else if (k === '>') b.conservation = v; else if (k === '@') b.accessoires!.push(v);
      else for (const x of l.split(',')) {
        const m = x.trim().match(/^(?:([\d.]+)(g|ml|cs|cc|pi)?\s+)?(\S+)$/);
        if (!m || !INDEX.has(m[3])) { erreurs.push(`${titre} : ingrédient « ${x.trim()} »`); continue; }
        b.ingredients.push({ id: m[3], q: m[1] ? +m[1] : null, u: (m[2] === 'pi' ? 'pincée' : m[2] ?? '') as Unite });
      }
    }
    if (!['des', 'gat', 'pai', 'yao', 'gla'].includes(b.categories[0])) for (const s of ['sel', 'poivre']) if (!b.ingredients.some((l) => l.id === s)) b.ingredients.push({ id: s, q: null, u: '' });
    const r = completer(b);
    recettes.push(r); if (res) reserve.add(r.id);
  }
  return { recettes, reserve, erreurs };
}
