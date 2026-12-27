import { route } from '@/server/api';
import { egal } from '@/server/auth';
import { ErreurApi } from '@/server/db';
import { miseAJour } from '@/server/hebdo';
export const dynamic = 'force-dynamic'; export const maxDuration = 300;
export const GET = route(async (req) => {
  const s = process.env.CRON_SECRET ?? ''; if (s.length < 16) throw new ErreurApi(503, 'CRON_SECRET non configuré');
  if (!egal(req.headers.get('authorization') ?? '', `Bearer ${s}`)) throw new ErreurApi(401, 'Accès refusé');
  return miseAJour('planifiee');
});
