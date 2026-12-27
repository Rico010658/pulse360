import type { Reglage } from '../lib/types';
export const minutes = (m: number) => { m = Math.round(m); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ' ' + String(m % 60).padStart(2, '0') : ''}`; };
export const secondesTexte = (s: number) => (s < 60 ? `${s} s` : s % 60 ? `${Math.floor(s / 60)} min ${s % 60} s` : minutes(s / 60));
const vit = (v: number) => String(v).replace('.', ',');
/** Détail d'un réglage : [libellé, valeur]. `f` = facteur de portions, appliqué seulement aux poids et volumes. */
export function detailReglage(r: Reglage, f = 1): { titre: string; app: string; lignes: [string, string][] } {
  const l: [string, string][] = [];
  if (r.app === 'tm') {
    l.push(['Durée', secondesTexte(r.sec)]);
    if (r.varoma) l.push(['Température', 'Varoma']); else if (r.temp) l.push(['Température', `${r.temp} °C`]);
    l.push(r.petrin ? ['Mode', 'Pétrin (épi)'] : r.turbo ? ['Mode', 'Turbo'] : ['Vitesse', r.mijotage ? 'Mijotage' : vit(r.vitesse)]);
    if (r.inverse) l.push(['Sens', 'Inverse']); if (r.fouet) l.push(['Accessoire', 'Fouet']); if (r.panier) l.push(['Accessoire', 'Panier cuisson']);
    return { titre: 'Thermomix TM5', app: 'tm', lignes: l };
  }
  if (r.app === 'ck') {
    const mode = { dorer: 'Dorer', pression: 'Sous pression', mijoter: 'Mijoter', vapeur: 'Vapeur, sous pression', rechauffer: 'Réchauffer' }[r.mode];
    l.push(['Mode', mode], ['Durée', minutes(r.min)]);
    if (r.mode === 'dorer') l.push(['Couvercle', 'Ouvert, après préchauffage']); if (r.mode === 'mijoter') l.push(['Couvercle', 'Posé, sans pression']);
    if (r.liquide) l.push(['Liquide', `${Math.round(r.liquide * f)} ml`], ['Préchauffage', '5 à 10 min en plus']);
    return { titre: 'Cookeo', app: 'ck', lignes: l };
  }
  if (r.app === 'nj') {
    l.push(['Tiroir', r.tiroir === '1+2' ? '1 et 2' : r.tiroir], ['Programme', r.programme], ['Température', `${r.temp} °C`], ['Durée', minutes(r.min)]);
    if (r.retourner) l.push(['Retourner ou mélanger', `à ${minutes(r.retourner)}`]);
    if (r.sync) l.push(['SYNC', 'Activer : même fin']); if (r.match) l.push(['MATCH', 'Activer : mêmes réglages']); if (r.grille) l.push(['Grilles', 'Superposées']);
    return { titre: `Air Fryer · tiroir ${r.tiroir === '1+2' ? '1 et 2' : r.tiroir}`, app: 'nj', lignes: l };
  }
  if (r.app === 'yt') return { titre: 'Yaourtière', app: 'yt', lignes: [['Programme', r.programme], ['Fermentation', `${r.heures} h`], ['Réservoir d’eau', r.programme === 'Yaourts Express' ? 'Rempli au repère MAX' : r.programme === 'Yaourts' ? 'Vide' : 'Selon la notice'], ['Repos au frais', '4 h minimum']] };
  if (r.app === 'pp') return { titre: 'Machine à pâtes HR2375', app: 'pp', lignes: [['Filière', r.filiere], ['Farine', `${Math.round(r.farine * f)} g`], ['Liquide total', `${Math.round((r.liquide * f) / 5) * 5} ml`], ['Programme', 'Automatique']] };
  if (r.app === 'feu') return { titre: 'Plaque de cuisson', app: 'feu', lignes: [['Durée', minutes(r.min)]] };
  l.push(['Durée', minutes(r.min)]); if (r.temp) l.push(['Température', `${r.temp} °C`]); if (r.note) l.push(['Réglage', r.note]);
  return { titre: r.nom, app: r.nom, lignes: l };
}
export const dateFr = (iso: string) => iso.split('-').reverse().join('/');
export const resumeReglage = (r: Reglage, f = 1) => { const d = detailReglage(r, f); return `${d.titre.replace(' · ', ', ')} : ${d.lignes.filter(([a]) => a !== 'Tiroir').map(([a, b]) => (['Durée', 'Température', 'Programme', 'Mode'].includes(a) ? b : a === 'SYNC' || a === 'MATCH' ? `fonction ${a}` : `${a.toLowerCase()} ${b.toLowerCase()}`)).join(', ')}`; };
