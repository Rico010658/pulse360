import { z } from 'zod';
import { corps, route } from '@/server/api';
import { exiger } from '@/server/auth';
import { sql } from '@/server/db';
import { BASE, enregistrer, lignes, zRecette } from '@/server/recettes';
export const GET = route(async () => { await exiger('admin'); return { lignes: await lignes() }; });
export const PUT = route(async (req) => { await exiger('admin'); const b = await corps(req, z.object({ recette: zRecette, statut: z.enum(['publiee', 'a_verifier']) })); await enregistrer(b.recette, b.statut); });
export const DELETE = route(async (req) => {
  await exiger('admin'); const id = z.string().max(120).parse(new URL(req.url).searchParams.get('id'));
  // Trace conservée même hors base livrée : la recette ne sera pas reproposée et disparaît des appareils hors ligne.
  await sql(`insert into c360_recettes (id, donnees, statut, origine) values ($1,null,'supprimee','ia') on conflict (id) do update set statut='supprimee', maj=now()`, [id]);
});
/** Annule une modification ou une suppression d'une recette livrée avec l'application. */
export const PATCH = route(async (req) => { await exiger('admin'); const { id } = await corps(req, z.object({ id: z.string().max(120) })); if (BASE.some((r) => r.id === id)) await sql('delete from c360_recettes where id=$1', [id]); else await sql(`update c360_recettes set statut='publiee', maj=now() where id=$1 and donnees is not null`, [id]); });
