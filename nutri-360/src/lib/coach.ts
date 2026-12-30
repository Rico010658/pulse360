/** Coach local : règles explicites, sans réseau. Il n'interdit rien, ne culpabilise pas et ne pose pas de diagnostic. */
import type { Aliment, Jour, Moment } from './types';
import { NOM_MOMENT } from './types';
import type { Etat } from './etat';
import { ALIMENTS, chercher, norm } from './catalogue';
import { dateFr, dateLongue, plus } from './dates';
import { jourComplet, kcalJour, NOM_JOUR } from './besoins';
import { moy } from './tendance';
import { nb } from './quantites';

export type Action = 'journal' | 'recettes' | 'eau' | 'peser' | 'seance' | 'fringale' | 'planning' | 'sync' | 'stabiliser' | 'bilan';
export interface Conseil { id: string; titre: string; texte: string; ton: 'info' | 'bravo' | 'attention'; action?: Action }
const r = Math.round;

/** Signaux qui appellent un avis humain plutôt qu'un conseil automatique. */
export function vigilance(e: Etat): Conseil | null {
  if (e.kgSem != null && e.kgSem < -Math.max(1, e.kg * 0.01)) return { id: 'rapide', ton: 'attention', titre: 'Ton poids baisse vite', texte: `Environ ${nb(-e.kgSem, 1)} kg par semaine sur 4 semaines. C’est plus que prévu : mange à ta faim, protéines comprises, et parles-en à ton médecin si cela continue.` };
  const l = [1, 2, 3].map((i) => e.b.jours.get(plus(e.date, -i))).filter((j): j is Jour => !!j?.complet);
  if (l.length === 3 && l.every((j) => kcalJour(j) < e.dep.bmr * 0.75)) return { id: 'peu', ton: 'attention', titre: 'Tu manges très peu depuis 3 jours', texte: 'Tes apports déclarés sont nettement sous ce que ton corps dépense au repos. Remets un vrai repas en place dès aujourd’hui. Si c’est subi (maladie, moral, douleur), appelle ton médecin.' };
  return null;
}
export function conseils(e: Etat): Conseil[] {
  const c: Conseil[] = [], { cible, mange, heure: h } = e, resteP = cible.p - mange.p, resteK = cible.kcal - mange.kcal, v = vigilance(e); if (v) c.push(v);
  const moments = new Set((e.jour?.entrees ?? []).map((x) => x.moment));
  if (e.recup.niveau === 'bas') c.push({ id: 'recup', ton: 'attention', titre: 'Journée légère conseillée', texte: `${e.recup.signes.filter((s) => !s.bon).map((s) => s.texte.toLowerCase()).join(', ')}. Privilégie la marche ou une séance facile, et ne réduis pas tes repas aujourd’hui.`, action: 'seance' });
  if (cible.type !== 'repos') c.push({ id: 'sport', ton: 'info', titre: NOM_JOUR[cible.type], texte: `${cible.type === 'grosse' ? '200' : '100'} kcal de plus, surtout en féculents autour de la séance. C’est un forfait : inutile de « rembourser » chaque calorie affichée par la montre.` });
  if (h >= 11 && !mange.kcal) c.push({ id: 'rien', ton: 'info', titre: 'Rien de noté pour l’instant', texte: 'Un repas approximatif vaut mieux qu’un journal vide. Tu pourras corriger les quantités ensuite.', action: 'journal' });
  if (h >= 16 && resteP > 45 && mange.kcal) c.push({ id: 'prot', ton: 'info', titre: `Encore ${r(resteP)} g de protéines`, texte: 'Prévois un dîner autour d’un poisson, d’une viande maigre, d’œufs ou de légumineuses, et un laitage nature.', action: 'recettes' });
  if (h >= 17 && cible.f - mange.f > 14 && mange.kcal) c.push({ id: 'fibres', ton: 'info', titre: 'Un peu plus de fibres ce soir', texte: 'Une grosse portion de légumes et un fruit suffisent, ou 150 g de lentilles cuites.', action: 'recettes' });
  if (h >= 14 && e.eau < e.p.eau * 0.4) c.push({ id: 'eau', ton: 'info', titre: 'Pense à boire', texte: `${nb(e.eau / 1000, 1)} L notés. Un grand verre maintenant, un autre au prochain repas.`, action: 'eau' });
  if (mange.kcal > cible.kcal * 1.12) c.push({ id: 'plus', ton: 'info', titre: 'Journée plus copieuse', texte: 'Ça arrive et ça ne change rien à la tendance. Reprends simplement ton rythme au prochain repas, sans sauter de repas ni compenser demain.' });
  if (h >= 20 && moments.has('din') && resteK > 500) c.push({ id: 'moins', ton: 'info', titre: 'Il te reste de la marge', texte: `Environ ${r(resteK / 10) * 10} kcal sous le repère du jour. Si tu as faim, prends une collation protéinée.`, action: 'recettes' });
  if (e.stagne) c.push({ id: 'stagne', ton: 'info', titre: 'Ton poids est stable depuis 3 semaines', texte: stagnationTexte(e), action: 'bilan' });
  if (!e.pesee || e.pesee < plus(e.date, -9)) c.push({ id: 'peser', ton: 'info', titre: 'Pesée de la semaine', texte: 'Une à trois pesées par semaine, le matin à jeun, suffisent pour suivre la tendance.', action: 'peser' });
  if (mange.kcal && Math.abs(resteK) <= cible.kcal * 0.08 && resteP < 15 && h >= 19) c.push({ id: 'ok', ton: 'bravo', titre: 'Journée bien équilibrée', texte: 'Énergie et protéines sont dans la cible.' });
  if (!c.length) c.push({ id: 'base', ton: 'info', titre: 'Prochain repas', texte: 'La moitié de l’assiette en légumes, un quart en protéines, un quart en féculents. Simple et suffisant.', action: 'recettes' });
  return c.slice(0, 4);
}
export function stagnationTexte(e: Etat): string {
  const n = Array.from({ length: 21 }, (_, i) => e.b.jours.get(plus(e.date, -1 - i))).filter((j) => jourComplet(j, e.dep.bmr)).length;
  return n < 14 ? `Seules ${n} journées sur 21 sont complètes dans ton journal : l’écart vient souvent de là (huile, sauces, boissons, grignotage). Pèse les portions quelques jours avant de changer quoi que ce soit.`
    : 'Ton journal est bien rempli. L’application réajuste ta dépense avec ton évolution réelle, par pas de 100 kcal au plus. Avant de manger moins, regarde le sommeil, les pas et le tour de taille. Deux semaines au maintien sont aussi une bonne option.';
}

export interface Habitude { texte: string; bon: boolean }
/** Régularités du journal sur 28 jours ; aucune conclusion sous 8 jours renseignés. */
export function habitudes(e: Etat): { n: number; l: Habitude[] } {
  const js = Array.from({ length: 28 }, (_, i) => plus(e.date, -1 - i)).map((d) => ({ d, j: e.b.jours.get(d) })).filter((x) => jourComplet(x.j, e.dep.bmr)) as { d: string; j: Jour }[]; const l: Habitude[] = [], n = js.length; if (n < 8) return { n, l };
  const we = (d: string) => [0, 6].includes(new Date(d + 'T12:00').getDay()), t = (f: (x: { d: string; j: Jour }) => number, s = js) => moy(s.map(f)), som = (k: 'p' | 'f') => (x: { j: Jour }) => x.j.entrees.reduce((a, b) => a + b[k], 0);
  const p = t(som('p')), f = t(som('f')); l.push(p >= e.cible.p * 0.9 ? { texte: `Protéines régulières : ${r(p)} g par jour en moyenne.`, bon: true } : { texte: `Protéines un peu basses : ${r(p)} g par jour pour un repère de ${e.cible.p} g.`, bon: false });
  l.push(f >= 25 ? { texte: `Bonne part de fibres : ${r(f)} g par jour.`, bon: true } : { texte: `${r(f)} g de fibres par jour. Un légume et une légumineuse de plus aideraient aussi la satiété.`, bon: false });
  const a = js.filter((x) => we(x.d)), b = js.filter((x) => !we(x.d)); if (a.length >= 3 && b.length >= 5) { const d = t((x) => kcalJour(x.j), a) - t((x) => kcalJour(x.j), b); if (d > 350) l.push({ texte: `Week-ends plus copieux : environ ${r(d / 50) * 50} kcal de plus par jour qu’en semaine.`, bon: false }); }
  const sauts = (['pd', 'dej'] as Moment[]).map((m) => ({ m, k: js.filter((x) => !x.j.entrees.some((y) => y.moment === m)).length })).filter((x) => x.k >= n * 0.4); for (const s of sauts) l.push({ texte: `${NOM_MOMENT[s.m]} non noté ${s.k} jours sur ${n}. Aucun problème si c’est ton rythme et que tu n’as pas faim ensuite.`, bon: true });
  const soir = t((x) => x.j.entrees.filter((y) => y.moment === 'din').reduce((q, y) => q + y.kcal, 0) / kcalJour(x.j)); if (soir > 0.45) l.push({ texte: `Le dîner pèse ${r(soir * 100)} % de la journée. Un déjeuner ou une collation plus solide peut calmer la faim du soir.`, bon: false });
  return { n, l };
}
export function difficultes(e: Etat): string[] {
  const l = e.b.fringales.filter((f) => f.date.slice(0, 10) >= plus(e.date, -30)), o: string[] = []; if (l.length < 3) return o;
  const top = (k: (x: (typeof l)[number]) => string) => { const m = new Map<string, number>(); for (const x of l) m.set(k(x), (m.get(k(x)) ?? 0) + 1); return [...m].sort((a, b) => b[1] - a[1])[0]; };
  const [c, n] = top((x) => x.cause); if (n >= 2) o.push(`${n} envies sur ${l.length} liées à : ${c.toLowerCase()}.`);
  const [t, m] = top((x) => { const h = new Date(x.date).getHours(); return h < 12 ? 'le matin' : h < 18 ? 'l’après-midi' : 'le soir'; }); if (m >= l.length * 0.6) o.push(`Elles arrivent surtout ${t}. Une collation prévue juste avant peut suffire.`);
  const court = l.filter((x) => (e.fusion.get(x.date.slice(0, 10))?.v.sommeil ?? 999) < 390).length; if (court >= 2 && court >= l.length * 0.5) o.push('La moitié au moins tombe après une nuit de moins de 6 h 30. Le sommeil est ici ton meilleur levier.');
  return o;
}

export const CAUSES = ['Faim réelle', 'Stress ou tension', 'Fatigue', 'Ennui', 'Envie de sucré', 'Repas trop léger', 'Horaires décalés'];
export function aideFringale(cause: string, e: Etat): string[] {
  const k = e.cible.kcal - e.mange.kcal, marge = k > 150 ? 'Tu as la place dans ta journée.' : 'Même au-dessus du repère, une vraie faim se respecte.';
  const m: Record<string, string[]> = {
    'Faim réelle': [`Mange. ${marge}`, 'Skyr et fruit, deux œufs durs, ou pain complet et jambon : protéines et fibres calent mieux.', 'Si ça revient chaque jour à la même heure, renforce le repas d’avant.'],
    'Stress ou tension': ['Pose-toi 5 minutes : respire lentement, 6 secondes à l’expiration, ou sors marcher.', 'Si l’envie est toujours là, sers-toi une portion dans une assiette et prends-la assis, sans écran.'],
    Fatigue: ['La fatigue augmente l’appétit : ce n’est pas un manque de volonté.', 'Collation protéinée, un verre d’eau, et coucher plus tôt si tu peux.'],
    Ennui: ['Change de pièce ou d’activité 10 minutes, puis repose-toi la question.', 'Toujours envie ? Choisis ce qui te ferait vraiment plaisir, en petite portion.'],
    'Envie de sucré': ['Fruit avec fromage blanc, ou deux carrés de chocolat noir après le repas.', 'Aucun aliment n’est interdit : prévu et savouré, il passe très bien dans la journée.'],
    'Repas trop léger': ['Complète maintenant : un laitage nature et une tranche de pain complet.', 'Au prochain repas, vise 30 à 40 g de protéines et une vraie part de légumes.'],
    'Horaires décalés': ['Garde un repas principal avant la prise de service et une collation à emporter.', 'En pleine nuit, préfère petit et digeste : yaourt, banane, soupe, sandwich au pain complet.'],
  };
  return m[cause] ?? m['Faim réelle'];
}

const RESTO: { mots: RegExp; nom: string; oui: string; astuce: string }[] = [
  { mots: /pizz/, nom: 'Pizzeria', oui: 'Une pizza base tomate avec jambon, champignons ou légumes', astuce: 'Partage-la ou garde un tiers, et prends une salade en entrée.' },
  { mots: /burger|fast|mcdo|macdo|quick|kfc/, nom: 'Fast-food', oui: 'Un burger simple avec salade, ou un wrap grillé', astuce: 'Garde les frites en petite portion et prends une boisson sans sucre.' },
  { mots: /kebab|tacos/, nom: 'Kebab', oui: 'L’assiette kebab avec crudités', astuce: 'Une seule sauce, à part, et frites partagées.' },
  { mots: /japon|sushi/, nom: 'Japonais', oui: 'Sashimis, makis, brochettes de poulet, soupe miso', astuce: 'Attention aux tempuras et à la sauce sucrée.' },
  { mots: /chinois|asiat|thai|vietnam/, nom: 'Asiatique', oui: 'Bo bun, soupe pho, plat sauté aux légumes avec riz nature', astuce: 'Limite les fritures à une entrée partagée.' },
  { mots: /indien/, nom: 'Indien', oui: 'Tandoori, dahl de lentilles, riz nature', astuce: 'Un naan pour deux.' },
  { mots: /italien|pates/, nom: 'Italien', oui: 'Pâtes sauce tomate avec viande ou fruits de mer', astuce: 'Portion simple et salade à côté.' },
  { mots: /brasserie|bistro|resto|restaurant|invit/, nom: 'Restaurant', oui: 'Une viande ou un poisson grillé, légumes et pommes de terre', astuce: 'Demande la sauce à part, choisis entrée ou dessert selon ton envie.' },
];
/** Remplacements plus favorables, sans interdire l'original. */
const ALTERNATIVES: [RegExp, string][] = [
  [/chips/, 'Pop-corn maison peu salé, radis ou bâtonnets de carotte avec houmous'], [/soda|coca|sirop|jus/, 'Eau gazeuse avec citron, thé glacé maison non sucré, version sans sucre'], [/biere|vin|alcool/, 'Bière sans alcool ou eau pétillante. Santé publique France conseille au plus 2 verres par jour et pas tous les jours'],
  [/glace/, 'Yaourt glacé maison ou banane mixée congelée'], [/viennoiserie|croissant|chocolatine|pain au chocolat|brioche/, 'Pain complet, beurre en fine couche et deux carrés de chocolat noir'], [/bonbon|chocolat/, 'Deux carrés de chocolat noir avec un fruit'], [/frite/, 'Pommes de terre au Ninja avec 1 cuillère d’huile'],
  [/creme/, 'Crème légère, fromage blanc hors du feu ou lait et Maïzena'], [/riz|pates|semoule/, 'Version complète ou moitié légumineuses, moitié céréale'], [/charcuterie|saucisson|lardon/, 'Jambon blanc, blanc de poulet ou œufs durs'], [/fromage/, 'Portion de 30 g pesée, ou fromage frais en tartine'], [/biscuit|gateau|cookie/, 'Porridge, pain complet et confiture, ou gâteau au yaourt maison'], [/mayo/, 'Sauce au fromage blanc, moutarde et citron'], [/pizza/, 'Pizza maison pâte fine, tomate, jambon et légumes'],
];
export interface Reponse { texte: string; action?: Action; suites?: string[] }
/** Compréhension par mots-clés. Quand rien ne correspond, le coach le dit au lieu d'improviser. */
export function repondre(q: string, e: Etat): Reponse {
  const t = norm(q), a = (re: RegExp) => re.test(t), k = r((e.cible.kcal - e.mange.kcal) / 10) * 10, p = r(e.cible.p - e.mange.p);
  if (a(/vomir|suicid|me faire du mal|me deteste|plus envie de vivre|laxatif|me punir|boulimi|anorexi/)) return { texte: 'Ce que tu décris mérite une vraie écoute, pas un calcul de calories. Tu peux appeler Anorexie Boulimie Info Écoute au 09 69 325 900, ou le 3114 à toute heure si tu penses à te faire du mal. Ton médecin peut aussi t’aider rapidement.' };
  if (a(/douleur|poitrine|malaise|evanou|essouffl|medicament|insuline|ozempic|wegovy|mounjaro|tension arterielle|diabet/)) return { texte: 'Je ne peux pas t’orienter là-dessus : parles-en à ton médecin ou à ton pharmacien. En cas de malaise ou de douleur dans la poitrine, appelle le 15.' };
  if (a(/jeun|detox|sauter un repas|manger moins|1000 kcal|800 kcal|regime|vite|rapidement/)) return { texte: `Aller plus vite se paie souvent en muscle, en fatigue et en reprise. Ton repère actuel, ${nb(e.cible.kcal)} kcal, garde un écart d’environ ${nb(e.base.deficit)} kcal par jour. Pour avancer mieux : protéines à chaque repas, 7 h de sommeil et marche quotidienne.`, suites: ['Je stagne', 'J’ai faim le soir'] };
  if (a(/fringale|faim|grignot|craqu|envie de/)) return { texte: 'On regarde d’abord d’où vient l’envie, puis on choisit quelque chose qui te cale vraiment.', action: 'fringale' };
  if (a(/stagn|plateau|bouge plus|perds plus|maigris pas|ne descend/)) { const s = e.kgSem; return { texte: e.stagne ? stagnationTexte(e) : s == null ? 'Il me faut au moins 5 pesées sur deux semaines pour distinguer une stagnation d’une fluctuation. Le sel, l’eau et le transit font facilement varier le poids de 1 à 2 kg.' : `Ta tendance sur 4 semaines est de ${nb(s, 2)} kg par semaine : ce n’est pas une stagnation. Fie-toi à la courbe, pas à la pesée du jour.`, action: 'bilan' }; }
  if (a(/stabilis|maintien|maintenir|reprendre du poids|apres l objectif/)) return { texte: `Pour stabiliser, on remonte l’énergie par paliers de 100 kcal par semaine jusqu’à ta dépense estimée (${nb(e.dep.kcal)} kcal). On garde les protéines, le sport et une pesée hebdomadaire. Une marge de 2 kg autour du poids visé est normale.`, action: 'stabiliser' };
  if (a(/perdu|deprim|motiv|decourag|marre|nul|rate|honte|coupable|exces|trop mange/)) { const perdu = e.p.poidsInitial - e.kg; return { texte: `Un écart ne défait pas des semaines de travail.${perdu > 0.8 ? ` Ta tendance est à ${nb(perdu, 1)} kg sous ton départ.` : ''} Pas de compensation demain : reprends au prochain repas. Choisis une seule action facile aujourd’hui, comme 20 minutes de marche ou un vrai petit-déjeuner.` }; }
  const resto = RESTO.find((x) => x.mots.test(t)); if (resto && a(/resto|restaurant|invit|manger au|manger a|commande|soir|midi|pizz|kebab|burger|sushi/)) return { texte: `${resto.nom} : ${resto.oui.charAt(0).toLowerCase()}${resto.oui.slice(1)}. ${resto.astuce} Profite du repas : un restaurant ne change pas ta tendance.` };
  if (a(/remplac|alternativ|a la place|equivalent/)) { const alt = ALTERNATIVES.find(([m]) => m.test(t)); if (alt) return { texte: `${alt[1]}. Et si tu tiens à l’original, garde-le, en portion choisie.` }; return { texte: 'Dis-moi quel aliment tu veux remplacer, par exemple « remplacer les chips ».' }; }
  if (a(/avant (la |ma |une )?(seance|sport|muscu|course|rpm|hyrox)/)) return { texte: 'Entre 1 h et 3 h avant : féculents et un peu de protéines, par exemple pain complet et jambon, ou banane et yaourt. Peu de gras et de fibres juste avant une course ou un RPM.' };
  if (a(/apres (la |ma |une )?(seance|sport|muscu|course|rpm|hyrox)|recuperation|recuperer|dormi|sommeil/)) return { texte: `${e.recup.niveau === 'inconnu' ? 'Je n’ai pas de donnée de récupération aujourd’hui.' : `Récupération ${e.recup.niveau === 'bon' ? 'correcte' : e.recup.niveau === 'moyen' ? 'moyenne' : 'faible'} : ${e.recup.signes.map((s) => s.texte.toLowerCase()).join(', ')}.`} Après l’effort : 25 à 40 g de protéines, des féculents au repas suivant et de l’eau.${e.recup.niveau === 'bas' ? ' Aujourd’hui, choisis plutôt la marche.' : ''}` };
  if (a(/eau|boire|hydrat/)) return { texte: `${nb(e.eau / 1000, 1)} L notés sur un repère de ${nb(e.p.eau / 1000, 1)} L. Augmente un peu les jours de sport ou de chaleur, et fie-toi à ta soif.`, action: 'eau' };
  if (a(/protein/)) return { texte: `Repère : ${e.cible.p} g par jour, soit environ ${r(e.cible.p / 4)} g par prise sur quatre prises. ${p > 0 ? `Il te reste ${p} g aujourd’hui.` : 'C’est atteint aujourd’hui.'} Exemples pour 25 g : 110 g de poulet cuit, 200 g de skyr, 4 œufs ou 300 g de lentilles cuites.` };
  if (a(/calorie|combien|reste|besoin/)) return { texte: `Repère du jour : ${nb(e.cible.kcal)} kcal (${NOM_JOUR[e.cible.type].toLowerCase()}). Déjà noté : ${nb(e.mange.kcal)} kcal. ${k > 0 ? `Il reste environ ${nb(k)} kcal et ${Math.max(0, p)} g de protéines.` : 'Le repère est atteint, sans que ce soit une limite stricte.'}` };
  if (a(/cuisin|recette|manger|repas|diner|dejeuner|midi|ce soir|frigo/)) return { texte: `Il reste environ ${nb(Math.max(0, k))} kcal et ${Math.max(0, p)} g de protéines. L’assistant repas te propose des recettes selon ce que tu as à la maison.`, action: 'recettes' };
  if (a(/bilan|semaine|habitude|progres/)) { const h = habitudes(e); return { texte: h.n < 8 ? `Il me faut 8 journées complètes pour repérer tes habitudes : tu en as ${h.n}.` : h.l.map((x) => x.texte).join(' '), action: 'bilan' }; }
  if (a(/poids|objectif|quand/)) return { texte: `Tendance actuelle : ${nb(e.kg, 1)} kg.${e.kgSem != null ? ` Évolution sur 4 semaines : ${e.kgSem > 0 ? '+' : ''}${nb(e.kgSem, 2)} kg par semaine.` : ''} Une perte de 0,3 à 0,8 kg par semaine est un bon rythme. Les dates sont des projections, pas des échéances.`, action: 'bilan' };
  if (a(/bonjour|salut|coucou|hello/)) return { texte: `Salut${e.p.prenom ? ` ${e.p.prenom}` : ''}. Dis-moi ce dont tu as besoin.`, suites: ['Que manger ce soir ?', 'Je vais au restaurant', 'J’ai une fringale'] };
  const al = chercher(ALIMENTS, q, 1)[0]; if (al) return { texte: fiche(al) };
  return { texte: 'Je n’ai pas de réponse fiable à cette question. Je sais t’aider sur le repas du jour, les fringales, le restaurant, les remplacements, la stagnation, la récupération et la stabilisation.', suites: ['Que manger ce soir ?', 'Je stagne', 'Remplacer les chips'] };
}
const fiche = (a: Aliment) => `${a.nom}, pour ${a.portion} g : ${r((a.kcal * a.portion) / 100)} kcal, ${nb((a.p * a.portion) / 100, 1)} g de protéines, ${nb((a.g * a.portion) / 100, 1)} g de glucides, ${nb((a.l * a.portion) / 100, 1)} g de lipides, ${nb((a.f * a.portion) / 100, 1)} g de fibres. Valeurs moyennes.`;

/* ---------- Bilan hebdomadaire ---------- */
export interface Bilan { debut: string; fin: string; jours: number; kcal?: number; cible: number; p?: number; f?: number; poids?: number; dPoids?: number; seances: number; minutes: number; pas?: number; sommeil?: number; bien: string[]; piste: string; texte: string }
export function bilan(e: Etat, debut: string): Bilan {
  const fin = plus(debut, 6), ds = Array.from({ length: 7 }, (_, i) => plus(debut, i)), js = ds.map((d) => e.b.jours.get(d)).filter((j) => jourComplet(j, e.dep.bmr)) as Jour[], m = (f: (j: Jour) => number) => (js.length ? moy(js.map(f)) : undefined);
  const kcal = m(kcalJour), p = m((j) => j.entrees.reduce((a, x) => a + x.p, 0)), f = m((j) => j.entrees.reduce((a, x) => a + x.f, 0));
  const pt = (d: string) => [...e.courbe].reverse().find((x) => x.date <= d), a = pt(plus(debut, -1)), b = pt(fin), poids = b && b.date >= debut ? b.tendance : undefined;
  const act = e.toutes.filter((x) => { const d = new Date(x.debut), j = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; return j >= debut && j <= fin; }), mo = (k: 'pas' | 'sommeil') => { const l = ds.map((d) => e.fusion.get(d)?.v[k]).filter((x): x is number => x != null); return l.length >= 3 ? moy(l) : undefined; };
  const pas = mo('pas'), sommeil = mo('sommeil'), dPoids = poids != null && a ? poids - a.tendance : undefined, minutes = act.reduce((t, x) => t + x.min, 0), bien: string[] = [];
  if (js.length >= 5) bien.push(`${js.length} journées bien renseignées`); if (p != null && p >= e.cible.p * 0.9) bien.push('protéines au rendez-vous'); if (f != null && f >= 25) bien.push('assez de fibres'); if (act.length >= 2) bien.push(`${act.length} séances`); if (minutes >= 150) bien.push('repère de 150 minutes d’activité atteint'); if (sommeil && sommeil >= 420) bien.push('plus de 7 h de sommeil en moyenne'); if (pas && pas >= 7500) bien.push(`${nb(r(pas / 100) * 100)} pas par jour`);
  const piste = js.length < 4 ? 'Noter au moins quatre journées complètes, même approximatives.' : sommeil && sommeil < 390 ? 'Gagner 30 minutes de sommeil : c’est utile à la récupération comme à l’appétit.' : kcal != null && kcal < e.dep.bmr * 0.9 ? 'Manger un peu plus : tes apports notés sont trop bas pour tenir dans la durée.' : p != null && p < e.cible.p * 0.85 ? 'Ajouter une source de protéines au petit-déjeuner ou à la collation.' : f != null && f < 22 ? 'Ajouter une portion de légumes ou de légumineuses par jour.' : act.length < 2 ? 'Caler deux séances ou trois marches de 30 minutes dans l’agenda.' : 'Garder exactement ce rythme.';
  const texte = `${bien.length ? `Points solides : ${bien.join(', ')}.` : 'Semaine peu renseignée.'}${dPoids != null ? ` Tendance de poids : ${dPoids > 0 ? '+' : ''}${nb(dPoids, 1)} kg.` : ''}`;
  return { debut, fin, jours: js.length, kcal, cible: e.cible.base, p, f, poids, dPoids, seances: act.length, minutes, pas, sommeil, bien, piste, texte };
}
export const titreBilan = (b: Bilan) => `Semaine du ${dateFr(b.debut)} au ${dateFr(b.fin)}`;

/* ---------- Export CSV ---------- */
// Une cellule qui commence par = + - @ serait exécutée comme une formule par un tableur : on la neutralise.
const cel = (v: unknown) => { if (v == null) return ''; if (typeof v === 'number') return String(Math.round(v * 100) / 100).replace('.', ','); let s = String(v); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
export const csv = (tete: string[], l: unknown[][]) => '\uFEFF' + [tete, ...l].map((x) => x.map(cel).join(';')).join('\r\n');
export { dateLongue };
