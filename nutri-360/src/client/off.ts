/** Open Food Facts : recherche et code-barres. Seuls le texte cherché ou le code du produit quittent l'appareil. */
import type { Aliment } from '../lib/types';
import { incoherence, kcalDe } from '../lib/nutriments';
import { store } from './store';

const CHAMPS = 'code,product_name,product_name_fr,brands,nutriments,serving_quantity';
const n = (x: unknown) => { const v = typeof x === 'string' ? parseFloat(x) : x; return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : undefined; };
/** Une valeur absente reste signalée comme manquante : elle n'est jamais présentée comme un vrai zéro. */
export function lireProduit(p: Record<string, unknown>): Aliment | null {
  const u = (p.nutriments ?? {}) as Record<string, unknown>, nom = String(p.product_name_fr || p.product_name || '').trim(), code = String(p.code ?? ''); if (!nom || !/^\d{6,14}$/.test(code)) return null;
  const v = { p: n(u.proteins_100g), g: n(u.carbohydrates_100g), l: n(u.fat_100g), f: n(u.fiber_100g), a: n(u.alcohol_100g) }, kj = n(u['energy-kj_100g']);
  const m = { p: v.p ?? 0, g: v.g ?? 0, l: v.l ?? 0, f: v.f ?? 0, a: v.a ? v.a * 0.789 : 0 }; const kcal = n(u['energy-kcal_100g']) ?? (kj != null ? kj / 4.184 : undefined);
  const incomplet = [kcal == null && 'énergie', v.p == null && 'protéines', v.g == null && 'glucides', v.l == null && 'lipides', v.f == null && 'fibres'].filter(Boolean) as string[];
  if (kcal == null && (v.p == null || v.g == null || v.l == null)) return { id: `off-${code}`, code, nom, portion: 100, kcal: 0, p: 0, g: 0, l: 0, f: 0, incomplet: ['énergie', 'protéines', 'glucides', 'lipides', 'fibres'] };
  return { id: `off-${code}`, code, nom: nom.slice(0, 90), marque: String(p.brands ?? '').split(',')[0].replace(/^[a-z]{2}:/, '').trim() || undefined, portion: Math.min(1000, Math.round(n(p.serving_quantity) || 100)) || 100, p: m.p, g: m.g, l: m.l, f: m.f, kcal: Math.round(kcal ?? kcalDe(m)), ...(incomplet.length ? { incomplet } : {}) };
}
async function appel(url: string, essais = 2): Promise<Record<string, unknown>> {
  if (navigator.onLine === false) throw new Error('Hors ligne : seuls tes aliments enregistrés et la base intégrée sont disponibles.');
  for (let i = 0; ; i++) {
    let s = 0; try { const r = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(12000) }); s = r.status; if (r.ok || s === 404) return (await r.json()) as Record<string, unknown>; } catch { /* nouvel essai */ }
    if (i + 1 >= essais) throw new Error(s === 429 ? 'Trop de recherches à la suite. Patiente une minute.' : 'Open Food Facts ne répond pas pour le moment. Réessaie, ou saisis l’aliment à la main.');
    await new Promise((f) => setTimeout(f, 900));
  }
}
export async function parCode(code: string): Promise<Aliment | null> {
  const local = store.lister('aliments').find((a) => a.code === code); if (local) return local;
  const r = await appel(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=${CHAMPS}`); return r.status === 1 || r.product ? lireProduit({ code, ...(r.product as object) }) : null;
}
/** Service de recherche actuel d'Open Food Facts, puis l'ancien s'il ne répond pas. */
export async function rechercher(q: string): Promise<Aliment[]> {
  const mots = encodeURIComponent(q.replace(/[^\p{L}\p{N}'’ ]+/gu, ' ').trim()); if (!mots) return []; let l: Record<string, unknown>[];
  try { l = ((await appel(`https://search.openfoodfacts.org/search?q=${mots}&langs=fr&page_size=24&fields=${CHAMPS}`, 1)).hits as typeof l) ?? []; }
  catch { l = ((await appel(`https://world.openfoodfacts.org/cgi/search.pl?search_terms=${mots}&search_simple=1&action=process&json=1&page_size=24&cc=fr&lc=fr&fields=${CHAMPS}`)).products as typeof l) ?? []; }
  const vus = new Set<string>(); return l.map(lireProduit).filter((a) => a != null).filter((a) => { const k = `${a.nom}|${a.marque}|${a.kcal}`; if (vus.has(k) || a.incomplet?.includes('énergie')) return false; vus.add(k); return true; });
}
/** Clé de contrôle GS1 : évite d'interroger la base avec un code mal lu. */
export function codeValide(c: string) { if (!/^(\d{8}|\d{12,14})$/.test(c)) return false; const d = [...c].map(Number), k = d.pop()!; return (10 - (d.reverse().reduce((s, x, i) => s + x * (i % 2 ? 1 : 3), 0) % 10)) % 10 === k; }
export { incoherence };
