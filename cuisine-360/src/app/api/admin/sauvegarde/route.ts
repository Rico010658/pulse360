import { corps, route } from '@/server/api';
import { exiger } from '@/server/auth';
import { ErreurApi, journal, sql } from '@/server/db';
import { completerRestauration, exporter, restaurer, zSauv } from '@/server/sauvegarde';
import { z } from 'zod';
export const maxDuration = 120;
export const GET = route(async (req) => {
  await exiger('admin'); const q = new URL(req.url).searchParams;
  if (q.has('liste')) return { sauvegardes: await sql('select id::int, quand, length(contenu::text) taille from c360_sauvegardes order by id desc') };
  // Envoi en flux : les hébergeurs limitent la taille des réponses d'un seul bloc.
  const o = new TextEncoder().encode(JSON.stringify(await exporter(q.get('photos') !== 'non'))); let i = 0;
  const flux = new ReadableStream<Uint8Array>({ pull(c) { if (i >= o.length) return c.close(); c.enqueue(o.slice(i, i += 262_144)); } });
  return new Response(flux, { headers: { 'content-type': 'application/json', 'content-disposition': `attachment; filename="cuisine360-${new Date().toISOString().slice(0, 10)}.json"`, 'cache-control': 'no-store' } });
});
export const POST = route(async (req) => { await exiger('admin'); const s = await corps(req, zSauv, 60_000_000); await restaurer(s); await journal('restauration', true, { origine: 'fichier', quand: s.quand, recettes: s.recettes.length }); });
export const PUT = route(async (req) => {
  await exiger('admin'); const { id } = await corps(req, z.object({ id: z.number().int() })); const [s] = await sql<{ contenu: unknown }>('select contenu from c360_sauvegardes where id=$1', [id]);
  if (!s) throw new ErreurApi(404, 'Sauvegarde absente'); await restaurer(zSauv.parse(s.contenu)); await journal('restauration', true, { origine: 'copie interne', id });
});
/** Suite d'une restauration : les gros volumes (photos, carnet) arrivent par lots. */
export const PATCH = route(async (req) => { await exiger('admin'); const b = await corps(req, zSauv.pick({ docs: true, photos: true }).extend({ premier: z.boolean() })); await completerRestauration(b.docs, b.photos, b.premier); });
