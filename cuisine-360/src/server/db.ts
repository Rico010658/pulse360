import 'server-only';
import { Pool, type PoolClient } from 'pg';
import { SCHEMA } from './schema';

const g = globalThis as unknown as { c360?: { pool: Pool; pret?: Promise<void> } };
export const baseConfiguree = () => !!process.env.DATABASE_URL;

function pool() {
  if (!process.env.DATABASE_URL) throw new ErreurApi(503, 'Aucune base de données configurée');
  if (!g.c360) {
    const u = new URL(process.env.DATABASE_URL), local = ['localhost', '127.0.0.1', ''].includes(u.hostname);
    u.searchParams.delete('sslmode');
    const ca = process.env.DATABASE_CA_CERT;
    g.c360 = { pool: new Pool({ connectionString: u.toString(), max: 3, idleTimeoutMillis: 10_000, connectionTimeoutMillis: 8_000,
      // Avec le certificat Supabase (DATABASE_CA_CERT), l'identité du serveur est vérifiée ; sans lui, la liaison est seulement chiffrée.
      ssl: local ? false : ca ? { ca: ca.replace(/\\n/g, '\n') } : { rejectUnauthorized: false } }) };
    g.c360.pool.on('error', (e) => console.error('[base]', e.message));
  }
  return g.c360;
}
async function pret() {
  const p = pool();
  p.pret ??= transactionBrute(p.pool, async (c) => { await c.query('select pg_advisory_xact_lock(360360)'); await c.query(SCHEMA); }).catch((e) => { p.pret = undefined; throw e; });
  await p.pret; return p.pool;
}
async function transactionBrute<T>(p: Pool, f: (c: PoolClient) => Promise<T>): Promise<T> {
  const c = await p.connect();
  try { await c.query('begin'); const r = await f(c); await c.query('commit'); return r; }
  catch (e) { await c.query('rollback').catch(() => {}); throw e; } finally { c.release(); }
}
export const transaction = async <T>(f: (c: PoolClient) => Promise<T>) => transactionBrute(await pret(), f);
export const sql = async <T = Record<string, unknown>>(q: string, v: unknown[] = []): Promise<T[]> => (await (await pret()).query(q, v)).rows as T[];

export class ErreurApi extends Error { constructor(public statut: number, message: string) { super(message); } }

export const lireConfig = async <T>(cle: string, defaut: T): Promise<T> => ((await sql<{ valeur: T }>('select valeur from c360_config where cle=$1', [cle]))[0]?.valeur ?? defaut);
export const ecrireConfig = (cle: string, v: unknown) => sql('insert into c360_config values ($1,$2) on conflict (cle) do update set valeur=excluded.valeur', [cle, JSON.stringify(v)]);
export const journal = (type: string, ok: boolean, detail: unknown) => sql('insert into c360_journal (type, ok, detail) values ($1,$2,$3)', [type, ok, JSON.stringify(detail)]);
