/** Teneurs pour 100 g, ou totaux d'un repas selon le contexte. a = alcool. */
export interface Macros { p: number; g: number; l: number; f: number; a?: number }
export interface Nut extends Macros { kcal: number }

export type Rayon = 'fl' | 'bo' | 'po' | 'fr' | 'ep' | 'su';
export type Unite = 'g' | 'ml' | 'cs' | 'cc' | 'pincée' | '';

export interface Aliment extends Nut {
  id: string; nom: string; marque?: string; portion: number; lp?: string; etat?: 'cru' | 'cuit'; mots?: string;
  /** Champs des ingrédients de cuisine uniquement. */
  rayon?: Rayon; prix?: number; piece?: number; placard?: boolean; legume?: boolean; sub?: string[]; base?: boolean;
  /** Code de l'aliment dans la table Ciqual, quand les valeurs en viennent. */
  ciqual?: string;
  /** Champs des aliments enregistrés sur l'appareil. */
  code?: string; favori?: boolean; perso?: boolean; corrige?: boolean; maj?: string; incomplet?: string[];
}

export type Moment = 'pd' | 'dej' | 'col' | 'din';
export const MOMENTS: { id: Moment; nom: string; part: number }[] = [
  { id: 'pd', nom: 'Petit-déjeuner', part: 0.23 }, { id: 'dej', nom: 'Déjeuner', part: 0.35 },
  { id: 'col', nom: 'Collation', part: 0.09 }, { id: 'din', nom: 'Dîner', part: 0.33 },
];
export const NOM_MOMENT = Object.fromEntries(MOMENTS.map((m) => [m.id, m.nom])) as Record<Moment, string>;

/** Ligne du journal : les valeurs sont figées à la saisie, un changement de fiche ne réécrit pas l'historique. */
export interface Entree extends Nut { id: string; moment: Moment; nom: string; /** Grammes consommés (g désigne les glucides). */ qte: number; ref?: string; estime?: boolean; h?: string }
export interface Jour { id: string; entrees: Entree[]; eau: number; complet?: boolean; seancePrevue?: 'repos' | 'seance' | 'grosse' }

export interface Mesure { id: string; date: string; poids?: number; tour?: number; gras?: number; muscle?: number; source: Source; h?: string }

export type Source = 'garmin' | 'apple' | 'fichier' | 'manuel';
export const NOM_SOURCE: Record<Source, string> = { garmin: 'Garmin Connect', apple: 'Apple Santé', fichier: 'Fichier importé', manuel: 'Saisie manuelle' };

/** Données de santé d'une journée pour UNE source. Les sources ne sont jamais additionnées. */
export interface SanteJour {
  id: string; date: string; source: Source; maj: string;
  pas?: number; kcalActives?: number; kcalRepos?: number; fcMoy?: number; fcMin?: number; fcMax?: number; fcRepos?: number; vfc?: number;
  /** Minutes dormies, puis phases ; score sur 100 (Garmin). */
  sommeil?: number; profond?: number; paradoxal?: number; leger?: number; eveil?: number; scoreSommeil?: number;
  stress?: number; bbMax?: number; bbMin?: number; vo2?: number; intensite?: number; recup?: number; eauMl?: number;
}
export type Metrique = Exclude<keyof SanteJour, 'id' | 'date' | 'source' | 'maj'>;

export type Sport = 'marche' | 'course' | 'musculation' | 'rpm' | 'hyrox' | 'autre';
export const SPORTS: Record<Sport, { nom: string; met: number; icone: string }> = {
  marche: { nom: 'Marche', met: 3.5, icone: 'marche' }, course: { nom: 'Course à pied', met: 8.5, icone: 'course' },
  musculation: { nom: 'Musculation', met: 4.5, icone: 'muscu' }, rpm: { nom: 'RPM', met: 8, icone: 'velo' },
  hyrox: { nom: 'Hyrox', met: 8.5, icone: 'hyrox' }, autre: { nom: 'Autre activité', met: 5, icone: 'autre' },
};
export interface Activite {
  id: string; debut: string; min: number; sport: Sport; nom?: string; source: Source; idExterne?: string;
  kcal?: number; km?: number; fcMoy?: number; fcMax?: number; recup?: number; vo2?: number; intensite?: number; ressenti?: number;
  /** Autres sources qui décrivent la même séance (doublons fusionnés). */
  aussi?: Source[];
}

export type Niveau = 'sedentaire' | 'leger' | 'modere' | 'actif';
export type Rythme = 'doux' | 'modere' | 'soutenu';
export interface Etape { id: string; poids: number; date?: string; nom?: string }
export interface Profil {
  id: 'moi'; prenom?: string; sexe: 'h' | 'f'; age: number; ageLe: string; taille: number; poidsInitial: number; debut: string;
  final: number; etapes: Etape[]; niveau: Niveau; rythme: Rythme; mode: 'auto' | 'perte' | 'maintien';
  /** Situation signalée : l'application reste prudente et renvoie vers un soignant. */
  suivi?: { rein?: boolean; diabete?: boolean; autre?: boolean };
  sans: string[]; allergenes: string[]; appareils: string[]; adultes: number; enfants: number; appetitEnfants: number[]; budget: number; tempsSemaine: number;
  eau: number;
}

export interface LigneIng { id: string; nom?: string; q: number | null; u: Unite }
export type Reglage =
  | { app: 'tm'; sec: number; temp?: number; varoma?: boolean; vitesse: number; mijotage?: boolean; inverse?: boolean; petrin?: boolean; turbo?: boolean; fouet?: boolean; panier?: boolean }
  | { app: 'ck'; mode: 'dorer' | 'pression' | 'mijoter' | 'vapeur' | 'rechauffer'; min: number; liquide?: number }
  | { app: 'nj'; tiroir: '1' | '2' | '1+2'; programme: string; temp: number; min: number; grille?: boolean; retourner?: number; sync?: boolean; match?: boolean }
  | { app: 'yt'; heures: number; programme: string }
  | { app: 'pp'; filiere: string; farine: number; liquide: number }
  | { app: 'feu'; min: number }
  | { app: 'autre'; nom: string; temp?: number; min: number; note?: string };
export interface Recette {
  id: string; titre: string; appareils: string[]; categories: string[]; portions: number; unitePortions: string;
  prep: number; cuisson: number; repos: number; difficulte: number; repas: string[]; saisons: string[];
  ingredients: LigneIng[]; accessoires: string[]; etapes: { texte: string; ing: string[]; reglages: Reglage[]; minuteur?: number }[];
  conseils: string[]; conservation: string; allergenes: string[]; variantes: string[]; photo?: { url: string; auteur?: string; licence?: string };
  /** Pour une portion standard : valeurs, masse crue (g), coût estimé (€). */
  nut: Nut; masse: number; prix: number;
}
export interface Idee { id: string; genre: 'pd' | 'co'; titre: string; min: number; ing: { id: string; g: number }[]; consigne: string }
export interface Conversion { id: string; k: number; nom: string }

/** Repas planifié. `ref` : recette ou idée ; `reste` : reprend le plat cuisiné à un autre repas. */
export interface Prevu { id: string; date: string; moment: Moment; ref: string; reste?: string; double?: boolean }
export interface Stock { id: string; g: number | null; reste?: string; date?: string }
export interface Course { id: string; nom: string; rayon: Rayon; g?: number; coche: boolean; manuel?: boolean }
export interface RepasFavori { id: string; nom: string; entrees: Omit<Entree, 'id' | 'moment'>[] }
export interface Message { id: string; de: 'moi' | 'coach'; texte: string; date: string; ia?: boolean }
export interface Fringale { id: string; date: string; niveau: number; cause: string; suite?: string }

export const APPAREILS: Record<string, string> = { tm: 'Thermomix TM5', ck: 'Cookeo', nj: 'Air Fryer Ninja DoubleStack', yt: 'Yaourtière', pp: 'Philips HR2375' };
export const RAYONS: Record<Rayon, string> = { fl: 'Fruits et légumes', bo: 'Boucherie', po: 'Poissonnerie', fr: 'Produits frais', ep: 'Épicerie', su: 'Surgelés' };
