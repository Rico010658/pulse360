import { z } from 'zod';
import { route } from '@/server/api';
import { ErreurApi, sql } from '@/server/db';
export const GET = route(async (_: Request, c: { params: Promise<{ id: string }> }) => {
  const id = z.uuid().parse((await c.params).id), [p] = await sql<{ type: string; contenu: Buffer }>('select type, contenu from c360_photos where id=$1', [id]);
  if (!p) throw new ErreurApi(404, 'Photo absente');
  return new Response(new Uint8Array(p.contenu), { headers: { 'content-type': p.type, 'cache-control': 'public, max-age=31536000, immutable', 'x-content-type-options': 'nosniff' } });
});
