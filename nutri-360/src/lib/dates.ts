/** Toutes les journées sont des dates civiles locales AAAA-MM-JJ : jamais de conversion UTC implicite. */
const z = (n: number) => String(n).padStart(2, '0');
export const jour = (d = new Date()) => `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
export const heure = (d = new Date()) => `${z(d.getHours())}:${z(d.getMinutes())}`;
const utc = (j: string) => Date.UTC(+j.slice(0, 4), +j.slice(5, 7) - 1, +j.slice(8, 10));
export const ecart = (de: string, a: string) => Math.round((utc(a) - utc(de)) / 864e5);
export const plus = (j: string, n: number) => new Date(utc(j) + n * 864e5).toISOString().slice(0, 10);
export const lundi = (j: string) => plus(j, -((new Date(utc(j)).getUTCDay() + 6) % 7));
export const suite = (de: string, n: number) => Array.from({ length: n }, (_, i) => plus(de, i));
const f = (o: Intl.DateTimeFormatOptions) => (j: string) => new Intl.DateTimeFormat('fr-FR', { ...o, timeZone: 'UTC' }).format(utc(j));
export const dateFr = (j: string) => `${j.slice(8, 10)}/${j.slice(5, 7)}/${j.slice(0, 4)}`;
export const dateLongue = f({ weekday: 'long', day: 'numeric', month: 'long' });
export const dateCourte = f({ day: 'numeric', month: 'short' });
export const jourCourt = f({ weekday: 'short' });
export const moisAn = f({ month: 'long', year: 'numeric' });
export const estJour = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && plus(s, 0) === s;
