/** État calculé du jour : tout ce que les écrans et le coach affichent vient d'ici, à partir des données brutes. */
import type { Activite, Fringale, Jour, Mesure, Nut, Profil, SanteJour } from './types';
import { SPORTS } from './types';
import { base, cible, depense, kcalActivite, poidsActuel, typeJour, type Cible, type Depense } from './besoins';
import { dedoublonner, fusionner, type JourFusionne } from './fusion';
import { somme } from './nutriments';
import { lisser, moyOu, pente, pesees, stagnation, type Point } from './tendance';
import { jour as jourDe, plus } from './dates';

export interface Brut { profil: Profil; jours: Map<string, Jour>; mesures: Mesure[]; sante: SanteJour[]; activites: Activite[]; fringales: Fringale[]; cibleBase?: number }
export interface Recup { niveau: 'bon' | 'moyen' | 'bas' | 'inconnu'; signes: { texte: string; bon: boolean }[]; sources: number }
export interface Etat {
  date: string; heure: number; p: Profil; kg: number; dernier: number; pesee: string; courbe: Point[]; kgSem: number | null; stagne: boolean;
  dep: Depense; base: ReturnType<typeof base>; cible: Cible; mange: Nut; jour?: Jour; eau: number; act: Activite[]; toutes: Activite[]; fusion: Map<string, JourFusionne>; sante?: JourFusionne; recup: Recup; b: Brut;
}
export const actDuJour = (l: Activite[], date: string) => l.filter((a) => jourDe(new Date(a.debut)) === date);
export const kcalSeance = (a: Activite, kg: number) => a.kcal ?? kcalActivite(SPORTS[a.sport].met, kg, a.min);

/** Compare la dernière nuit à la moyenne personnelle des 28 jours précédents : aucun seuil universel pour la VFC ou la FC de repos. */
export function recuperation(f: Map<string, JourFusionne>, date: string): Recup {
  const j = f.get(date)?.v ?? {}, hier = f.get(plus(date, -1))?.v ?? {}, ref = Array.from({ length: 28 }, (_, i) => f.get(plus(date, -1 - i))?.v ?? {});
  const signes: Recup['signes'] = []; const moyenne = (k: 'vfc' | 'fcRepos') => { const l = ref.map((x) => x[k]).filter((x) => x != null); return l.length >= 10 ? moyOu(l) : undefined; };
  if (j.sommeil != null) signes.push(j.sommeil < 360 ? { texte: 'Nuit courte (moins de 6 h)', bon: false } : j.sommeil >= 420 ? { texte: 'Au moins 7 h de sommeil', bon: true } : { texte: 'Entre 6 et 7 h de sommeil', bon: true });
  if (j.scoreSommeil != null && j.scoreSommeil < 60) signes.push({ texte: `Score de sommeil bas (${j.scoreSommeil}/100)`, bon: false });
  const v = moyenne('vfc'), r = moyenne('fcRepos');
  if (v && j.vfc) { if (j.vfc < v * 0.85) signes.push({ texte: 'VFC sous ta moyenne', bon: false }); else signes.push({ texte: 'VFC dans ta moyenne ou au-dessus', bon: true }); }
  if (r && j.fcRepos) { if (j.fcRepos > r + 5) signes.push({ texte: 'Cœur au repos plus rapide que d’habitude', bon: false }); else signes.push({ texte: 'Cœur au repos habituel', bon: true }); }
  if (j.bbMax != null) signes.push(j.bbMax < 50 ? { texte: `Body Battery peu rechargée (${j.bbMax})`, bon: false } : { texte: `Body Battery rechargée à ${j.bbMax}`, bon: j.bbMax >= 65 });
  if (hier.stress != null && hier.stress > 50) signes.push({ texte: 'Stress élevé hier', bon: false });
  if ((j.recup ?? 0) > 48) signes.push({ texte: `Récupération longue conseillée par la montre (${Math.round(j.recup!)} h)`, bon: false });
  const mal = signes.filter((s) => !s.bon).length;
  return { niveau: !signes.length ? 'inconnu' : mal >= 2 ? 'bas' : mal === 1 ? 'moyen' : 'bon', signes, sources: signes.length };
}
export function calculer(b: Brut, maintenant: Date, date = jourDe(maintenant)): Etat {
  const p = b.profil, pa = poidsActuel(b.mesures, p), pes = pesees(b.mesures), fusion = fusionner(b.sante), toutes = dedoublonner(b.activites);
  const montre = [...fusion.values()].filter((j) => j.v.kcalActives != null && j.v.kcalRepos != null).map((j) => ({ date: j.date, kcal: j.v.kcalActives! + j.v.kcalRepos! }));
  const dep = depense(p, pa.kg, date, b.jours, b.mesures, montre), ba = base(p, dep, pa.kg), jo = b.jours.get(date), act = actDuJour(toutes, date);
  // L'eau saisie dans l'application et celle de la montre peuvent décrire les mêmes verres : on prend la plus grande, sans les ajouter.
  const eau = Math.max(jo?.eau ?? 0, fusion.get(date)?.v.eauMl ?? 0);
  return { date, heure: maintenant.getHours(), p, kg: pa.kg, dernier: pa.dernier, pesee: pa.date, courbe: lisser(pes), kgSem: pente(pes, date), stagne: ba.phase === 'perte' && stagnation(pes, date), dep, base: ba,
    cible: cible(p, pa.kg, ba, b.cibleBase ?? ba.kcal, typeJour(act, jo?.seancePrevue)), mange: somme(jo?.entrees ?? []), jour: jo, eau, act, toutes, fusion, sante: fusion.get(date), recup: recuperation(fusion, date), b };
}
