/** Construit les données embarquées (aliments, recettes chiffrées, idées) et refuse toute incohérence. */
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { kcalDe } from '../src/lib/nutriments';
import { grammesDe } from '../src/lib/quantites';
import type { Aliment, Conversion, Idee, Recette } from '../src/lib/types';

const R = new URL('..', import.meta.url).pathname;
const lignes = (f: string) => readFileSync(R + 'data/' + f, 'utf8').split('\n').filter((l) => l.trim() && !l.startsWith('#')).map((l) => l.split('|'));
const err: string[] = [], n = (x?: string) => (x ? +x : 0);
const macros = (id: string, [p, g, l, f, a]: (string | undefined)[]) => {
  const m = { p: n(p), g: n(g), l: n(l), f: n(f), ...(n(a) ? { a: n(a) } : {}) };
  if (Object.values(m).some((v) => !Number.isFinite(v) || v < 0) || m.p + m.g + m.l + m.f > 103) err.push(`Macros impossibles : ${id}`);
  return { ...m, kcal: Math.round(kcalDe(m)) };
};

// Les valeurs officielles de Ciqual l'emportent ; une case vide garde la valeur de départ.
const officiel = new Map(lignes('ciqual.txt').map(([id, code, , ...m]) => [id, { code, m }])), utilises = new Set<string>();
const valeurs = (id: string, depart: string[]) => { const o = officiel.get(id); if (!o) return macros(id, depart); utilises.add(id); return { ...macros(id, Array.from({ length: 5 }, (_, i) => o.m[i] || depart[i])), ciqual: o.code }; };
const nut = new Map(lignes('nutrition.txt').map(([id, ...m]) => [id, valeurs(id, m)]));
const aliments: Aliment[] = lignes('ingredients.txt').map(([id, nom, rayon, prix, piece, , , cles, dr, sub]) => {
  const m = nut.get(id); if (!m) err.push(`Nutrition absente : ${id}`);
  const d = (dr ?? '').split(',');
  return { id, nom: nom.charAt(0).toUpperCase() + nom.slice(1), ...m!, rayon: rayon as Aliment['rayon'], prix: n(prix), ...(piece ? { piece: +piece } : {}), portion: piece ? +piece : d.includes('P') ? 10 : 100,
    etat: d.includes('C') ? 'cuit' as const : ['bo', 'po'].includes(rayon) || /^(riz|pates|quinoa|boulgour|semoule|polenta|lentilles|pois-c|lasagnes)/.test(id) ? 'cru' as const : undefined,
    mots: cles || undefined, ...(d.includes('P') ? { placard: true } : {}), ...(d.includes('G') ? { legume: true } : {}), ...(sub ? { sub: sub.split(',') } : {}), base: true };
});
aliments.push(...lignes('aliments.txt').map(([id, nom, p, g, l, f, a, portion, lp, etat, mots]) => ({ id, nom, ...valeurs(id, [p, g, l, f, a]), portion: +portion, lp, etat: (etat || undefined) as 'cuit' | undefined, mots: mots || undefined })));
for (const id of officiel.keys()) if (!utilises.has(id)) err.push(`ciqual.txt : ${id} ne correspond à aucun aliment`);
const INDEX = new Map(aliments.map((a) => [a.id, a]));
if (INDEX.size !== aliments.length) err.push('Identifiants d’aliments en double');

const brutes = JSON.parse(readFileSync(R + 'data/catalogue.json', 'utf8')) as Recette[];
mkdirSync(R + 'public/photos', { recursive: true });
const recettes = brutes.map((r) => {
  const t = { p: 0, g: 0, l: 0, f: 0, a: 0 }; let masse = 0, prix = 0;
  for (const i of r.ingredients) {
    const al = INDEX.get(i.id); if (!al) { err.push(`${r.titre} : ingrédient inconnu ${i.id}`); continue; }
    const gr = grammesDe(i, al); masse += gr; prix += al.piece ? (gr / al.piece) * al.prix! : (gr / 1000) * al.prix!;
    for (const k of ['p', 'g', 'l', 'f'] as const) t[k] += (al[k] * gr) / 100;
    // L'alcool d'une cuisson s'évapore en grande partie : on en garde 25 % si la recette cuit, 100 % sinon.
    t.a += ((al.a ?? 0) * gr) / 100 * (r.cuisson > 10 ? 0.25 : 1);
  }
  const k = 1 / r.portions, nu = { p: t.p * k, g: t.g * k, l: t.l * k, f: t.f * k, a: t.a * k };
  const x = (v: number) => Math.round(v * 10) / 10;
  if (r.photo) { const f = r.photo.url.split('/').pop()!, src = R + '../cuisine-360/public/photos/' + f; if (existsSync(src)) copyFileSync(src, R + 'public/photos/' + f); else if (!existsSync(R + 'public/photos/' + f)) err.push(`Photo absente : ${f}`); r.photo.url = 'photos/' + f; }
  const { source: _s, ajoutLe: _a, budget: _b, ...reste } = r as Recette & Record<string, unknown>;
  return { ...reste, nut: { kcal: Math.round(kcalDe(nu)), p: x(nu.p), g: x(nu.g), l: x(nu.l), f: x(nu.f) }, masse: Math.round(masse * k), prix: Math.round(prix * k * 100) / 100 };
});
const idees: Idee[] = lignes('idees.txt').map(([genre, titre, min, ing, consigne]) => ({
  id: 'i-' + titre.toLowerCase().normalize('NFD').replace(/[^a-z]+/g, '-'), genre: genre as 'pd' | 'co', titre, min: +min, consigne,
  ing: ing.split(',').map((x) => { const [id, g] = x.split(':'); if (!INDEX.has(id)) err.push(`${titre} : ${id} inconnu`); return { id, g: +g }; }),
}));
const conversions: Conversion[] = lignes('conversions.txt').map(([id, k, nom]) => ({ id, k: +k, nom }));

if (err.length) { console.error(err.join('\n')); process.exit(1); }
mkdirSync(R + 'src/generated', { recursive: true });
const ecrire = (f: string, d: unknown) => writeFileSync(R + `src/generated/${f}.json`, JSON.stringify(d));
ecrire('aliments', aliments); ecrire('recettes', recettes); ecrire('idees', idees); ecrire('conversions', conversions);
// Moteur de lecture des codes-barres, servi par l'application elle-même (aucun CDN).
mkdirSync(R + 'public/wasm', { recursive: true });
copyFileSync(R + 'node_modules/zxing-wasm/dist/reader/zxing_reader.wasm', R + 'public/wasm/zxing_reader.wasm');
console.log(`${aliments.length} aliments, ${recettes.length} recettes, ${idees.length} idées`);
