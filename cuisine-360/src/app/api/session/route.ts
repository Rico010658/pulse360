import { z } from 'zod';
import { corps, route } from '@/server/api';
import { connexion, deconnexion } from '@/server/auth';
const role = z.enum(['famille', 'admin']);
export const POST = route(async (req) => { const b = await corps(req, z.object({ role, motDePasse: z.string().max(200) }), 2000); await connexion(b.role, b.motDePasse); });
export const DELETE = route(async (req) => deconnexion(role.parse(new URL(req.url).searchParams.get('role'))));
