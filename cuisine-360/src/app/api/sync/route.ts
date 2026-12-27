import { z } from 'zod';
import { corps, route } from '@/server/api';
import { exiger } from '@/server/auth';
import { transaction } from '@/server/db';

const FOYER = 'maison';
const zDoc = z.object({ id: z.string().min(1).max(160), type: z.string().min(1).max(30), donnees: z.unknown(), maj: z.number().int().positive(), supprime: z.boolean() });
/** Synchronisation : le dernier modifié gagne, document par document. Le verrou garantit qu'aucune révision n'est sautée par un autre appareil. */
export const POST = route(async (req) => {
  await exiger('famille');
  const b = await corps(req, z.object({ depuis: z.number().int().min(0), docs: z.array(zDoc).max(500) }), 4_000_000);
  // Une horloge en avance ne doit pas rendre un document impossible à modifier.
  const limite = Date.now() + 60_000;
  return transaction(async (c) => {
    await c.query('select pg_advisory_xact_lock(360363)');
    if (b.docs.length) await c.query(`insert into c360_docs as d select $1, x.id, x.type, x.donnees, least(x.maj, $3), x.supprime, nextval('c360_rev') from jsonb_to_recordset($2::jsonb) x(id text, type text, donnees jsonb, maj bigint, supprime boolean)
      on conflict (foyer, id) do update set type=excluded.type, donnees=excluded.donnees, maj=excluded.maj, supprime=excluded.supprime, rev=excluded.rev where excluded.maj > d.maj`, [FOYER, JSON.stringify([...new Map(b.docs.map((d) => [d.id, d])).values()]), limite]);
    const r = await c.query('select id, type, donnees, maj::float8 maj, supprime, rev::float8 rev from c360_docs where foyer=$1 and rev > $2 order by rev limit 1000', [FOYER, b.depuis]);
    // Réponse plafonnée à environ 3 Mo ; la suite est demandée par l'appareil.
    let n = 0, poids = 0; while (n < r.rows.length && (n === 0 || poids < 3_000_000)) poids += JSON.stringify(r.rows[n++]).length;
    const lot = r.rows.slice(0, n);
    return { docs: lot.map(({ rev: _, ...d }) => d), rev: lot.at(-1)?.rev ?? b.depuis, suite: n < r.rows.length || r.rows.length === 1000 };
  });
});
