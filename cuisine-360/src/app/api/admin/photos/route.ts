import { z } from 'zod';
import { corps, route } from '@/server/api';
import { exiger } from '@/server/auth';
import { ErreurApi, sql } from '@/server/db';
export const GET = route(async () => { await exiger('admin'); return { photos: await sql(`select id, auteur, licence, source, cree, length(contenu) taille from c360_photos order by cree desc`) }; });
export const POST = route(async (req) => {
  await exiger('admin');
  const b = await corps(req, z.object({ image: z.string().max(3_000_000), auteur: z.string().min(1).max(200), licence: z.string().min(1).max(100), source: z.string().max(300).refine((s) => !s || s.startsWith('https://')) }));
  const o = Buffer.from(b.image, 'base64'), type = o[0] === 0xff && o[1] === 0xd8 ? 'image/jpeg' : o.subarray(1, 4).toString() === 'PNG' ? 'image/png' : o.subarray(8, 12).toString() === 'WEBP' ? 'image/webp' : '';
  if (!type) throw new ErreurApi(400, 'Format d’image non reconnu');
  const [p] = await sql<{ id: string }>('insert into c360_photos (type, contenu, auteur, licence, source) values ($1,$2,$3,$4,$5) returning id', [type, o, b.auteur, b.licence, b.source || null]);
  return { url: `/api/photos/${p.id}` };
});
export const DELETE = route(async (req) => {
  await exiger('admin'); const id = z.uuid().parse(new URL(req.url).searchParams.get('id'));
  await sql(`update c360_recettes set donnees = donnees - 'photo', maj=now() where donnees->'photo'->>'url' = $1`, [`/api/photos/${id}`]); await sql('delete from c360_photos where id=$1', [id]);
});
