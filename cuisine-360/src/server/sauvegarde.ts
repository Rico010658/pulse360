import 'server-only';
import { z } from 'zod';
import { sql, transaction } from './db';

const zSauv = z.object({ format: z.literal('cuisine360-serveur'), version: z.literal(1), quand: z.string(),
  recettes: z.array(z.object({ id: z.string(), donnees: z.record(z.string(), z.unknown()).nullable(), statut: z.enum(['publiee', 'a_verifier', 'supprimee']), origine: z.string(), cree: z.string() })),
  photos: z.array(z.object({ id: z.uuid(), type: z.string(), contenu: z.string(), auteur: z.string().nullable(), licence: z.string().nullable(), source: z.string().nullable() })),
  config: z.array(z.object({ cle: z.string(), valeur: z.unknown() })),
  docs: z.array(z.object({ foyer: z.string(), id: z.string(), type: z.string(), donnees: z.unknown(), maj: z.coerce.number(), supprime: z.boolean() })) });
export type Sauvegarde = z.infer<typeof zSauv>;
export { zSauv };

export async function exporter(photos = true): Promise<Sauvegarde> {
  return { format: 'cuisine360-serveur', version: 1, quand: new Date().toISOString(),
    recettes: await sql('select id, donnees, statut, origine, cree::text from c360_recettes'),
    photos: photos ? await sql(`select id, type, encode(contenu,'base64') contenu, auteur, licence, source from c360_photos`) : [],
    config: await sql(`select cle, valeur from c360_config where cle <> 'verrou_maj'`),
    docs: await sql('select foyer, id, type, donnees, maj::float8 maj, supprime from c360_docs') };
}
/** Copie interne hebdomadaire, sans les photos ; huit conservées. */
export async function sauvegarder() {
  await sql('insert into c360_sauvegardes (contenu) values ($1)', [JSON.stringify(await exporter(false))]);
  await sql('delete from c360_sauvegardes where id not in (select id from c360_sauvegardes order by id desc limit 8)');
}
/** Restauration complète dans une transaction : tout ou rien. Les photos ne sont remplacées que si la sauvegarde en contient. */
export async function restaurer(s: Sauvegarde) {
  await sauvegarder();
  await transaction(async (c) => {
    await c.query('select pg_advisory_xact_lock(360362)');
    await c.query('delete from c360_recettes'); await c.query('delete from c360_docs'); await c.query(`delete from c360_config where cle <> 'verrou_maj'`);
    await c.query('insert into c360_recettes (id, donnees, statut, origine, cree) select id, donnees, statut, origine, cree::timestamptz from jsonb_to_recordset($1::jsonb) x(id text, donnees jsonb, statut text, origine text, cree text)', [JSON.stringify(s.recettes)]);
    await c.query('insert into c360_config select cle, valeur from jsonb_to_recordset($1::jsonb) x(cle text, valeur jsonb) on conflict (cle) do nothing', [JSON.stringify(s.config)]);
    await ajouterLot(c, s.docs, s.photos, s.photos.length > 0);
  });
}
type Client = Parameters<Parameters<typeof transaction>[0]>[0];
async function ajouterLot(c: Client, docs: Sauvegarde['docs'], photos: Sauvegarde['photos'], viderPhotos: boolean) {
  if (docs.length) await c.query(`insert into c360_docs select foyer, id, type, donnees, maj, supprime, nextval('c360_rev') from jsonb_to_recordset($1::jsonb) x(foyer text, id text, type text, donnees jsonb, maj bigint, supprime boolean) on conflict (foyer, id) do nothing`, [JSON.stringify(docs)]);
  if (viderPhotos) await c.query('delete from c360_photos');
  for (const p of photos) await c.query(`insert into c360_photos (id, type, contenu, auteur, licence, source) values ($1,$2,decode($3,'base64'),$4,$5,$6) on conflict (id) do nothing`, [p.id, p.type, p.contenu, p.auteur, p.licence, p.source]);
}
export const completerRestauration = (docs: Sauvegarde['docs'], photos: Sauvegarde['photos'], premier: boolean) => transaction((c) => ajouterLot(c, docs, photos, premier && photos.length > 0));
