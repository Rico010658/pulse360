import 'server-only';
import { z } from 'zod';
import base from '../generated/catalogue.json';
import reserve from '../generated/reserve.json';
import type { Recette } from '../lib/types';
import { doublonDe, valider } from '../lib/valider';
import { ErreurApi, sql } from './db';

export const BASE = base as unknown as Recette[];
export const RESERVE = reserve as unknown as Recette[];

const url = z.string().max(500).refine((u) => u.startsWith('/') && !u.startsWith('//') || u.startsWith('https://'), 'adresse https attendue');
const reglage = z.object({ app: z.enum(['tm', 'ck', 'nj', 'yt', 'pp', 'feu', 'autre']) }).catchall(z.union([z.string().max(200), z.number(), z.boolean()]));
export const zRecette = z.object({
  id: z.string().regex(/^[a-z0-9-]{2,120}$/), titre: z.string().min(3).max(140), appareils: z.array(z.string().max(60)).max(10), categories: z.array(z.string().max(40)).min(1).max(8),
  portions: z.number().int().min(1).max(24), unitePortions: z.string().max(30), prep: z.number().min(0).max(2000), cuisson: z.number().min(0).max(3000), repos: z.number().min(0).max(5000),
  difficulte: z.union([z.literal(1), z.literal(2), z.literal(3)]), budget: z.union([z.literal(1), z.literal(2), z.literal(3)]), repas: z.array(z.string().max(30)).max(8), saisons: z.array(z.string().max(20)).max(4),
  ingredients: z.array(z.object({ id: z.string().max(80), nom: z.string().max(80).optional(), q: z.number().positive().max(20000).nullable(), u: z.enum(['g', 'ml', 'cs', 'cc', 'pincée', '']) })).min(1).max(50),
  accessoires: z.array(z.string().max(200)).max(20), etapes: z.array(z.object({ texte: z.string().min(1).max(1500), ing: z.array(z.string().max(80)).max(50), parts: z.record(z.string(), z.number()).optional(), reglages: z.array(reglage).max(4), minuteur: z.number().positive().max(172800).optional() })).min(1).max(40),
  conseils: z.array(z.string().max(600)).max(10), conservation: z.string().max(600), allergenes: z.array(z.string().max(40)).max(20), variantes: z.array(z.string().max(400)).max(10),
  origine: z.enum(['ia', 'testee', 'fabricant', 'libre', 'perso']), source: z.string().max(300), ajoutLe: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  photo: z.object({ url, auteur: z.string().max(200).optional(), licence: z.string().max(100).optional(), source: url.optional() }).optional(),
  cookidoo: z.string().max(300).regex(/^https:\/\/cookidoo\.[a-z.]{2,8}\//).optional(),
}) as unknown as z.ZodType<Recette>;

export interface Ligne { id: string; donnees: Recette | null; statut: 'publiee' | 'a_verifier' | 'supprimee'; origine: string; maj: string; cree: string }
export const lignes = () => sql<Ligne>('select * from c360_recettes order by cree desc');

/** Catalogue complet : base livrée avec l'application + ajouts, corrections et suppressions en base. */
export async function catalogueComplet(avecAttente = false): Promise<Recette[]> {
  const m = new Map(BASE.map((r) => [r.id, r]));
  for (const l of await lignes()) { if (l.statut === 'supprimee') m.delete(l.id); else if ((l.statut === 'publiee' || avecAttente) && l.donnees) m.set(l.id, l.donnees); }
  return [...m.values()];
}

export async function enregistrer(r: Recette, statut: Ligne['statut'], strict = true) {
  if (strict) {
    const e = valider(r); if (e.length) throw new ErreurApi(422, 'Contrôle refusé : ' + e.slice(0, 5).join(' ; '));
    const d = doublonDe(r, await catalogueComplet(true)); if (d) throw new ErreurApi(409, `Doublon probable de « ${d.titre} »`);
  }
  await sql(`insert into c360_recettes (id, donnees, statut, origine) values ($1,$2,$3,$4) on conflict (id) do update set donnees=excluded.donnees, statut=excluded.statut, origine=excluded.origine, maj=now()`, [r.id, JSON.stringify(r), statut, r.origine]);
}
