export type Unite = 'g' | 'ml' | 'cs' | 'cc' | 'pincée' | '';
export type Rayon = 'fl' | 'bo' | 'po' | 'fr' | 'ep' | 'su';

export interface Ingredient {
  id: string; nom: string; rayon: Rayon; prix: number; piece?: number;
  allergenes: string[]; mois?: number[]; cles: string[];
  liquide?: boolean; placard?: boolean; herbe?: boolean; cuit?: boolean; legume?: boolean;
  substituts: string[];
  /** Nombre d'emplois dans le catalogue. */
  usage: number;
}

/** Ligne d'ingrédient : `id` du référentiel, ou `x:…` + `nom` pour un ingrédient libre. */
export interface LigneIng { id: string; nom?: string; q: number | null; u: Unite }

export type Reglage =
  | { app: 'tm'; sec: number; temp?: number; varoma?: boolean; vitesse: number; mijotage?: boolean; inverse?: boolean; petrin?: boolean; turbo?: boolean; fouet?: boolean; panier?: boolean }
  | { app: 'ck'; mode: 'dorer' | 'pression' | 'mijoter' | 'vapeur' | 'rechauffer'; min: number; liquide?: number }
  | { app: 'nj'; tiroir: '1' | '2' | '1+2'; programme: ProgrammeNinja; temp: number; min: number; grille?: boolean; retourner?: number; sync?: boolean; match?: boolean }
  | { app: 'yt'; heures: number; programme: 'Yaourts Express' | 'Yaourts' | 'Faisselles' }
  | { app: 'pp'; filiere: string; farine: number; liquide: number }
  | { app: 'feu'; min: number }
  | { app: 'autre'; nom: string; temp?: number; min: number; note?: string };

export type ProgrammeNinja = 'Max Crisp' | 'Air Fry' | 'Roast' | 'Bake' | 'Reheat' | 'Dehydrate';

/** `parts` : quantité utilisée à cette étape quand l'ingrédient sert en plusieurs fois. */
export interface Etape { texte: string; ing: string[]; parts?: Record<string, number>; reglages: Reglage[]; minuteur?: number }

export interface Photo { url: string; auteur?: string; licence?: string; source?: string }

export type Origine = 'ia' | 'testee' | 'fabricant' | 'libre' | 'perso';

export interface Recette {
  id: string; titre: string; appareils: string[]; categories: string[];
  portions: number; unitePortions: string;
  prep: number; cuisson: number; repos: number;
  difficulte: 1 | 2 | 3; budget: 1 | 2 | 3;
  repas: string[]; saisons: string[];
  ingredients: LigneIng[]; accessoires: string[]; etapes: Etape[];
  conseils: string[]; conservation: string; allergenes: string[]; variantes: string[];
  origine: Origine; source: string; ajoutLe: string;
  photo?: Photo; cookidoo?: string;
}

export interface Appareil { id: string; nom: string; court: string; description: string; perso?: boolean }

export const APPAREILS: Appareil[] = [
  { id: 'tm', nom: 'Thermomix TM5', court: 'Thermomix', description: 'Bol 2,2 L · 37 à 115 °C puis Varoma · vitesses 1 à 10' },
  { id: 'ck', nom: 'Moulinex Cookeo', court: 'Cookeo', description: 'Cuve 6 L (4 L utiles) · pression, dorer, mijoter' },
  { id: 'nj', nom: 'Ninja DoubleStack XL 9,5 L', court: 'Air Fryer', description: '2 tiroirs de 4,75 L · 6 programmes · SYNC et MATCH' },
  { id: 'yt', nom: 'Seb Multidélices Express YG661A00', court: 'Yaourtière', description: '12 pots de 140 ml · Yaourts Express 4 h ou Yaourts 6 à 12 h' },
  { id: 'pp', nom: 'Philips HR2375', court: 'Machine à pâtes', description: '200 à 500 g de farine par fournée · 4 filières' },
];

export const CATEGORIES: { id: string; nom: string; emoji: string }[] = [
  { id: 'ape', nom: 'Apéritifs', emoji: '🥨' }, { id: 'ent', nom: 'Entrées', emoji: '🥗' },
  { id: 'via', nom: 'Viandes', emoji: '🍗' }, { id: 'poi', nom: 'Poissons', emoji: '🐟' },
  { id: 'leg', nom: 'Légumes', emoji: '🥦' }, { id: 'fec', nom: 'Féculents', emoji: '🍚' },
  { id: 'pat', nom: 'Pâtes fraîches', emoji: '🍝' }, { id: 'sou', nom: 'Soupes', emoji: '🥣' },
  { id: 'pla', nom: 'Plats complets', emoji: '🍲' }, { id: 'sau', nom: 'Sauces', emoji: '🫙' },
  { id: 'des', nom: 'Desserts', emoji: '🍮' }, { id: 'gat', nom: 'Gâteaux', emoji: '🍰' },
  { id: 'pai', nom: 'Pains et brioches', emoji: '🥖' }, { id: 'yao', nom: 'Yaourts', emoji: '🥛' },
  { id: 'gla', nom: 'Glaces', emoji: '🍨' }, { id: 'enf', nom: 'Recettes pour enfants', emoji: '🧒' },
  { id: 'anti', nom: 'Anti-gaspillage', emoji: '♻️' },
];

export const RAYONS: { id: Rayon; nom: string; emoji: string }[] = [
  { id: 'fl', nom: 'Fruits et légumes', emoji: '🥕' }, { id: 'bo', nom: 'Boucherie', emoji: '🥩' },
  { id: 'po', nom: 'Poissonnerie', emoji: '🐟' }, { id: 'fr', nom: 'Produits frais', emoji: '🧀' },
  { id: 'ep', nom: 'Épicerie', emoji: '🥫' }, { id: 'su', nom: 'Surgelés', emoji: '❄️' },
];

export const REPAS = ['Petit-déjeuner', 'Apéritif', 'Déjeuner', 'Dîner', 'Goûter', 'Dessert'];
export const SAISONS = ['Printemps', 'Été', 'Automne', 'Hiver'];
export const DIFFICULTES = ['', 'Facile', 'Moyen', 'Difficile'];
export const ORIGINES: Record<Origine, { nom: string; detail: string }> = {
  ia: { nom: 'Créée par IA', detail: 'Cohérence et réglages contrôlés automatiquement. Pas encore testée en cuisine : surveille la première cuisson.' },
  testee: { nom: 'Testée', detail: 'Recette réalisée et validée en cuisine.' },
  fabricant: { nom: 'Fabricant', detail: 'Recette issue du fabricant de l’appareil.' },
  libre: { nom: 'Source libre', detail: 'Recette issue d’une source autorisant la réutilisation.' },
  perso: { nom: 'Ma recette', detail: 'Recette de ton carnet personnel.' },
};

export const saisonDuMois = (m: number) => (m >= 3 && m <= 5 ? 'Printemps' : m >= 6 && m <= 8 ? 'Été' : m >= 9 && m <= 11 ? 'Automne' : 'Hiver');
