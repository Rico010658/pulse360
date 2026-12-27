import 'server-only';
import { headers } from 'next/headers';
import { z } from 'zod';
import { ErreurApi } from './db';

/** Enveloppe commune : erreurs propres, contrôle d'origine, taille limitée, jamais de détail interne renvoyé. */
export function route<A extends unknown[]>(f: (req: Request, ...a: A) => Promise<unknown>) {
  return async (req: Request, ...a: A): Promise<Response> => {
    try {
      if (req.method !== 'GET') {
        const h = await headers(), o = h.get('origin');
        if (o && new URL(o).host !== (h.get('x-forwarded-host') ?? h.get('host'))) throw new ErreurApi(403, 'Origine refusée');
      }
      const r = await f(req, ...a);
      return r instanceof Response ? r : Response.json(r ?? { ok: true }, { headers: { 'cache-control': 'no-store' } });
    } catch (e) {
      if (e instanceof ErreurApi) return Response.json({ erreur: e.message }, { status: e.statut });
      if (e instanceof z.ZodError) return Response.json({ erreur: 'Données invalides : ' + e.issues.slice(0, 3).map((i) => `${i.path.join('.')} ${i.message}`).join(' ; ') }, { status: 400 });
      console.error('[api]', e); return Response.json({ erreur: 'Erreur du serveur' }, { status: 500 });
    }
  };
}
export async function corps<T>(req: Request, schema: z.ZodType<T>, max = 4_000_000): Promise<T> {
  const t = await req.text(); if (t.length > max) throw new ErreurApi(413, 'Envoi trop volumineux');
  let j: unknown; try { j = JSON.parse(t); } catch { throw new ErreurApi(400, 'JSON illisible'); }
  return schema.parse(j);
}
