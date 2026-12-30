/**
 * Relais personnel NUTRI 360 → API personnelle Garmin Connect (Cloudflare Worker, offre gratuite).
 * À déployer sur TON compte : la clé Garmin reste dans ses secrets et n'atteint jamais le navigateur ni GitHub.
 * Il ne garde aucune donnée, n'accepte que la lecture, que ces chemins, et que ton application.
 *
 * Variables à créer : GARMIN_API_KEY (secret), JETON (secret, 24 caractères au moins), ORIGINE (ex. https://ton-compte.github.io)
 */
const GARMIN = 'https://personal.connectapi.garmin.com';
const D = '\\d{4}-\\d{2}-\\d{2}';
const PERMIS = [
  '/usersummary-service/v2/dailysummaries', '/sleep-service/sleep/dailySleepSummariesByDate', '/activitylist-service/activities/search/activities',
  `/hrv-service/hrv/daily/${D}/${D}`, `/metrics-service/metrics/maxmet/daily/${D}/${D}`, `/usersummary-service/stats/hydration/daily/${D}/${D}`, `/weight-service/weight/range/${D}/${D}`,
  '/download-service/files/activity/\\d{1,20}',
].map((r) => new RegExp(`^${r}$`));
let jeton = null;

async function egal(a, b) {
  const h = async (x) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(x)));
  const [x, y] = await Promise.all([h(a), h(b)]); let d = 0; for (let i = 0; i < 32; i++) d |= x[i] ^ y[i]; return d === 0;
}
async function obtenir(cle, neuf) {
  if (!neuf && jeton && jeton.cle === cle && jeton.exp - Date.now() > 36e5) return jeton.v;
  const r = await fetch(GARMIN + '/personalapitoken-service/personal-api/personal-api-key/token', { method: 'POST', headers: { Authorization: `ApiKey ${cle}`, Accept: '*/*' } });
  if (!r.ok) throw r.status;
  const v = (await r.text()).trim().replace(/^"|"$/g, ''); let exp = Date.now() + 20 * 36e5;
  try { exp = JSON.parse(atob(v.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).exp * 1000; } catch { /* durée par défaut */ }
  jeton = { v, exp, cle }; return v;
}
export default {
  async fetch(req, env) {
    const origine = req.headers.get('Origin') ?? '', cors = { 'Access-Control-Allow-Origin': env.ORIGINE ?? '', 'Access-Control-Allow-Headers': 'Authorization', 'Access-Control-Allow-Methods': 'GET', 'Access-Control-Expose-Headers': 'x-relais', 'Access-Control-Max-Age': '86400', Vary: 'Origin', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
    const refus = (s, m) => new Response(JSON.stringify({ erreur: m }), { status: s, headers: { ...cors, 'x-relais': 'refus', 'Content-Type': 'application/json' } });
    if (!env.GARMIN_API_KEY || !env.ORIGINE || (env.JETON ?? '').length < 24) return refus(500, 'Relais mal configuré');
    if (origine !== env.ORIGINE) return refus(403, 'Origine non autorisée');
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (req.method !== 'GET') return refus(405, 'Lecture seule');
    if (!(await egal(req.headers.get('Authorization') ?? '', `Bearer ${env.JETON}`))) return refus(401, 'Accès refusé');
    const u = new URL(req.url); if (!PERMIS.some((r) => r.test(u.pathname))) return refus(404, 'Chemin non autorisé');
    try {
      const appel = async (neuf) => fetch(GARMIN + u.pathname + u.search, { headers: { Authorization: `Bearer ${await obtenir(env.GARMIN_API_KEY, neuf)}`, Accept: u.pathname.startsWith('/download') ? '*/*' : 'application/json' } });
      let r = await appel(false); if (r.status === 401) r = await appel(true);
      return new Response(r.status === 204 ? null : r.body, { status: r.status, headers: { ...cors, 'Content-Type': r.headers.get('Content-Type') ?? 'application/json' } });
    } catch (e) { return new Response(null, { status: typeof e === 'number' ? e : 502, headers: cors }); }
  },
};
