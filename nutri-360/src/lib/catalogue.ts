import al from '../generated/aliments.json'; import id from '../generated/idees.json'; import co from '../generated/conversions.json'; import re from '../generated/recettes.json';
import type { Aliment, Conversion, Idee, Recette } from './types';
import { grammesDe } from './quantites';
import { pour, somme } from './nutriments';
export const ALIMENTS = al as Aliment[]; export const IDEES = id as Idee[]; export const CONVERSIONS = co as Conversion[]; export const RECETTES = re as unknown as Recette[];
export const ALIMENT = new Map(ALIMENTS.map((a) => [a.id, a])); export const RECETTE = new Map(RECETTES.map((r) => [r.id, r])); export const IDEE = new Map(IDEES.map((i) => [i.id, i]));
export const nutIdee = (i: Idee) => somme(i.ing.map((x) => pour(ALIMENT.get(x.id)!, x.g)));
/** Ajuste une idée à l'énergie visée (de 0,8 à 1,4 fois) ; ce qui se compte à la pièce (œuf, fruit) ne change pas. */
export function adapter(i: Idee, kcal: number): Idee {
  const fixe = (id: string) => !!ALIMENT.get(id)!.piece || /kiwi|clementine/.test(id), e = (l: Idee['ing']) => l.reduce((t, x) => t + pour(ALIMENT.get(x.id)!, x.g).kcal, 0), v = e(i.ing.filter((x) => !fixe(x.id))), k = v ? Math.min(1.4, Math.max(0.8, (kcal - e(i.ing.filter((x) => fixe(x.id)))) / v)) : 1;
  return { ...i, ing: i.ing.map((x) => (fixe(x.id) ? x : { ...x, g: x.g * k < 30 ? Math.round(x.g * k) : Math.round((x.g * k) / 5) * 5 })) };
}
/** Ingrédients d'une recette en grammes. */
export const ingredientsG = (r: Recette) => r.ingredients.map((l) => ({ ...l, a: ALIMENT.get(l.id)!, g: grammesDe(l, ALIMENT.get(l.id)) }));

export const norm = (s: string) => s.toLowerCase().replace(/œ/g, 'oe').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9%]+/g, ' ').trim();
const rac = (s: string) => norm(s).split(' ').map((m) => (m.length > 3 ? m.replace(/(s|x)$/, '') : m));
export function chercher<T extends { nom: string; mots?: string; marque?: string; favori?: boolean; base?: boolean }>(l: T[], q: string, max = 30): T[] {
  const m = rac(q); if (!m[0]) return [];
  return l.map((a) => {
    const n = rac(a.nom), tout = [...n, ...rac(`${a.mots ?? ''} ${a.marque ?? ''}`)];
    if (!m.every((x) => tout.some((y) => y.startsWith(x)))) return null;
    return { a, s: (n.join(' ') === m.join(' ') ? 0 : n[0].startsWith(m[0]) ? 1 : m.every((x) => n.some((y) => y.startsWith(x))) ? 2 : 3) - (a.favori ? 1.5 : 0) + n.length * 0.05 };
  }).filter((x) => x != null).sort((x, y) => x.s - y.s).slice(0, max).map((x) => x.a);
}
