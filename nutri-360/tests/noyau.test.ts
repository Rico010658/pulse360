import { describe, expect, it } from 'vitest';
import { metabolisme, depense, base, cible, progressive, typeJour, projection, poidsReference, kcalActivite } from '../src/lib/besoins';
import { kcalDe, pour, somme, incoherence } from '../src/lib/nutriments';
import { partage, grammesDe, versCuit, versCru, texteEtape } from '../src/lib/quantites';
import { fusionner, dedoublonner, filtrer } from '../src/lib/fusion';
import { lisser, pente, stagnation, imc, pesees } from '../src/lib/tendance';
import { plus, lundi, estJour } from '../src/lib/dates';
import { genererMenu, listeCourses, proposer, estPoisson, sansViande, idPrevu, pateNature, RESTES, kcalMoment, budgetDe } from '../src/lib/menus';
import { ALIMENT, ALIMENTS, CONVERSIONS, RECETTE, RECETTES, chercher, ingredientsG, adapter, nutIdee, IDEE } from '../src/lib/catalogue';
import { calculer, recuperation, type Brut } from '../src/lib/etat';
import { bilan, conseils, csv, repondre, vigilance, habitudes } from '../src/lib/coach';
import type { Activite, Entree, Jour, Mesure, Profil, SanteJour } from '../src/lib/types';

// Profil fictif, sans rapport avec une personne réelle.
export const P: Profil = { id: 'moi', sexe: 'h', age: 40, ageLe: '2026-01-01', taille: 175, poidsInitial: 100, debut: '2026-01-01', final: 80, etapes: [], niveau: 'leger', rythme: 'modere', mode: 'auto', sans: [], allergenes: [], appareils: ['tm', 'ck', 'nj', 'yt', 'pp'], adultes: 2, enfants: 2, appetitEnfants: [0.5, 0.7], budget: 130, tempsSemaine: 45, eau: 2000 };
const AUJ = '2026-06-15', ent = (kcal: number, moment: Entree['moment'], x: Partial<Entree> = {}): Entree => ({ id: Math.random() + '', moment, nom: 'x', qte: 100, kcal, p: 30, g: 50, l: 15, f: 8, ...x });
const jourDe = (id: string, kcal: number): Jour => ({ id, eau: 0, entrees: [ent(kcal * 0.3, 'pd'), ent(kcal * 0.4, 'dej'), ent(kcal * 0.3, 'din')] });
const pes = (de: string, n: number, f: (i: number) => number): Mesure[] => Array.from({ length: n }, (_, i) => ({ id: 'm' + i, date: plus(de, i), poids: f(i), source: 'manuel' }));
const brut = (o: Partial<Brut> = {}): Brut => ({ profil: P, jours: new Map(), mesures: [], sante: [], activites: [], fringales: [], ...o });

describe('besoins', () => {
  it('Mifflin-St Jeor : valeurs calculées à la main', () => { expect(metabolisme('h', 100, 175, 40)).toBe(1898.75); expect(metabolisme('f', 70, 165, 35)).toBe(700 + 1031.25 - 175 - 161); });
  it('dépense par formule puis cible modérée à −15 %', () => {
    const d = depense(P, 100, AUJ, new Map(), [], []); expect(d.kcal).toBe(Math.round(1898.75 * 1.45)); expect(d.confiance).toBe('faible');
    const b = base(P, d, 100); expect(b.kcal).toBe(2340); expect(b.deficit).toBe(413); const c = cible(P, 100, b, b.kcal, 'repos');
    expect(c.p).toBe(Math.round(poidsReference(100, 175) * 1.6)); expect(Math.abs(kcalDe(c) - c.kcal)).toBeLessThan(10);
  });
  it('déficit plafonné à 600 kcal et jamais sous le métabolisme de base', () => {
    for (const kg of [70, 85, 100, 130, 180]) for (const niveau of ['sedentaire', 'actif'] as const) { const p = { ...P, niveau, rythme: 'soutenu' as const, final: 60 }, d = depense(p, kg, AUJ, new Map(), [], []), b = base(p, d, kg); expect(b.deficit).toBeLessThanOrEqual(601); expect(b.kcal).toBeGreaterThanOrEqual(Math.min(d.bmr, d.kcal) - 6); expect(b.kcal).toBeGreaterThanOrEqual(1600); }
  });
  it('objectif atteint : retour au maintien', () => { const d = depense(P, 80, AUJ, new Map(), [], []); expect(base(P, d, 80)).toMatchObject({ phase: 'maintien', deficit: expect.any(Number) }); expect(Math.abs(base(P, d, 80).kcal - d.kcal)).toBeLessThanOrEqual(5); });
  it('la dépense s’ajuste au bilan réel, bornée à ±20 %', () => {
    const jours = new Map(Array.from({ length: 28 }, (_, i) => plus(AUJ, -1 - i)).map((d) => [d, jourDe(d, 2300)])), m = pes(plus(AUJ, -27), 28, (i) => 100 - (0.35 * i) / 7), d = depense(P, 100, AUJ, jours, m, []);
    expect(d.bilan).toBe(2300 + 385); expect(d.joursBilan).toBe(28);
    const faux = new Map([...jours].map(([k]) => [k, jourDe(k, 1100)])); expect(depense(P, 100, AUJ, faux, m, []).kcal).toBeGreaterThanOrEqual(Math.round(d.formule * 0.85));
  });
  it('une montre délirante est ignorée ou amortie', () => { const m = Array.from({ length: 14 }, (_, i) => ({ date: plus(AUJ, -1 - i), kcal: 9000 })); expect(depense(P, 100, AUJ, new Map(), [], m).montre).toBeUndefined(); });
  it('le sport ajoute un forfait, pas les calories brûlées', () => {
    const a = (min: number, kcal: number): Activite => ({ id: 'a' + min, debut: '2026-06-15T08:00:00', min, sport: 'course', source: 'garmin', kcal });
    const x = calculer(brut({ activites: [a(45, 300)] }), new Date('2026-06-15T18:00')), y = calculer(brut({ activites: [a(45, 1500)] }), new Date('2026-06-15T18:00')); expect(x.cible.kcal).toBe(y.cible.kcal); expect(x.cible.kcal - x.cible.base).toBe(100); expect(typeJour([a(90, 900)])).toBe('grosse'); expect(typeJour([])).toBe('repos');
  });
  it('la cible évolue par pas de 100 kcal par semaine', () => { expect(progressive({ date: '2026-06-01', kcal: 2300 }, 1900, '2026-06-08').kcal).toBe(2200); expect(progressive({ date: '2026-06-01', kcal: 2300 }, 1900, '2026-06-05').kcal).toBe(2300); });
  it('projection prudente et calories nettes', () => { expect(projection(100, 90, 0, AUJ)).toBeNull(); expect(projection(100, 99, 400, AUJ)).toBe(plus(AUJ, 23)); expect(kcalActivite(8, 100, 60)).toBe(700); });
});
describe('nutrition et quantités', () => {
  it('facteurs européens', () => { expect(kcalDe({ p: 10, g: 10, l: 10, f: 10, a: 1 })).toBe(197); expect(pour(ALIMENT.get('oeuf')!, 200).p).toBeCloseTo(ALIMENT.get('oeuf')!.p * 2); expect(somme([]).kcal).toBe(0); });
  it('repère une étiquette incohérente', () => { expect(incoherence({ kcal: 50, p: 20, g: 20, l: 20, f: 0 })).toMatch(/énergie/); expect(incoherence({ kcal: 165, p: 31, g: 0, l: 3.6, f: 0 })).toBeNull(); });
  it('toutes les fiches intégrées sont cohérentes', () => { for (const a of ALIMENTS) { expect(a.p + a.g + a.l + a.f, a.id).toBeLessThanOrEqual(101); expect(Math.abs(kcalDe(a) - a.kcal), a.id).toBeLessThan(a.a || /vin|biere|rhum|cognac|kirsch|marsala/.test(a.id) ? 400 : 12); } });
  it('toutes les recettes ont une nutrition cohérente avec leurs ingrédients', () => { for (const r of RECETTES) { const cuit = r.cuisson > 10 ? 0.25 : 1, kcal = ingredientsG(r).reduce((t, l) => t + (kcalDe({ ...l.a, a: (l.a.a ?? 0) * cuit }) * l.g) / 100, 0); expect(Math.abs(kcal / r.portions - r.nut.kcal), r.id).toBeLessThan(Math.max(6, r.nut.kcal * 0.03)); } });
  it('peser cru ou cuit donne la même énergie à 8 % près', () => { for (const [cru, cuit] of [['riz', 'a-riz-cuit'], ['pates', 'a-pates-cuites'], ['semoule', 'a-semoule-cuite'], ['quinoa', 'a-quinoa-cuit'], ['boulgour', 'a-boulgour-cuit'], ['lentilles-vertes', 'a-lentilles'], ['blanc-poulet', 'a-poulet']]) { const k = CONVERSIONS.find((x) => x.id === cru)!.k, r = (ALIMENT.get(cuit)!.kcal * k) / ALIMENT.get(cru)!.kcal; expect(r, cru).toBeGreaterThan(0.92); expect(r, cru).toBeLessThan(1.08); } });
  it('cru et cuit sont réversibles', () => { const c = CONVERSIONS.find((x) => x.id === 'riz')!; expect(versCuit(100, c)).toBeCloseTo(235); expect(versCru(164.5, c)).toBeCloseTo(70); });
  it('part personnelle et parts des enfants', () => { const r = RECETTES[0], a = partage(r, P, r.nut.kcal), b = partage(r, P, r.nut.kcal * 9); expect(a.moi).toBe(1); expect(a.autres).toBeCloseTo(2.2); expect(a.total).toBeCloseTo(3.2); expect(b.moi).toBe(1.5); expect(b.autres).toBeCloseTo(a.autres); });
  it('unités et étapes', () => { expect(grammesDe({ id: 'huile-olive', q: 1, u: 'cs' })).toBe(14); expect(texteEtape('Ajoute [[200 g]] de riz et [[3]] œufs', 1.5)).toBe('Ajoute 300 g de riz et 4,5 œufs'); });
  it('recherche tolérante aux accents, aux pluriels et aux ligatures', () => { expect(chercher(ALIMENTS, 'oeufs')[0].nom).toMatch(/uf/i); expect(chercher(ALIMENTS, 'pates').length).toBeGreaterThan(0); expect(chercher(ALIMENTS, 'zzzz')).toEqual([]); });
});
describe('fusion des sources', () => {
  const s = (source: SanteJour['source'], o: Partial<SanteJour>): SanteJour => ({ id: `${source}|${AUJ}`, date: AUJ, source, maj: '', ...o });
  it('ne somme jamais Garmin et Apple', () => { const f = fusionner([s('apple', { pas: 9800, vfc: 40 }), s('garmin', { pas: 10000 })]).get(AUJ)!; expect(f.v.pas).toBe(10000); expect(f.v.vfc).toBe(40); expect(f.de).toEqual({ pas: 'garmin', vfc: 'apple' }); });
  it('le sommeil vient en bloc d’une seule source', () => { const f = fusionner([s('garmin', { sommeil: 400 }), s('apple', { sommeil: 430, profond: 90 })]).get(AUJ)!; expect(f.v).toEqual({ sommeil: 400 }); });
  it('une séance présente dans deux sources n’apparaît qu’une fois', () => {
    const g: Activite = { id: 'g', idExterne: '1', debut: '2026-06-15T10:00:00Z', min: 50, sport: 'course', source: 'garmin', kcal: 500 }, a: Activite = { id: 'a', debut: '2026-06-15T10:01:00Z', min: 48, sport: 'course', source: 'apple', fcMoy: 150 }, m: Activite = { id: 'm', debut: '2026-06-15T18:00:00Z', min: 30, sport: 'course', source: 'manuel' };
    const l = dedoublonner([a, g, m]); expect(l).toHaveLength(2); expect(l[1]).toMatchObject({ id: 'g', kcal: 500, fcMoy: 150, aussi: ['apple'] });
  });
  it('les données non choisies sont retirées', () => { expect(filtrer(s('garmin', { pas: 1, stress: 30 }), ['pas']).stress).toBeUndefined(); });
});
describe('tendance', () => {
  it('pente exacte et refus de conclure trop tôt', () => { expect(pente(pesees(pes(plus(AUJ, -27), 28, (i) => 100 - i * 0.1)), AUJ)).toBeCloseTo(-0.7); expect(pente(pesees(pes(plus(AUJ, -5), 6, () => 100)), AUJ)).toBeNull(); });
  it('un pic d’eau ne fait presque pas bouger la tendance', () => { const l = lisser(pesees(pes('2026-06-01', 15, (i) => (i === 14 ? 102 : 100)))); expect(l.at(-1)!.tendance).toBeLessThan(100.3); });
  it('stagnation et IMC', () => { expect(stagnation(pesees(pes(plus(AUJ, -27), 28, (i) => 90 + (i % 2) * 0.5)), AUJ)).toBe(true); expect(imc(100, 200)).toBe(25); });
  it('dates civiles', () => { expect(lundi('2026-06-14')).toBe('2026-06-08'); expect(plus('2026-03-28', 2)).toBe('2026-03-30'); expect(estJour('2026-02-30')).toBe(false); });
});
describe('menus', () => {
  const lun = '2026-06-15', sem = Array.from({ length: 7 }, (_, i) => plus(lun, i)), m = genererMenu({ p: P, stock: [], graine: 't' }, sem, 2300, [], 130);
  it('couvre 28 repas, sans doublon, avec poisson, végétal et restes', () => { expect(m).toHaveLength(28); expect(new Set(m.map((x) => x.id)).size).toBe(28); const pl = m.filter((x) => RECETTE.has(x.ref) && !x.reste); expect(new Set(pl.map((x) => x.ref)).size).toBe(pl.length); expect(pl.filter((x) => estPoisson(RECETTE.get(x.ref)!)).length).toBeGreaterThanOrEqual(2); expect(pl.filter((x) => sansViande(RECETTE.get(x.ref)!)).length).toBeGreaterThanOrEqual(3); expect(m.filter((x) => x.reste)).toHaveLength(2); });
  it('respecte les repas gardés, les appareils et les exclusions', () => { const g = m[1]; expect(genererMenu({ p: P, stock: [], graine: 'u' }, sem, 2300, [g]).some((x) => x.id === g.id)).toBe(false); for (const x of proposer({ p: { ...P, appareils: ['nj'], allergenes: ['poisson'], sans: ['oignon'] }, stock: [], date: lun }, 700)) { expect(x.r.appareils.every((a) => a === 'nj')).toBe(true); expect(x.r.allergenes).not.toContain('poisson'); expect(x.r.ingredients.some((l) => l.id === 'oignon')).toBe(false); } });
  it('ni pâtes nature, ni restes à acheter, ni petit-déjeuner sous-dimensionné, sur 20 semaines', () => {
    for (let g = 0; g < 20; g++) { const stock = g % 2 ? [] : ['courgette', 'oeuf', 'riz', 'emmental'].filter((i) => ALIMENT.has(i)).map((id) => ({ id, nom: id })) as never[], x = genererMenu({ p: P, stock, graine: 'g' + g }, sem, 2340, [], 130); for (const y of x) { const r = RECETTE.get(y.ref); if (r) { expect(pateNature(r), r.id).toBe(false); expect(r.ingredients.some((l) => RESTES.test(l.id)), r.id).toBe(false); } }
      for (const d of sem) { const k = x.filter((y) => y.date === d).reduce((t, y) => { const r = RECETTE.get(y.ref); return t + (r ? r.nut.kcal * partage(r, P, kcalMoment(y.moment, 2340)).moi : nutIdee(adapter(IDEE.get(y.ref)!, kcalMoment(y.moment, 2340))).kcal); }, 0); expect(k, `${g} ${d}`).toBeGreaterThan(2340 * 0.85); expect(k, `${g} ${d}`).toBeLessThan(2340 * 1.12); }
      expect(budgetDe(listeCourses(x, P, 2340, stock)), 'budget ' + g).toBeLessThanOrEqual(130); }
  });
  it('la liste de courses déduit le stock et ne compte pas deux fois les restes', () => {
    const r = RECETTES.find((x) => x.id === 'boeuf-bourguignon')!, un = [{ id: idPrevu(lun, 'din'), date: lun, moment: 'din' as const, ref: r.id }], q = (l: ReturnType<typeof listeCourses>) => l.find((c) => c.id === 'boeuf-braiser')!.g!;
    const a = q(listeCourses(un, P, 2300, [])); expect(q(listeCourses([...un, { id: idPrevu(plus(lun, 1), 'dej'), date: plus(lun, 1), moment: 'dej', ref: r.id, reste: un[0].id }], P, 2300, []))).toBe(a); expect(q(listeCourses(un, P, 2300, [{ id: 'boeuf-braiser', g: 200 }]))).toBeCloseTo(a - 200, 0); expect(listeCourses(un, P, 2300, [{ id: 'boeuf-braiser', g: null }]).some((c) => c.id === 'boeuf-braiser')).toBe(false);
  });
});
describe('coach et bilan', () => {
  const soir = new Date('2026-06-15T21:00');
  it('ne culpabilise pas et ne propose pas de compenser', () => { const e = calculer(brut({ jours: new Map([[AUJ, jourDe(AUJ, 4000)]]) }), soir), t = conseils(e).map((c) => c.texte).join(' '); expect(t).toMatch(/sans sauter de repas/); });
  it('alerte sur une perte trop rapide et des apports trop bas', () => { const e = calculer(brut({ mesures: pes(plus(AUJ, -27), 28, (i) => 100 - i * 0.25) }), soir); expect(vigilance(e)?.id).toBe('rapide'); const j = new Map([1, 2, 3].map((i) => [plus(AUJ, -i), { ...jourDe(plus(AUJ, -i), 900), complet: true }])); expect(vigilance(calculer(brut({ jours: j }), soir))?.id).toBe('peu'); });
  it('répond aux questions du cahier des charges, et avoue ses limites', () => {
    const e = calculer(brut(), soir), q = (s: string) => repondre(s, e).texte; expect(q('Je vais manger à la pizzeria ce soir')).toMatch(/Pizzeria/); expect(q('je stagne depuis 3 semaines')).toMatch(/pesées/); expect(q('remplacer les chips')).toMatch(/Pop-corn/); expect(q('comment stabiliser mon poids')).toMatch(/paliers/); expect(repondre('j’ai une fringale', e).action).toBe('fringale'); expect(q('j’ai trop mangé, je me sens nul')).toMatch(/Pas de compensation/); expect(q('je veux faire un jeûne de 5 jours')).toMatch(/muscle/); expect(q('je me fais vomir')).toMatch(/3114/); expect(q('capitale du Pérou')).toMatch(/pas de réponse fiable/);
  });
  it('récupération : comparée à la moyenne personnelle', () => { const f = fusionner(Array.from({ length: 20 }, (_, i) => ({ id: 'x' + i, date: plus(AUJ, -i), source: 'garmin' as const, maj: '', vfc: i ? 50 : 35, fcRepos: i ? 55 : 63, sommeil: i ? 440 : 300 }))); expect(recuperation(f, AUJ).niveau).toBe('bas'); expect(recuperation(f, plus(AUJ, -1)).niveau).toBe('bon'); expect(recuperation(new Map(), AUJ).niveau).toBe('inconnu'); });
  it('bilan hebdomadaire', () => { const l = '2026-06-08', e = calculer(brut({ jours: new Map(Array.from({ length: 7 }, (_, i) => plus(l, i)).map((d) => [d, jourDe(d, 2200)])), mesures: pes('2026-06-01', 14, (i) => 100 - i * 0.05) }), soir), b = bilan(e, l); expect(b.jours).toBe(7); expect(b.kcal).toBeCloseTo(2200); expect(b.dPoids!).toBeLessThan(0); expect(habitudes(e).n).toBe(7); });
  it('CSV lisible par Excel français, formules neutralisées', () => { expect(csv(['A'], [[1.256], ['=1+1'], ['a;b'], [undefined]])).toBe("\uFEFFA\r\n1,26\r\n'=1+1\r\n\"a;b\"\r\n"); });
});
