import 'server-only';
import { createHmac, timingSafeEqual, createHash } from 'node:crypto';
import { cookies, headers } from 'next/headers';
import { baseConfiguree, ErreurApi, sql } from './db';

export type Role = 'famille' | 'admin';
const DUREE = { famille: 180 * 864e5, admin: 12 * 36e5 };
const NOM = { famille: 'c360_famille', admin: 'c360_admin' };

const secret = () => { const s = process.env.SESSION_SECRET ?? ''; if (s.length < 24) throw new ErreurApi(503, 'SESSION_SECRET absent ou trop court'); return s; };
const motDePasse = (r: Role) => (r === 'admin' ? process.env.ADMIN_PASSWORD : process.env.FAMILY_PASSWORD) ?? '';
/** Le mot de passe entre dans la signature : le changer déconnecte tous les appareils. */
const signer = (t: string, r: Role) => createHmac('sha256', secret() + '|' + motDePasse(r)).update(t).digest('base64url');
export const egal = (a: string, b: string) => timingSafeEqual(createHash('sha256').update(a).digest(), createHash('sha256').update(b).digest());

export const compteConfigure = (r: Role) => baseConfiguree() && motDePasse(r).length >= 8 && (process.env.SESSION_SECRET ?? '').length >= 24;

export async function connexion(role: Role, mdp: string) {
  if (!compteConfigure(role)) throw new ErreurApi(503, 'Accès non configuré sur le serveur');
  const h = await headers(), ip = createHash('sha256').update(secret() + (h.get('x-real-ip') ?? h.get('x-forwarded-for')?.split(',')[0] ?? '?')).digest('hex').slice(0, 24);
  await sql(`delete from c360_tentatives where quand < now() - interval '15 minutes'`);
  const [{ n }] = await sql<{ n: number }>('select count(*)::int n from c360_tentatives where ip=$1', [ip]);
  if (n >= 8) throw new ErreurApi(429, 'Trop d’essais. Réessaie dans 15 minutes.');
  if (!egal(mdp, motDePasse(role))) { await sql('insert into c360_tentatives (ip) values ($1)', [ip]); throw new ErreurApi(401, 'Mot de passe incorrect'); }
  const t = `${role}.${Date.now() + DUREE[role]}`;
  (await cookies()).set(NOM[role], `${t}.${signer(t, role)}`, { httpOnly: true, secure: process.env.NODE_ENV === 'production' && h.get('x-forwarded-proto') !== 'http', sameSite: 'strict', path: '/', maxAge: DUREE[role] / 1000 });
}
export const deconnexion = async (r: Role) => { (await cookies()).delete(NOM[r]); };

export async function connecte(role: Role): Promise<boolean> {
  if (!compteConfigure(role)) return false;
  const v = (await cookies()).get(NOM[role])?.value; if (!v) return false;
  const [r, exp, sig] = v.split('.');
  return r === role && +exp > Date.now() && !!sig && egal(sig, signer(`${r}.${exp}`, role));
}
export async function exiger(role: Role) {
  if (!(await connecte(role)) && !(role === 'famille' && (await connecte('admin')))) throw new ErreurApi(401, 'Connexion nécessaire');
}
