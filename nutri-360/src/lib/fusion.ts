import type { Activite, Metrique, SanteJour, Source } from './types';

export const METRIQUES: { id: Metrique; nom: string; unite: string; dec?: number; groupe: Groupe }[] = [
  { id: 'pas', nom: 'Pas', unite: '', groupe: 'pas' }, { id: 'kcalActives', nom: 'Calories actives', unite: 'kcal', groupe: 'calories' }, { id: 'kcalRepos', nom: 'Calories au repos', unite: 'kcal', groupe: 'calories' },
  { id: 'fcMoy', nom: 'Fréquence cardiaque moyenne', unite: 'bpm', groupe: 'fc' }, { id: 'fcMin', nom: 'Fréquence cardiaque min.', unite: 'bpm', groupe: 'fc' }, { id: 'fcMax', nom: 'Fréquence cardiaque max.', unite: 'bpm', groupe: 'fc' },
  { id: 'fcRepos', nom: 'Fréquence cardiaque au repos', unite: 'bpm', groupe: 'fcRepos' }, { id: 'vfc', nom: 'VFC nocturne', unite: 'ms', groupe: 'vfc' },
  { id: 'sommeil', nom: 'Sommeil', unite: 'min', groupe: 'sommeil' }, { id: 'profond', nom: 'Sommeil profond', unite: 'min', groupe: 'sommeil' }, { id: 'paradoxal', nom: 'Sommeil paradoxal', unite: 'min', groupe: 'sommeil' },
  { id: 'leger', nom: 'Sommeil léger', unite: 'min', groupe: 'sommeil' }, { id: 'eveil', nom: 'Éveil', unite: 'min', groupe: 'sommeil' }, { id: 'scoreSommeil', nom: 'Score de sommeil', unite: '/100', groupe: 'sommeil' },
  { id: 'stress', nom: 'Stress moyen', unite: '/100', groupe: 'stress' }, { id: 'bbMax', nom: 'Body Battery max.', unite: '', groupe: 'bodyBattery' }, { id: 'bbMin', nom: 'Body Battery min.', unite: '', groupe: 'bodyBattery' },
  { id: 'vo2', nom: 'VO₂ max', unite: 'ml/kg/min', dec: 1, groupe: 'vo2' }, { id: 'intensite', nom: 'Minutes d’intensité', unite: 'min', groupe: 'intensite' }, { id: 'recup', nom: 'Temps de récupération', unite: 'h', groupe: 'recup' },
  { id: 'eauMl', nom: 'Hydratation', unite: 'ml', groupe: 'hydratation' },
];
export type Groupe = 'pas' | 'calories' | 'fc' | 'fcRepos' | 'vfc' | 'sommeil' | 'poids' | 'stress' | 'bodyBattery' | 'vo2' | 'activites' | 'intensite' | 'recup' | 'hydratation';
export const GROUPES: Record<Groupe, string> = {
  pas: 'Nombre de pas', calories: 'Calories actives et au repos', fc: 'Fréquence cardiaque', fcRepos: 'Fréquence cardiaque au repos', vfc: 'Variabilité cardiaque (VFC)', sommeil: 'Sommeil : durée et qualité',
  poids: 'Poids et composition corporelle', stress: 'Niveau de stress', bodyBattery: 'Body Battery', vo2: 'VO₂ max', activites: 'Activités sportives', intensite: 'Minutes d’intensité', recup: 'Temps de récupération', hydratation: 'Hydratation',
};
export const TOUS = Object.keys(GROUPES) as Groupe[];
/** Retire d'un relevé les données que l'utilisateur n'a pas choisi de partager. */
export function filtrer(s: SanteJour, ok: Groupe[]): SanteJour {
  const o = { ...s }; for (const m of METRIQUES) if (!ok.includes(m.groupe)) delete o[m.id]; return o;
}
export const vide = (s: SanteJour) => !METRIQUES.some((m) => s[m.id] != null);

export const PRIORITE: Source[] = ['garmin', 'apple', 'fichier', 'manuel'];
export interface JourFusionne { date: string; v: Partial<Record<Metrique, number>>; de: Partial<Record<Metrique, Source>> }
/**
 * Une seule source par famille de données et par jour, jamais de somme : Garmin recopie une partie de ses mesures dans Apple Santé.
 * Une famille vient en bloc d'une même source pour ne pas mélanger, par exemple, une durée et des phases de sommeil différentes.
 */
export function fusionner(releves: SanteJour[], priorite: Source[] = PRIORITE): Map<string, JourFusionne> {
  const parJour = new Map<string, SanteJour[]>(); for (const r of releves) parJour.set(r.date, [...(parJour.get(r.date) ?? []), r]);
  const out = new Map<string, JourFusionne>();
  for (const [date, l] of parJour) {
    l.sort((a, b) => priorite.indexOf(a.source) - priorite.indexOf(b.source));
    const j: JourFusionne = { date, v: {}, de: {} };
    for (const g of new Set(METRIQUES.map((m) => m.groupe))) {
      const ms = METRIQUES.filter((m) => m.groupe === g), s = l.find((r) => ms.some((m) => r[m.id] != null)); if (!s) continue;
      for (const m of ms) if (s[m.id] != null) { j.v[m.id] = s[m.id]; j.de[m.id] = s.source; }
    }
    out.set(date, j);
  }
  return out;
}

const deb = (a: Activite) => new Date(a.debut).getTime();
/** Même séance : même identifiant externe, ou sports compatibles et recouvrement d'au moins 60 % de la plus courte. */
export function memeSeance(a: Activite, b: Activite): boolean {
  if (a.source === b.source) return !!a.idExterne && a.idExterne === b.idExterne;
  if (a.sport !== b.sport && a.sport !== 'autre' && b.sport !== 'autre') return false;
  const x = Math.min(deb(a) + a.min * 6e4, deb(b) + b.min * 6e4) - Math.max(deb(a), deb(b));
  return x >= 0.6 * Math.min(a.min, b.min) * 6e4;
}
/** Vue sans doublon : la source prioritaire gagne, les champs qui lui manquent sont complétés par l'autre. Rien n'est effacé en base. */
export function dedoublonner(l: Activite[], priorite: Source[] = PRIORITE): Activite[] {
  const out: Activite[] = [];
  for (const a of [...l].sort((x, y) => priorite.indexOf(x.source) - priorite.indexOf(y.source) || deb(x) - deb(y))) {
    const i = out.findIndex((o) => memeSeance(o, a) || (o.aussi?.length && o.aussi.includes(a.source) && Math.abs(deb(o) - deb(a)) < 6e4));
    if (i < 0) { out.push(a); continue; }
    const o = out[i]; const c = { ...a, ...Object.fromEntries(Object.entries(o).filter(([, v]) => v != null)) } as Activite;
    if (o.sport === 'autre' && a.sport !== 'autre') c.sport = a.sport;
    out[i] = { ...c, aussi: [...new Set([...(o.aussi ?? []), ...(a.source !== o.source ? [a.source] : [])])] };
  }
  return out.sort((x, y) => deb(y) - deb(x));
}
