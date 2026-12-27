import { route } from '@/server/api';
import { exiger } from '@/server/auth';
import { sql } from '@/server/db';
export const GET = route(async () => { await exiger('admin'); return { journal: await sql('select id::int, quand, type, ok, detail from c360_journal order by id desc limit 30') }; });
