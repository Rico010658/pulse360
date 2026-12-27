/** Construit le catalogue à partir de data/ : lit, complète, contrôle, dédoublonne. Échoue à la moindre anomalie. */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { racine } from '../src/lib/texte';
import type { Ingredient, Photo, Recette } from '../src/lib/types';

const R = new URL('..', import.meta.url).pathname;
mkdirSync(R + 'src/generated', { recursive: true }); mkdirSync(R + 'public/data', { recursive: true });

const mois = (t: string) => t.split(',').flatMap((p) => { const [a, b] = p.split('-').map(Number); const o: number[] = []; for (let m = a; ; m = (m % 12) + 1) { o.push(m); if (m === (b ?? a)) break; } return o; });
const ings: Ingredient[] = readFileSync(R + 'data/ingredients.txt', 'utf8').split('\n').filter((l) => l && !l.startsWith('#')).map((l) => {
  const [id, nom, rayon, prix, piece, all, ms, cl, dr, sub] = l.split('|'); const d = (dr ?? '').split(',').map((x) => x.trim());
  return { id, nom, rayon: rayon as 'fl', prix: +prix || 0, ...(piece ? { piece: +piece } : {}), allergenes: all ? all.split(',') : [], ...(ms ? { mois: mois(ms) } : {}),
    cles: (cl ? cl.split(',') : [nom.replace(/^gousse d'/, '')]).map(racine), ...(d.includes('L') ? { liquide: true } : {}), ...(d.includes('P') ? { placard: true } : {}), ...(d.includes('H') ? { herbe: true } : {}),
    ...(d.includes('C') ? { cuit: true } : {}), ...(d.includes('G') ? { legume: true } : {}), substituts: sub ? sub.split(",") : [], usage: 0 };
});
const ids = new Set(ings.map((i) => i.id)); const err: string[] = [];
if (ids.size !== ings.length) err.push('Ingrédients en double dans le référentiel');
for (const i of ings) for (const s of i.substituts) if (!ids.has(s)) err.push(`Substitut inconnu : ${i.id} → ${s}`);
// Fréquence d'emploi : sert à classer les suggestions (« crème » propose la crème liquide avant la crème de marrons).
const corpus = readdirSync(R + 'data/recettes').map((f) => readFileSync(R + 'data/recettes/' + f, 'utf8')).join('\n').split(/[\s,]+/), freq = new Map<string, number>();
for (const m of corpus) freq.set(m, (freq.get(m) ?? 0) + 1);
for (const i of ings) i.usage = freq.get(i.id) ?? 0;
writeFileSync(R + 'src/generated/ingredients.json', JSON.stringify(ings));

const { lireCatalogue } = await import('../src/lib/analyse');
const { valider, similarite, SEUIL_DOUBLON } = await import('../src/lib/valider');
const photos: Record<string, Photo> = existsSync(R + 'data/photos.json') ? JSON.parse(readFileSync(R + 'data/photos.json', 'utf8')) : {};
const recettes: Recette[] = [], reserve: Recette[] = [];
for (const f of readdirSync(R + 'data/recettes').sort()) {
  const x = lireCatalogue(readFileSync(R + 'data/recettes/' + f, 'utf8'), '2026-12-27');
  err.push(...x.erreurs.map((e) => `${f} — ${e}`));
  for (const r of x.recettes) { if (photos[r.id]) r.photo = photos[r.id]; err.push(...valider(r).map((e) => `${f} — ${r.titre} : ${e}`)); (x.reserve.has(r.id) ? reserve : recettes).push(r); }
}
const tout = [...recettes, ...reserve];
for (let i = 0; i < tout.length; i++) for (let j = i + 1; j < tout.length; j++) if (tout[i].id === tout[j].id || similarite(tout[i], tout[j]) >= SEUIL_DOUBLON) err.push(`Doublon : ${tout[i].titre} / ${tout[j].titre}`);
if (err.length) { console.error(`${err.length} anomalie(s)\n` + err.join('\n')); if (!process.argv.includes('--tolerant')) process.exit(1); }
const corps = JSON.stringify(recettes), version = createHash('sha1').update(corps).digest('hex').slice(0, 10);
writeFileSync(R + 'public/data/catalogue.json', `{"version":"${version}","recettes":${corps}}`);
writeFileSync(R + 'public/data/version.json', JSON.stringify({ version, nombre: recettes.length }));
writeFileSync(R + 'src/generated/catalogue.json', corps); writeFileSync(R + 'src/generated/reserve.json', JSON.stringify(reserve));
const n: Record<string, number> = {}; for (const r of recettes) for (const a of r.appareils) n[a] = (n[a] ?? 0) + 1;
console.log(`${recettes.length} recettes, ${reserve.length} en réserve, ${ings.length} ingrédients. Par appareil :`, n, 'Combinées :', recettes.filter((r) => r.appareils.length > 1).length);
