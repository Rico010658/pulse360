import { route } from '@/server/api';
import { exiger } from '@/server/auth';
import { miseAJour } from '@/server/hebdo';
export const maxDuration = 300;
export const POST = route(async () => { await exiger('admin'); return miseAJour('manuelle'); });
