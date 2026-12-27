import { route } from '@/server/api';
import { compteConfigure, connecte } from '@/server/auth';
import { iaConfiguree } from '@/server/ia';
export const dynamic = 'force-dynamic';
export const GET = route(async () => ({ sync: compteConfigure('famille'), admin: compteConfigure('admin'), ia: iaConfiguree() && compteConfigure('famille'), famille: (await connecte('famille')) || (await connecte('admin')), estAdmin: await connecte('admin') }));
