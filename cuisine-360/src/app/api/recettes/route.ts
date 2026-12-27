import { route } from '@/server/api';
import { baseConfiguree, lireConfig, sql } from '@/server/db';
export const dynamic = 'force-dynamic';
/** Ajouts, corrections et suppressions publiés depuis la version livrée. Public : aucune donnée personnelle. */
export const GET = route(async () => {
  if (!baseConfiguree()) return { recettes: [], retirees: [], appareils: [], categories: [] };
  const l = await sql<{ id: string; donnees: unknown; statut: string }>(`select id, donnees, statut from c360_recettes where statut <> 'a_verifier'`);
  return Response.json({ recettes: l.filter((x) => x.statut === 'publiee').map((x) => x.donnees), retirees: l.filter((x) => x.statut === 'supprimee').map((x) => x.id), appareils: await lireConfig('appareils', []), categories: await lireConfig('categories', []) }, { headers: { 'cache-control': 'public, max-age=0, s-maxage=60, stale-while-revalidate=300' } });
});
