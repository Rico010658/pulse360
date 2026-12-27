import { z } from 'zod';
import { corps, route } from '@/server/api';
import { exiger } from '@/server/auth';
import { reconnaitre } from '@/server/ia';
export const maxDuration = 120;
export const POST = route(async (req) => { await exiger('famille'); const b = await corps(req, z.object({ image: z.string().regex(/^[A-Za-z0-9+/=]+$/).max(4_000_000), type: z.enum(['image/jpeg', 'image/png', 'image/webp']) }), 4_100_000); return { aliments: await reconnaitre(b.image, b.type) }; });
