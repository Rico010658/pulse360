import { csv } from './coach'; import type { Etat } from './etat'; import { dateFr, jour, heure } from './dates'; import { METRIQUES } from './fusion'; import { NOM_MOMENT, NOM_SOURCE, SPORTS } from './types';
export function exportsCsv(e: Etat): Record<string, string> {
  const js = [...e.b.jours.values()].sort((a, b) => a.id.localeCompare(b.id));
  return {
    journal: csv(['Date', 'Repas', 'Aliment', 'Quantité (g)', 'Énergie (kcal)', 'Protéines (g)', 'Glucides (g)', 'Lipides (g)', 'Fibres (g)', 'Estimation'], js.flatMap((j) => j.entrees.map((x) => [dateFr(j.id), NOM_MOMENT[x.moment], x.nom, x.qte, x.kcal, x.p, x.g, x.l, x.f, x.estime ? 'oui' : 'non']))),
    poids: csv(['Date', 'Poids (kg)', 'Tour de taille (cm)', 'Masse grasse (%)', 'Masse musculaire (kg)', 'Source'], [...e.b.mesures].sort((a, b) => a.date.localeCompare(b.date)).map((m) => [dateFr(m.date), m.poids, m.tour, m.gras, m.muscle, NOM_SOURCE[m.source]])),
    sante: csv(['Date', ...METRIQUES.map((m) => m.nom + (m.unite ? ` (${m.unite})` : '')), 'Eau notée (ml)'], [...new Set([...e.fusion.keys(), ...e.b.jours.keys()])].sort().map((d) => [dateFr(d), ...METRIQUES.map((m) => e.fusion.get(d)?.v[m.id]), e.b.jours.get(d)?.eau])),
    activites: csv(['Date', 'Heure', 'Sport', 'Nom', 'Durée (min)', 'Distance (km)', 'Énergie (kcal)', 'FC moyenne', 'Source'], [...e.toutes].reverse().map((a) => { const d = new Date(a.debut); return [dateFr(jour(d)), heure(d), SPORTS[a.sport].nom, a.nom, a.min, a.km, a.kcal, a.fcMoy, NOM_SOURCE[a.source]]; })),
  };
}
