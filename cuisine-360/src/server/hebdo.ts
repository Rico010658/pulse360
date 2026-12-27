import 'server-only';
import type { Recette } from '../lib/types';
import { APPAREILS, saisonDuMois } from '../lib/types';
import { doublonDe, valider } from '../lib/valider';
import { catalogueComplet, enregistrer, lignes, RESERVE } from './recettes';
import { ecrireConfig, ErreurApi, journal, lireConfig, sql, transaction } from './db';
import { generer, iaConfiguree } from './ia';
import { sauvegarder } from './sauvegarde';

export interface ConfigMaj { nombre: number; publierAuto: boolean; ia: boolean }
export const CONFIG_DEFAUT: ConfigMaj = { nombre: 3, publierAuto: false, ia: true };

/** Mise à jour : recettes de saison tirées de la réserve, puis générées par IA si une clé est configurée. Chaque recette est contrôlée et dédoublonnée. */
export async function miseAJour(declencheur: 'planifiee' | 'manuelle') {
  const auj = new Date().toISOString().slice(0, 10), detail: Record<string, unknown> = { declencheur };
  // Verrou : deux exécutions simultanées ajouteraient les mêmes recettes.
  const libre = await transaction(async (c) => {
    await c.query('select pg_advisory_xact_lock(360361)');
    const v = (await c.query(`select valeur from c360_config where cle='verrou_maj'`)).rows[0]?.valeur as number | undefined;
    if (v && Date.now() - v < 6 * 60_000) return false;
    await c.query(`insert into c360_config values ('verrou_maj',$1) on conflict (cle) do update set valeur=excluded.valeur`, [JSON.stringify(Date.now())]); return true;
  });
  if (!libre) throw new ErreurApi(409, 'Une mise à jour est déjà en cours');
  try {
    const cfg = { ...CONFIG_DEFAUT, ...(await lireConfig<Partial<ConfigMaj>>('maj', {})) };
    const existantes = await catalogueComplet(true), connues = new Set((await lignes()).map((l) => l.id)), saison = saisonDuMois(new Date().getMonth() + 1);
    const ajoutees: Recette[] = [], rejets: { titre: string; raisons: string[] }[] = [];
    const tester = (r: Recette) => { const e = valider(r), d = doublonDe(r, [...existantes, ...ajoutees]); if (d) e.push(`Doublon de « ${d.titre} »`); if (e.length) { rejets.push({ titre: r.titre, raisons: e }); return false; } return true; };
    const usage = await preferences();

    if (cfg.ia && iaConfiguree()) {
      try {
        const compte = APPAREILS.map((a) => `${a.nom} : ${existantes.filter((r) => r.appareils.includes(a.id)).length}`).join(', ');
        const g = await generer(`Propose ${cfg.nombre + 1} nouvelles recettes de saison (${saison}, France), variées, pour une famille de deux adultes et deux enfants. Équilibre les appareils (${compte}) et prévois au moins une recette combinant deux appareils. ${usage}\nTitres déjà présents, à ne pas refaire ni paraphraser :\n${existantes.map((r) => r.titre).join(' ; ')}`, auj);
        rejets.push(...g.rejets);
        for (const r of g.recettes) if (ajoutees.length < cfg.nombre && !connues.has(r.id) && tester(r)) ajoutees.push(r);
        detail.ia = `${g.recettes.length} conformes, ${g.rejets.length} rejetées`;
      } catch (e) { detail.ia = e instanceof Error ? e.message : 'échec'; }
    } else detail.ia = iaConfiguree() ? 'désactivée' : 'aucune clé configurée';

    const libres = RESERVE.filter((r) => !connues.has(r.id)).sort((a, b) => +(b.saisons.includes(saison)) - +(a.saisons.includes(saison)) || +!b.saisons.length - +!a.saisons.length);
    for (const r of libres) { if (ajoutees.length >= cfg.nombre) break; if (r.saisons.length && !r.saisons.includes(saison)) continue; const x = { ...r, ajoutLe: auj }; if (tester(x)) ajoutees.push(x); }
    const statut = cfg.publierAuto ? 'publiee' : 'a_verifier';
    // Les recettes de la réserve sont déjà passées par la relecture du projet : elles suivent le même réglage.
    for (const r of ajoutees) await enregistrer(r, statut);
    await sauvegarder();
    Object.assign(detail, { ajoutees: ajoutees.map((r) => r.titre), rejets, statut, reserveRestante: libres.length - ajoutees.filter((r) => libres.some((l) => l.id === r.id)).length });
    await journal('mise-a-jour', ajoutees.length > 0, detail);
    return detail;
  } catch (e) { await journal('mise-a-jour', false, { ...detail, erreur: e instanceof Error ? e.message : String(e) }).catch(() => {}); throw e; }
  finally { await ecrireConfig('verrou_maj', 0).catch(() => {}); }
}

/** Résumé anonyme des goûts du foyer : catégories les plus souvent en favoris ou cuisinées. */
async function preferences(): Promise<string> {
  const docs = await sql<{ type: string; donnees: Record<string, unknown> }>(`select type, donnees from c360_docs where not supprime and type in ('favori','historique','prefs') limit 500`);
  const cat = new Map((await catalogueComplet()).map((r) => [r.id, r])), n: Record<string, number> = {};
  for (const d of docs) { const r = cat.get(String(d.donnees?.recette ?? '')); if (r) for (const i of [...r.categories, ...r.appareils]) n[i] = (n[i] ?? 0) + 1; }
  const sans = docs.filter((d) => d.type === 'prefs').flatMap((d) => [...((d.donnees.sans as string[]) ?? []), ...((d.donnees.sansAllergenes as string[]) ?? [])]);
  const top = Object.entries(n).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k]) => k);
  return `${top.length ? `Codes les plus appréciés du foyer : ${top.join(', ')}. ` : ''}${sans.length ? `À éviter absolument : ${[...new Set(sans)].join(', ')}.` : ''}`;
}
