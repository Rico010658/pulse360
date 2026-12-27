/** Minuscules, sans accents, œ → oe. */
export const normaliser = (s: string) =>
  s.toLowerCase().replace(/œ/g, 'oe').replace(/æ/g, 'ae').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, ' ').replace(/[^a-z0-9 -]/g, ' ').replace(/\s+/g, ' ').trim();

const sing = (m: string) => (m.length > 3 && /[sx]$/.test(m) && !/(ois|ais|us|anas|pas|bras)$/.test(m) ? m.slice(0, -1) : m);
/** Normalise et met chaque mot au singulier (approximation suffisante pour comparer). */
export const racine = (s: string) => normaliser(s).replace(/-/g, ' ').split(' ').map(sing).join(' ');

export const slug = (s: string) => normaliser(s).replace(/\s+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');

const STOP = new Set(['de', 'd', 'du', 'à', 'a', 'au', 'aux', 'en', 'l', 'pour', 'avec', '(']);
/** « gousse d'ail » → « gousses d'ail » : accorde jusqu'à la première préposition. */
export function pluriel(nom: string): string {
  const mots = nom.split(' ');
  let actif = true;
  return mots.map((m) => {
    if (!actif) return m;
    if (STOP.has(m) || /^(d|l)['’]/.test(m) || m.startsWith('(')) { actif = false; return m; }
    if (/[sxz]$/.test(m) || !/[a-zà-ÿ]$/i.test(m)) return m;
    if (/(eau|eu|chou)$/.test(m)) return m + 'x';
    if (/al$/.test(m)) return m.slice(0, -2) + 'aux';
    return m + 's';
  }).join(' ');
}
/** Majuscule initiale, pour les noms affichés en tête de ligne. */
export const maj = (s: string) => s.charAt(0).toLocaleUpperCase('fr') + s.slice(1);
