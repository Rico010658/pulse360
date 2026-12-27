import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import catalogue from '../src/generated/catalogue.json';
import reserve from '../src/generated/reserve.json';
import type { Recette } from '../src/lib/types';
import { echelle, formater, texteEtape, alertesPortions, arrondir } from '../src/lib/quantites';
import { filtrer } from '../src/lib/recherche';
import { analyserFrigo, avisSecurite, consommer, type Stock } from '../src/lib/frigo';
import { aAcheter, fusionner, lignesRecette, quantiteAchat } from '../src/lib/courses';
import { proposerMenu, semaine, lundi } from '../src/lib/menus';
import { valider, doublonDe } from '../src/lib/valider';
import { completer, lireLigneIng } from '../src/lib/analyse';
import { INDEX, suggererIngredients, trouverIngredient } from '../src/lib/ingredients';

const R = catalogue as unknown as Recette[], auj = '2026-12-27';
const par = (id: string) => { const r = R.find((x) => x.id === id); if (!r) throw new Error('absente : ' + id); return r; };
const st = (ing: string, q: number | null, u: Stock['u'], x: Partial<Stock> = {}): Stock => ({ id: 's-' + ing, ing, q, u, etat: 'cru', lieu: 'frigo', ...x });

describe('catalogue', () => {
  it('contient au moins 300 recettes, toutes conformes et uniques', () => {
    expect(R.length).toBeGreaterThanOrEqual(300);
    for (const r of [...R, ...(reserve as unknown as Recette[])]) { expect(valider(r), r.titre).toEqual([]); }
    expect(new Set(R.map((r) => r.id)).size).toBe(R.length);
  });
  it('couvre chaque appareil et chaque catégorie', () => {
    for (const a of ['tm', 'ck', 'nj', 'yt', 'pp']) expect(R.filter((r) => r.appareils.includes(a)).length).toBeGreaterThan(20);
    for (const c of ['ape', 'ent', 'via', 'poi', 'leg', 'fec', 'pat', 'sou', 'pla', 'sau', 'des', 'gat', 'pai', 'yao', 'gla', 'enf', 'anti']) expect(R.filter((r) => r.categories.includes(c)).length, c).toBeGreaterThan(8);
  });
  it('annonce honnêtement son origine', () => expect(R.every((r) => r.origine === 'ia')).toBe(true));
  it('allergènes déduits des ingrédients', () => {
    expect(par('bechamel').allergenes).toEqual(['gluten', 'lait']);
    expect(par('moules-marinieres').allergenes).toContain('mollusques');
  });
});

describe('contrôle des appareils', () => {
  const casse = (id: string, f: (r: Recette) => void) => { const r = structuredClone(par(id)); f(r); return valider(r).join(' '); };
  it('refuse un réglage impossible', () => {
    expect(casse('bechamel', (r) => { (r.etapes[0].reglages[0] as { temp: number }).temp = 160; })).toMatch(/TM5 impossible/);
    expect(casse('bechamel', (r) => { (r.etapes[0].reglages[0] as { vitesse: number }).vitesse = 9; })).toMatch(/limitée à 6/);
    expect(casse('poulet-basquaise', (r) => { (r.etapes[3].reglages[0] as { liquide: number }).liquide = 100; })).toMatch(/200 ml/);
    expect(casse('spaghetti-frais-aux-oeufs', (r) => { (r.etapes[1].reglages[0] as { farine: number }).farine = 700; })).toMatch(/HR2375/);
    expect(casse('frites-maison', (r) => { (r.etapes[1].reglages[0] as { temp: number }).temp = 260; })).toMatch(/Ninja/);
    expect(casse('yaourts-nature-express', (r) => { (r.etapes[2].reglages[0] as { heures: number }).heures = 12; })).toMatch(/Express/);
  });
  it('détecte un doublon', () => { const r = { ...structuredClone(par('ratatouille')), id: 'autre', titre: 'La ratatouille' }; expect(doublonDe(r, R)?.id).toBe('ratatouille'); });
});

describe('portions', () => {
  it('recalcule les quantités', () => {
    const r = par('risotto-aux-champignons'), l = r.ingredients.find((x) => x.id === 'riz-arborio')!;
    expect(echelle(l, 6 / 4).q).toBe(480); expect(formater(echelle(l, 2 / 4).q, 'g')).toBe('160 g');
    expect(formater(1500, 'ml')).toBe('1,5 L'); expect(formater(0.5, '')).toBe('½'); expect(formater(1.5, 'cs')).toBe('1½ c. à s.'); expect(arrondir(233, 'g')).toBe(235);
  });
  it('ne multiplie jamais durées, températures ni vitesses', () => {
    expect(texteEtape('Prélever [[50 g]] et cuire 8 min à 90 °C', 2)).toBe('Prélever 100 g et cuire 8 min à 90 °C');
    expect(alertesPortions(par('blanquette-de-veau'), 8).join()).toMatch(/ne se multiplient pas/);
  });
  it('alerte sur les capacités', () => {
    expect(alertesPortions(par('spaghetti-frais-aux-oeufs'), 8).join()).toMatch(/500 g maximum/);
    expect(alertesPortions(par('spaghetti-frais-aux-oeufs'), 1).join()).toMatch(/minimum de 200 g/);
    expect(alertesPortions(par('risotto-aux-champignons'), 12).join()).toMatch(/Cookeo/);
  });
});

describe('recherche', () => {
  it('ignore accents et pluriels', () => { expect(filtrer(R, { texte: 'boeufs carotte' })[0].id).toBe('boeuf-carottes'); });
  it('cumule les critères', () => {
    const x = filtrer(R, { appareils: ['ck'], avec: ['blanc-poulet'], sans: ['creme'], cuissonMax: 15, budget: [1, 2] });
    expect(x.length).toBeGreaterThan(0);
    for (const r of x) { expect(r.appareils).toContain('ck'); const i = r.ingredients.map((l) => l.id); expect(i).toContain('blanc-poulet'); expect(i).not.toContain('creme'); expect(r.cuisson).toBeLessThanOrEqual(15); }
  });
  it('exclut un allergène', () => expect(filtrer(R, { sansAllergenes: ['lait'] }).every((r) => !r.allergenes.includes('lait'))).toBe(true));
});

describe('mon frigo', () => {
  const stock = [st('pdt', 2000, 'g')];
  it('classe en trois groupes et liste les manques', () => {
    const res = analyserFrigo(R, stock, { auj });
    expect(res.find((x) => x.recette.id === 'frites-maison')?.groupe).toBe('immediat');
    const purée = res.find((x) => x.recette.id === 'puree-de-pommes-de-terre');
    expect(purée?.manque.map((m) => m.ligne.id).sort()).toEqual(['beurre', 'lait']); expect(purée?.groupe).toBe('presque');
    const sub = analyserFrigo(R, [st('patate-douce', 2000, 'g')], { auj }).find((x) => x.recette.id === 'frites-maison');
    expect(sub?.groupe).toBe('alternative'); expect(sub?.substitutions[0].par).toBe('patate-douce');
  });
  it('signale une quantité insuffisante', () => {
    const x = analyserFrigo([par('frites-maison')], [st('pdt', 400, 'g')], { auj })[0];
    expect(x.manque[0].raison).toBe('insuffisant'); expect(Math.round(x.manque[0].ligne.q!)).toBe(600);
  });
  it('distingue cru et cuit', () => {
    const cuit = analyserFrigo(R, [st('blanc-poulet', 600, 'g', { etat: 'cuit', prepareLe: '2026-12-26' })], { auj }).map((x) => x.recette);
    expect(cuit.length).toBeGreaterThan(0);
    expect(cuit.every((r) => r.ingredients.some((l) => ['poulet-cuit', 'viande-cuite', 'jambon'].includes(l.id)))).toBe(true);
    expect(cuit.some((r) => r.ingredients.some((l) => l.id === 'blanc-poulet'))).toBe(false);
  });
  it('écarte les aliments à risque', () => {
    expect(avisSecurite(st('poulet-cuit', 1, 'g', { etat: 'cuit', prepareLe: '2026-12-22' }), auj).niveau).toBe('stop');
    expect(avisSecurite(st('steak-hache', 1, 'g', { date: '2026-12-26' }), auj).niveau).toBe('stop');
    expect(avisSecurite(st('riz', 1, 'g', { date: '2026-12-01', typeDate: 'DDM' }), auj).niveau).toBe('ok');
    expect(analyserFrigo(R, [st('poulet-cuit', 900, 'g', { etat: 'cuit', prepareLe: '2026-12-20' })], { auj })).toEqual([]);
  });
  it('déduit ce qui a été cuisiné', () => expect(consommer(par('frites-maison'), 4, [st('pdt', 1500, 'g')])[0].q).toBe(500));
});

describe('courses', () => {
  it('fusionne, déduit le stock une seule fois et classe', () => {
    let l = fusionner([], lignesRecette(par('frites-maison'), 4), 'Frites');
    const m = fusionner(l, lignesRecette(par('puree-de-pommes-de-terre'), 4), 'Purée');
    l = [...new Map([...l, ...m].map((c) => [c.id, c])).values()];
    const pdt = aAcheter(l, [st('pdt', 500, 'g')], auj).find((x) => x.ing === 'pdt')!;
    expect(pdt.q).toBe(2000); expect(pdt.achat).toBe(1500); expect(pdt.recettes).toEqual(['Frites', 'Purée']); expect(pdt.rayon).toBe('fl');
    expect(l.some((x) => x.ing === 'eau' || x.ing === 'sel')).toBe(false);
  });
  it('mélange pièces et grammes', () => { const x = fusionner(fusionner([], [{ id: 'carotte', q: 2, u: '' }], 'A'), [{ id: 'carotte', q: 280, u: 'g' }], 'B')[0]; expect(x.q).toBe(500); expect(x.u).toBe('g'); });
  it('arrondit les pièces', () => expect(quantiteAchat({ achat: 1.5, uAchat: '' })).toBe(2));
});

describe('planning et saisie', () => {
  it('propose 14 repas variés sans répétition', () => {
    const m = proposerMenu(R, semaine(lundi(new Date(2026, 11, 30))), { portions: 4, appareils: ['tm', 'ck', 'nj', 'yt', 'pp'], enfants: true, graine: 'x' });
    expect(m).toHaveLength(14); expect(new Set(m.map((x) => x.recette)).size).toBe(14);
    expect(m.filter((x) => par(x.recette).categories.includes('poi')).length).toBeGreaterThanOrEqual(2);
    for (const x of m) { const r = par(x.recette); expect(!r.saisons.length || r.saisons.includes('Hiver'), r.titre).toBe(true); }
  });
  it('comprend une saisie libre', () => {
    expect(lireLigneIng('250 g de farine')).toEqual({ id: 'farine', q: 250, u: 'g' });
    expect(lireLigneIng("2 gousses d'ail")).toEqual({ id: 'ail', q: 2, u: '' });
    expect(lireLigneIng("1,5 L de lait")).toEqual({ id: 'lait', q: 1500, u: 'ml' });
    expect(lireLigneIng("2 cuillères à soupe d'huile d'olive")).toEqual({ id: 'huile-olive', q: 2, u: 'cs' });
    expect(lireLigneIng('20 cl de crème liquide entière')).toEqual({ id: 'creme', q: 200, u: 'ml' });
    expect(lireLigneIng('3 fruits de la passion')?.id).toBe('x:fruits-de-la-passion');
    expect(trouverIngredient('pommes de terre')?.id).toBe('pdt'); expect(trouverIngredient('oeufs')?.id).toBe('oeuf'); expect(INDEX.size).toBeGreaterThan(250);
  });
  it('complète un brouillon', () => {
    const r = completer({ titre: 'Test', categories: ['pla'], prep: 5, difficulte: 1, ajoutLe: auj, ingredients: [{ id: 'riz', q: 300, u: 'g' }, { id: 'eau', q: 450, u: 'ml' }], etapes: [{ texte: 'Mettre le riz et l’eau.', reglages: [{ app: 'ck', mode: 'pression', min: 6 }] }, { texte: 'Servir.', reglages: [] }] });
    expect(r.appareils).toEqual(['ck']); expect(r.etapes[0].ing).toEqual(['riz', 'eau']); expect(valider(r)).toEqual([]);
  });
});

describe('suggestions', () => {
  it('propose d’abord les produits courants', () => {
    expect(suggererIngredients('crème')[0].id).toMatch(/^creme-(liquide|fraiche|epaisse)|^creme$/);
    expect(suggererIngredients('poulet').slice(0, 2).map((i) => i.id)).toContain('blanc-poulet');
    expect(suggererIngredients('riz')[0].id).toMatch(/^riz/);
  });
});

describe('photos', () => {
  it('ont toutes un fichier, une licence libre et une source', () => {
    const photos = JSON.parse(readFileSync('data/photos.json', 'utf8')) as Record<string, { url: string; licence: string; source: string }>;
    for (const p of Object.values(photos)) { expect(existsSync('public' + p.url)).toBe(true); expect(p.licence).toMatch(/^(CC0 1\.0|Domaine public)$/); expect(p.source).toMatch(/^https:/); }
  });
});
