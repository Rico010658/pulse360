/* ==========================================================================
   Module 21 bis : guide saisonnier des espaces verts (caserne, Centre-Val de
   Loire) et plan de travail quotidien par agent, établi selon le mois, la
   saison, les événements de la caserne et la fiche de poste.
   Le plan est une PROPOSITION : il n'est enregistré qu'après validation.
   ========================================================================== */

/* ---------- Fiche de poste (agent technique des espaces verts — RIFSEEP groupe 2) ---------- */
const GV_FICHE = [
  ['ev', 'Opérations courantes d’entretien des espaces verts'],
  ['secu', 'Respect des normes de sécurité et des procédures qualité'],
  ['surv', 'Surveillance des infrastructures de la caserne'],
  ['auto', 'Entretien de premier niveau du parc automobile de la section commandement'],
  ['manu', 'Manutention interne (missions de la section commandement)'],
  ['loge', 'Vérification des logements attribués aux stagiaires et aux GAV'],
  ['mat', 'Entretien du matériel'],
  ['devis', 'Établissement de devis relatifs à l’entretien des espaces verts'],
];
const GV_DOM = Object.fromEntries(GV_FICHE);
const SAISONS = { 12: 'Hiver', 1: 'Hiver', 2: 'Hiver', 3: 'Printemps', 4: 'Printemps', 5: 'Printemps', 6: 'Été', 7: 'Été', 8: 'Été', 9: 'Automne', 10: 'Automne', 11: 'Automne' };
/** Intervalles (jours) entre deux réalisations. */
const GV_FREQ = { quot: [1, 'Chaque jour'], bihebdo: [3, '2 fois par semaine'], hebdo: [7, 'Chaque semaine'], quinz: [14, 'Tous les 15 jours'], mens: [28, 'Chaque mois'], saison: [150, 'Une fois dans la période'] };
const MOIS_C = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const M_ALL = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const SEC_BASE = 'EPI : chaussures de sécurité, gants.';
/**
 * Catalogue des travaux. m : mois concernés ; f : fréquence (ou { mois: fréquence }) ;
 * h : durée indicative (h) ; j : jour préférentiel (1 = lundi … 5 = vendredi) ; p : priorité (1 à 3).
 */
const GV_GUIDE = [
  // — Surveillance et sûreté
  { id: 'surv-tour', dom: 'surv', label: 'Tour de surveillance des infrastructures', nature: 'Tour de surveillance des infrastructures', zone: 'Ensemble du site', m: M_ALL, f: 'quot', h: 0.5, p: 3, first: true,
    conseil: "Clôture périphérique, portails, barrières, éclairage extérieur, façades et toitures visibles, regards et avaloirs. Toute brèche, dégradation ou objet suspect est signalé immédiatement au poste de garde et au N+1, puis consigné en anomalie.", sec: SEC_BASE + ' Badge porté ; respect des zones à accès réglementé.' },
  { id: 'surv-cloture', dom: 'surv', label: 'Dégagement de la végétation le long de la clôture, des caméras et des éclairages', nature: 'Débroussaillage', zone: 'Clôture périphérique', m: [4, 5, 6, 7, 8, 9, 10], f: 'mens', h: 3, p: 2,
    conseil: "Maintenir une bande dégagée de part et d'autre de la clôture et autour des caméras, projecteurs, portails et du poste de garde : la visibilité participe à la sûreté du site.", sec: 'Débroussailleuse : visière ou lunettes, protection auditive, jambières, gants ; périmètre de sécurité de 15 m.' },
  { id: 'surv-gouttieres', dom: 'surv', label: 'Nettoyage des avaloirs, caniveaux et descentes d’eaux pluviales accessibles du sol', nature: 'Nettoyage des abords', zone: 'Ensemble du site', m: [11, 12, 1], f: 'saison', h: 2, p: 2,
    conseil: 'Après la chute des feuilles, éviter les engorgements et inondations des sous-sols. Ne pas monter sur les toitures : signaler les gouttières obstruées en hauteur pour intervention spécialisée.', sec: SEC_BASE + ' Aucun travail en hauteur sans moyen adapté.' },
  // — Espaces verts
  { id: 'ev-honneur', dom: 'ev', label: 'Tonte et finitions de la cour d’honneur et des abords du mât des couleurs', nature: 'Tonte', zone: "Cour d'honneur", m: [4, 5, 6, 7, 8, 9, 10], f: { 4: 'hebdo', 5: 'hebdo', 6: 'hebdo', 7: 'quinz', 8: 'quinz', 9: 'hebdo', 10: 'quinz' }, h: 1.5, p: 3, j: 4,
    conseil: 'Espace de cérémonie (levée des couleurs, prises d’armes) : entretien soigné, bordures nettes, aucun déchet. Intervenir en dehors des cérémonies et prises d’armes.', sec: 'Protection auditive ; tonte interdite en présence de personnes à proximité immédiate.' },
  { id: 'ev-tonte', dom: 'ev', label: 'Tonte des pelouses du site', nature: 'Tonte', zone: 'Parc nord', m: [3, 4, 5, 6, 7, 8, 9, 10, 11], f: { 3: 'quinz', 4: 'hebdo', 5: 'hebdo', 6: 'hebdo', 7: 'quinz', 8: 'quinz', 9: 'hebdo', 10: 'quinz', 11: 'mens' }, h: 3, p: 2,
    conseil: 'Hauteur de coupe 5 à 7 cm ; la relever (8 cm et plus) en période sèche ou de canicule. Première tonte haute fin mars, dernière fin octobre ou en novembre selon la pousse. Pas de tonte sur sol détrempé ou gelé.', sec: 'Autoportée : autorisation de conduite ; vérifier l’absence de pierres et d’objets ; pente : prudence au retournement.' },
  { id: 'ev-bordures', dom: 'ev', label: 'Bordures, coupe-bordures et pieds de murs', nature: 'Débroussaillage', zone: 'Abords bâtiment A', m: [4, 5, 6, 7, 8, 9, 10], f: 'quinz', h: 2, p: 1,
    conseil: 'Finitions après tonte, pieds d’arbres protégés (ne pas blesser les troncs).', sec: 'Visière, protection auditive, jambières.' },
  { id: 'ev-desherb', dom: 'ev', label: 'Désherbage mécanique ou thermique des allées, cours et parkings', nature: 'Désherbage', zone: 'Parking principal', m: [3, 4, 5, 6, 7, 8, 9, 10], f: 'quinz', h: 2, p: 1,
    conseil: 'Zéro produit phytosanitaire : binette, désherbeur thermique, brosse rotative, paillage. Intervenir sur jeunes pousses, plus efficace.', sec: 'Désherbeur thermique : jamais près de matières sèches ni en période de sécheresse ; extincteur à proximité.' },
  { id: 'ev-massifs', dom: 'ev', label: 'Entretien des massifs (désherbage manuel, taille des fleurs fanées)', nature: 'Désherbage', zone: "Cour d'honneur", m: [4, 5, 6, 7, 8, 9, 10], f: 'quinz', h: 1.5, p: 1, conseil: 'Griffage léger, retrait des fleurs fanées, contrôle des tuteurs.', sec: SEC_BASE },
  { id: 'ev-arrosage', dom: 'ev', label: 'Arrosage des massifs, jardinières et plantations récentes', nature: 'Arrosage', zone: "Cour d'honneur", m: [5, 6, 7, 8, 9], f: { 5: 'hebdo', 6: 'bihebdo', 7: 'bihebdo', 8: 'bihebdo', 9: 'hebdo' }, h: 1, p: 2, first: true,
    conseil: 'Arroser tôt le matin, au pied, à fond et moins souvent. Respecter les arrêtés préfectoraux de restriction d’eau en vigueur (niveau de sécheresse du département).', sec: 'Chaleur : hydratation, couvre-chef, pauses à l’ombre.' },
  { id: 'ev-fleur', dom: 'ev', label: 'Fleurissement : plantation des annuelles et des jardinières', nature: 'Plantation', zone: "Cour d'honneur", m: [5, 6], f: 'saison', h: 3, p: 2, conseil: 'Après les « saints de glace » (11 au 13 mai) : risque de gelée écarté en Centre-Val de Loire. Paillage au pied.', sec: SEC_BASE + ' Port de charges : sacs de terreau à deux ou au diable.' },
  { id: 'ev-haies-hiver', dom: 'ev', label: 'Taille des haies (taille de fin d’hiver)', nature: 'Taille de haies', zone: 'Haies périphériques', m: [2, 3], f: 'saison', h: 4, p: 2, until: '03-15',
    conseil: 'À terminer avant le 15 mars (début de la nidification). Taille de formation, évacuation des branches au broyeur ou en déchetterie.', sec: 'Taille-haie : lunettes, gants, protection auditive ; pas de taille depuis une échelle instable.' },
  { id: 'ev-haies-automne', dom: 'ev', label: 'Taille des haies (taille d’automne)', nature: 'Taille de haies', zone: 'Haies périphériques', m: [9, 10], f: 'saison', h: 4, p: 2,
    conseil: 'Après la période de nidification (après le 31 juillet). Taille principale de l’année.', sec: 'Taille-haie : lunettes, gants, protection auditive.' },
  { id: 'ev-arbustes', dom: 'ev', label: 'Taille des arbustes à fleurs', nature: 'Taille de haies', zone: 'Abords bâtiment A', m: [2, 3, 5, 6], f: 'saison', h: 2, p: 1, conseil: 'Arbustes à floraison estivale : en fin d’hiver. Arbustes à floraison printanière : juste après la floraison (mai-juin).', sec: SEC_BASE },
  { id: 'ev-elagage', dom: 'ev', label: 'Taille et élagage des arbres accessibles du sol ; recensement des branches dangereuses', nature: 'Élagage', zone: 'Parc nord', m: [11, 12, 1, 2], f: 'saison', h: 3, p: 2,
    conseil: 'Hors période de végétation et hors gel. Au-delà de ce qui se fait au sol (perche) : établir un devis pour une entreprise spécialisée (nacelle, abattage).', sec: 'Casque, lunettes, gants ; balisage de la zone de chute ; aucun élagage sur échelle.' },
  { id: 'ev-feuilles', dom: 'ev', label: 'Ramassage des feuilles (cheminements, cours, parkings)', nature: 'Ramassage des feuilles', zone: 'Abords bâtiment A', m: [10, 11, 12], f: { 10: 'hebdo', 11: 'bihebdo', 12: 'hebdo' }, h: 2, p: 2,
    conseil: 'Priorité aux cheminements piétons, escaliers et accès (feuilles mouillées glissantes). Feuilles valorisées en paillage ou compost.', sec: 'Souffleur : protection auditive et lunettes, pas de projection vers les personnes ni les véhicules.' },
  { id: 'ev-scarif', dom: 'ev', label: 'Scarification, aération et regarnissage des pelouses', nature: 'Scarification / aération', zone: "Cour d'honneur", m: [3, 4, 9, 10], f: 'saison', h: 3, p: 1, conseil: 'Au printemps ou au début de l’automne, sur sol ressuyé ; regarnir les zones dégarnies.', sec: SEC_BASE + ' Protection auditive.' },
  { id: 'ev-plant', dom: 'ev', label: 'Plantations d’automne (bulbes, arbustes, arbres)', nature: 'Plantation', zone: 'Parc nord', m: [10, 11, 12], f: 'saison', h: 3, p: 1, conseil: '« À la Sainte-Catherine (25 novembre), tout bois prend racine » : période idéale pour arbres et arbustes. Bulbes de printemps en octobre.', sec: SEC_BASE },
  { id: 'ev-paillage', dom: 'ev', label: 'Paillage des massifs et pieds d’arbres', nature: 'Paillage', zone: 'Abords bâtiment A', m: [3, 4, 11], f: 'saison', h: 2, p: 1, conseil: 'Limite le désherbage et l’arrosage ; utiliser le broyat des tailles du site.', sec: SEC_BASE },
  { id: 'ev-dechets', dom: 'ev', label: 'Gestion des déchets verts (compostage, broyage, évacuation)', nature: 'Traitement des déchets verts', zone: 'Atelier / local matériel', m: M_ALL, f: 'mens', h: 1, p: 1, conseil: 'Brûlage des déchets verts à l’air libre interdit : compost, broyat en paillage, déchetterie.', sec: SEC_BASE },
  { id: 'ev-hiver', dom: 'ev', label: 'Préparation de la viabilité hivernale (sel, pelles, raclettes, accès prioritaires)', nature: 'Déneigement / salage', zone: 'Poste de garde / accès', m: [11], f: 'saison', h: 1, p: 2, conseil: 'Vérifier le stock de sel et le matériel. Accès prioritaires : poste de garde, entrées piétons et véhicules, escaliers, accès des secours. Le déneigement lui-même se déclenche selon la météo.', sec: SEC_BASE },
  { id: 'ev-poste', dom: 'surv', label: 'Propreté et visibilité des abords du poste de garde et des entrées', nature: 'Nettoyage des abords', zone: 'Poste de garde / accès', m: M_ALL, f: 'hebdo', h: 1, p: 2, j: 1, conseil: 'Première image de la caserne : signalétique lisible, champ de vision du poste dégagé, poubelles vidées.', sec: SEC_BASE + ' Ne pas gêner la circulation aux entrées.' },
  // — Parc automobile de la section commandement (1er niveau)
  { id: 'auto-niv', dom: 'auto', label: 'Entretien de premier niveau des véhicules de la section (niveaux, pressions, éclairage, lot de bord)', nature: 'Entretien 1er niveau véhicules', zone: 'Parc automobile SC', m: M_ALL, f: 'hebdo', h: 1, p: 2, j: 1,
    conseil: 'Huile, liquide de refroidissement, lave-glace (antigel en hiver), pression des pneus à froid, éclairage, propreté, carnet de bord. Tout défaut est signalé au gestionnaire du pool : pas de réparation mécanique.', sec: SEC_BASE + ' Moteur froid ; frein de parc serré.' },
  { id: 'auto-lavage', dom: 'auto', label: 'Nettoyage des véhicules de la section', nature: 'Nettoyage de véhicule', zone: 'Parc automobile SC', m: M_ALL, f: 'quinz', h: 1.5, p: 1, j: 4, conseil: 'Intérieur et extérieur ; aire de lavage prévue à cet effet (eaux usées).', sec: SEC_BASE },
  // — Manutention
  { id: 'manu', dom: 'manu', label: 'Créneau de manutention interne (demandes de la section commandement)', nature: 'Manutention', zone: 'Ensemble du site', m: M_ALL, f: 'hebdo', h: 1.5, p: 1, j: 3, conseil: 'Déménagements de bureaux, installation de salles, livraisons. Créneau ajustable selon les demandes reçues.', sec: 'Gestes et postures ; charges lourdes à deux ou avec diable / transpalette.' },
  // — Logements
  { id: 'loge-mens', dom: 'loge', label: 'Contrôle des logements vacants (aération, fuites, chauffage, détecteurs de fumée)', nature: 'Vérification de logement', zone: 'Logements stagiaires / GAV', m: M_ALL, f: 'mens', h: 2, p: 1, conseil: 'En hiver : hors-gel et chauffage ; en été : aération. Toute anomalie est saisie dans Hébergements › Anomalies.', sec: SEC_BASE + ' Ne jamais entrer dans un logement occupé sans l’accord de l’occupant ou de la hiérarchie.' },
  // — Matériel
  { id: 'mat-hebdo', dom: 'mat', label: 'Entretien courant du matériel (nettoyage, affûtage, graissage, pleins)', nature: 'Entretien du matériel', zone: 'Atelier / local matériel', m: M_ALL, f: 'hebdo', h: 1, p: 2, j: 5, conseil: 'Nettoyer après usage, contrôler lames et fils, stocker le carburant dans des bidons homologués, local fermé.', sec: 'Moteur arrêté et bougie débranchée pour toute intervention sur les lames.' },
  { id: 'mat-hiver', dom: 'mat', label: 'Révision et hivernage du matériel motorisé', nature: 'Entretien du matériel', zone: 'Atelier / local matériel', m: [11, 12, 1], f: 'saison', h: 4, p: 2, conseil: 'Vidange, filtres, bougies, affûtage des lames, vidange ou stabilisation du carburant. Révision lourde : devis atelier agréé.', sec: SEC_BASE + ' Huiles usagées en filière de collecte.' },
  { id: 'mat-reprise', dom: 'mat', label: 'Remise en route du matériel avant la saison de tonte', nature: 'Entretien du matériel', zone: 'Atelier / local matériel', m: [2, 3], f: 'saison', h: 2, p: 2, conseil: 'Essais, niveaux, pression des pneus de l’autoportée, contrôle des sécurités (arrêt d’urgence, présence opérateur).', sec: SEC_BASE },
  { id: 'mat-atelier', dom: 'mat', label: 'Rangement et nettoyage de l’atelier et du local matériel', nature: 'Entretien du matériel', zone: 'Atelier / local matériel', m: M_ALL, f: 'mens', h: 1, p: 1, conseil: 'Inventaire rapide des consommables ; besoins saisis dans « Fournitures ».', sec: SEC_BASE },
  // — Devis
  { id: 'devis-print', dom: 'devis', label: 'Préparation des devis de printemps (plants, terreau, travaux externalisés)', nature: 'Établissement de devis', zone: 'Ensemble du site', m: [1, 2], f: 'saison', h: 2, p: 2, conseil: 'Recenser les besoins, demander plusieurs devis, transmettre au N+1 pour validation selon les règles de la commande publique.', sec: '—' },
  { id: 'devis-auto', dom: 'devis', label: 'Préparation des devis d’automne et d’hiver (élagage, abattage, plantations)', nature: 'Établissement de devis', zone: 'Ensemble du site', m: [9, 10], f: 'saison', h: 2, p: 2, conseil: 'Travaux en hauteur ou dangereux : toujours externalisés. Joindre photos et localisation.', sec: '—' },
];
/** Cérémonies fixes : mise en valeur de la cour d'honneur les jours ouvrés qui précèdent. */
const GV_CEREMONIES = [['05-08', 'Commémoration du 8 mai 1945'], ['07-14', 'Fête nationale (14 juillet)'], ['11-11', 'Commémoration du 11 novembre'], ['11-26', 'Sainte-Geneviève, patronne de la gendarmerie (26 novembre)']];
const GV_MONTH_NOTES = {
  1: 'Repos végétatif. Taille et élagage hors gel, révision du matériel, viabilité hivernale, préparation des devis de printemps.',
  2: 'Fin de la taille des arbres et arbustes, taille des haies à terminer avant le 15 mars, remise en route du matériel, plantations hors gel.',
  3: 'Reprise de la végétation. Première tonte haute en fin de mois, scarification, paillage, désherbage des allées. Gelées encore possibles.',
  4: 'Démarrage des tontes hebdomadaires, désherbage, dégagement de la clôture. Préparer la cour d’honneur pour le 8 mai.',
  5: 'Pleine pousse. Plantations et fleurissement après les saints de glace (11 au 13 mai), taille des arbustes défleuris, cérémonie du 8 mai.',
  6: 'Tontes, arrosage, fleurissement. Pas de taille des haies (nidification). Fortes chaleurs : travaux physiques tôt le matin.',
  7: 'Cour d’honneur impeccable pour le 14 juillet. Arrosage (arrêtés sécheresse), tonte espacée et coupe relevée. Canicule : horaires adaptés.',
  8: 'Période de congés : priorité à l’arrosage, aux abords des accès et à la sûreté. Tonte réduite si sec.',
  9: 'Reprise de la pousse, scarification et regarnissage, taille d’automne des haies, devis des plantations et de l’élagage.',
  10: 'Ramassage des feuilles, plantation des bulbes, dernières tontes, taille des haies.',
  11: 'Feuilles, avaloirs et caniveaux, plantations d’arbres, cérémonies du 11 novembre et de la Sainte-Geneviève, hivernage du matériel, préparation de la viabilité hivernale.',
  12: 'Élagage hors gel, viabilité hivernale (déneigement, salage selon météo), révision du matériel, bilan annuel.',
};
const GV_CASERNE = [
  ['Cour d’honneur et mât des couleurs', 'Lieu des cérémonies, des prises d’armes et de la levée des couleurs : entretien prioritaire et irréprochable, surtout avant le 8 mai, le 14 juillet, le 11 novembre, la Sainte-Geneviève (26 novembre), les remises de décorations et les visites d’autorités. Pas de travaux bruyants pendant une cérémonie.'],
  ['Sûreté du site', 'Végétation dégagée le long de la clôture, autour des caméras, des éclairages, des portails et du poste de garde. Toute brèche, dégradation ou présence suspecte est signalée sans délai au poste de garde et au N+1. Badge porté, zones à accès réglementé respectées.'],
  ['Coordination avec le poste de garde', 'Prévenir le poste de garde des travaux près des accès ou bruyants, ainsi que de la zone d’intervention en cas de travail isolé. Ne jamais encombrer les accès ni les voies des secours.'],
  ['Vie de la caserne', 'Logements et personnels de nuit : engins bruyants à des horaires compatibles avec le repos. Respect des cérémonies, couleurs et rassemblements.'],
  ['Logements stagiaires et GAV', 'Vérification technique avant chaque entrée et après chaque sortie (plomberie, électricité visible, chauffage, détecteur de fumée, propreté). Discrétion : pas d’entrée dans un logement occupé sans accord.'],
  ['Parc automobile de la section', 'Entretien de premier niveau uniquement (niveaux, pressions, éclairage, propreté, lot de bord) ; tout défaut est signalé au gestionnaire. Nettoyage après les missions.'],
];
const GV_REGLES = [
  ['Produits phytosanitaires', 'Interdiction pour les personnes publiques d’utiliser des produits phytopharmaceutiques pour l’entretien des espaces verts, forêts, promenades et voiries accessibles ou ouverts au public (code rural et de la pêche maritime, art. L. 253-7, dit « loi Labbé », depuis le 1er janvier 2017), étendue depuis le 1er juillet 2022 à d’autres lieux par arrêté du 15 janvier 2021. Application exacte à l’emprise de la caserne : à vérifier auprès du service infrastructure. En pratique : zéro phyto (désherbage mécanique, thermique, paillage).'],
  ['Brûlage des déchets verts', 'Brûlage à l’air libre interdit (règlement sanitaire départemental ; code de l’environnement). Compostage, broyage ou déchetterie. Référence exacte à vérifier.'],
  ['Haies et oiseaux', 'Éviter la taille des haies et l’élagage du 15 mars au 31 juillet (nidification). Obligation pour les exploitations agricoles, recommandation de l’Office français de la biodiversité dans les autres cas. La destruction de nids d’espèces protégées est interdite (code de l’environnement, art. L. 411-1).'],
  ['Restrictions d’eau', 'En été, respecter les arrêtés préfectoraux de limitation des usages de l’eau (niveau de vigilance du département, consultable sur VigiEau).'],
  ['Sécurité au travail', 'Équipements de protection adaptés à chaque engin. Autorisation de conduite délivrée par l’employeur pour les engins automoteurs à conducteur porté, comme l’autoportée (code du travail, art. R. 4323-56, à vérifier). Pas de travail en hauteur sans moyen adapté. Prévention chaleur et froid. Travail isolé signalé.'],
];

/* ---------- Jours fériés (France) ---------- */
function easter(y) { const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), mo = Math.floor((h + l - 7 * m + 114) / 31), da = ((h + l - 7 * m + 114) % 31) + 1; return `${y}-${pad(mo)}-${pad(da)}`; }
function holidays(y) {
  const e = easter(y);
  return { [`${y}-01-01`]: 'Jour de l’an', [addDays(e, 1)]: 'Lundi de Pâques', [`${y}-05-01`]: 'Fête du travail', [`${y}-05-08`]: 'Victoire 1945', [addDays(e, 39)]: 'Ascension', [addDays(e, 50)]: 'Lundi de Pentecôte', [`${y}-07-14`]: 'Fête nationale', [`${y}-08-15`]: 'Assomption', [`${y}-11-01`]: 'Toussaint', [`${y}-11-11`]: 'Armistice 1918', [`${y}-12-25`]: 'Noël' };
}
function holidayOf(d) { return holidays(+d.slice(0, 4))[d] || ''; }

/* ---------- Moteur du plan de travail ---------- */
function gvFreq(g, month) { const f = typeof g.f === 'object' ? g.f[month] : g.f; return GV_FREQ[f] || GV_FREQ.mens; }
function gvActiveIn(g, d) { const mo = +d.slice(5, 7); if (!g.m.includes(mo)) return false; if (g.until && d.slice(5) > g.until && mo === +g.until.slice(0, 2)) return false; return true; }
/** Dernière date (réalisée ou planifiée) d'une activité du guide, avant le jour donné inclus. */
function gvLast(gid, before, extra) {
  let last = '';
  for (const i of DB.all('gv_interventions')) if (i.guide === gid && statusKind('gv_interventions', i.statut) !== 'cancel' && i.date <= before && i.date > last) last = i.date;
  for (const p of extra) if (p.guide === gid && p.date <= before && p.date > last) last = p.date;
  return last;
}
/** Échéances liées aux autres modules (logements, véhicules, cérémonies, agenda). */
function gvEventTasks(d) {
  const out = [];
  const nextWork = n => { let x = d, k = 0; while (k < n) { x = addDays(x, 1); if (!isWeekend(x) && !holidayOf(x)) k++; } return x; };
  // Cérémonies fixes et événements de l'agenda (cérémonie, prise d'armes, visite…) dans les 3 jours ouvrés
  const horizon = nextWork(2);
  const ev = GV_CEREMONIES.map(([md, l]) => ({ date: d.slice(0, 4) + '-' + md, l })).concat(GV_CEREMONIES.map(([md, l]) => ({ date: (+d.slice(0, 4) + 1) + '-' + md, l })))
    .concat(DB.all('events').filter(e => /c[ée]r[ée]monie|prise d.armes|visite|d[ée]coration|inauguration|couleurs|commémoration/i.test((e.titre || '') + ' ' + (e.type || ''))).map(e => ({ date: e.date, l: e.titre })));
  for (const e of ev) if (e.date > d && e.date <= horizon) out.push({ gid: 'evt-' + e.date, dom: 'ev', label: `Mise en valeur de la cour d’honneur et des abords — ${e.l} (${fmtD(e.date)})`, nature: 'Mise en valeur (cérémonie)', zone: "Cour d'honneur", h: 2, p: 4, motif: 'Événement de la caserne le ' + fmtD(e.date), conseil: 'Tonte, bordures, ramassage, propreté du mât des couleurs et des cheminements ; terminer la veille.', sec: SEC_BASE });
  // Logements : entrées et sorties à J+2 / J-1
  if (DEFS.heb_attributions) for (const a of DB.all('heb_attributions')) {
    if (isArchived('heb_attributions', a)) continue;
    const lg = DB.title('heb_logements', a.logement) || 'logement';
    if (a.entree && a.entree > d && a.entree <= nextWork(2)) out.push({ gid: 'loge-in-' + a.id, dom: 'loge', label: `Vérification du logement ${lg} avant l’entrée du ${fmtD(a.entree)}`, nature: 'Vérification de logement', zone: 'Logements stagiaires / GAV', h: 1, p: 4, motif: 'Entrée prévue (Hébergements)', conseil: 'État technique, propreté, chauffage, détecteur de fumée, clés et badges prêts.', sec: SEC_BASE });
    if (a.sortie && a.sortie < d && a.sortie >= addDays(d, -3) && !a.edlSortie) out.push({ gid: 'loge-out-' + a.id, dom: 'loge', label: `Vérification du logement ${lg} après la sortie du ${fmtD(a.sortie)}`, nature: 'Vérification de logement', zone: 'Logements stagiaires / GAV', h: 1, p: 4, motif: 'Sortie récente (Hébergements)', conseil: 'Relever les dégradations, signaler les réparations en anomalie.', sec: SEC_BASE });
  }
  // Véhicules : nettoyage après restitution
  if (DEFS.reservations) for (const r of DB.all('reservations')) if (r.dateRestitution && r.dateRestitution >= addDays(d, -2) && r.dateRestitution < d) out.push({ gid: 'auto-rest-' + r.id, dom: 'auto', label: `Nettoyage et contrôle du véhicule ${DB.title('vehicules', r.vehicule) || ''} après mission`, nature: 'Nettoyage de véhicule', zone: 'Parc automobile SC', h: 1, p: 3, motif: 'Véhicule restitué le ' + fmtD(r.dateRestitution), conseil: 'Propreté, niveaux, dommages éventuels signalés au gestionnaire.', sec: SEC_BASE });
  // Anomalies espaces verts graves non traitées → devis
  for (const a of DB.all('gv_anomalies')) if (a.gravite === 'Élevée' && !isDone('gv_anomalies', a)) out.push({ gid: 'devis-ano-' + a.id, dom: 'devis', label: `Préparer le devis de remise en état : ${short(a.description, 60)}`, nature: 'Établissement de devis', zone: a.zone || 'Ensemble du site', h: 1, p: 3, once: true, motif: 'Anomalie de gravité élevée ouverte', conseil: 'Photos, localisation, plusieurs devis, transmission au N+1.', sec: '—' });
  return out;
}
/**
 * Propose le plan de travail sur une période : pour chaque agent présent et chaque jour ouvré,
 * une ou plusieurs tâches tenant compte du mois, de la saison, des événements et de la fiche de poste.
 */
function gvProposePlan(from, to, agentIds) {
  const agents = DB.all('gv_agents').filter(a => a.actif !== false && (!agentIds || !agentIds.length || agentIds.includes(a.id)));
  const plan = [];
  for (const d of rangeDays(from, to)) {
    if (isWeekend(d) || holidayOf(d)) continue;
    const present = agents.filter(a => !DB.all('gv_absences').some(x => x.agent === a.id && x.debut <= d && x.fin >= d));
    if (!present.length) continue;
    const mo = +d.slice(5, 7), wd = pd(d).getDay();
    // capacité restante (interventions déjà planifiées ce jour)
    const cap = {}; for (const a of present) cap[a.id] = gvCapacity(a) - DB.all('gv_interventions').filter(i => i.agent === a.id && i.date === d && statusKind('gv_interventions', i.statut) !== 'cancel').reduce((s, i) => s + (+i.duree || 1), 0);
    const already = new Set(DB.all('gv_interventions').filter(i => i.date === d && i.guide).map(i => i.guide));
    // candidats : événements puis catalogue saisonnier
    const cand = [];
    for (const t of gvEventTasks(d)) { if (already.has(t.gid) || plan.some(p => p.guide === t.gid) || DB.all('gv_interventions').some(i => i.guide === t.gid && statusKind('gv_interventions', i.statut) !== 'cancel')) continue; cand.push({ ...t, score: 1000 + t.p * 10 }); }
    for (const g of GV_GUIDE) {
      if (!gvActiveIn(g, d) || already.has(g.id)) continue;
      const [iv, fl] = gvFreq(g, mo); const last = gvLast(g.id, addDays(d, -1), plan);
      const since = last ? dDiff(d, last) : 999;
      if (since < iv) continue;
      if (g.j && g.j !== wd && since < iv * 2 && iv >= 7) continue;          // jour préférentiel, sauf retard
      const overdue = last ? since / iv : 1.5;
      cand.push({ gid: g.id, dom: g.dom, label: g.label, nature: g.nature, zone: g.zone, h: g.h, p: g.p, first: g.first, conseil: g.conseil, sec: g.sec,
        motif: `${SAISONS[mo]} — ${fl.toLowerCase()}${last ? ' (dernière : ' + fmtD(last) + ')' : ' (jamais planifiée)'}`, score: (g.first ? 500 : 0) + g.p * 30 + Math.min(overdue, 4) * 20 + (g.j === wd ? 25 : 0) });
    }
    cand.sort((a, b) => b.score - a.score);
    const got = {}; present.forEach(a => got[a.id] = []);
    for (const t of cand) {
      const a = present.filter(x => cap[x.id] >= t.h || (!got[x.id].length && cap[x.id] > 0)).sort((x, y) => (cap[y.id] - cap[x.id]) || (got[x.id].length - got[y.id].length))[0];
      if (!a) continue;
      cap[a.id] -= t.h; got[a.id].push(t);
    }
    // anticipation : compléter les journées peu chargées avec les travaux de saison bientôt dus
    for (const a of present) {
      if (cap[a.id] < 1) continue;
      const pre = GV_GUIDE.filter(g => gvActiveIn(g, d) && !already.has(g.id) && gvFreq(g, mo)[0] >= 7 && !Object.values(got).some(L => L.some(t => t.gid === g.id)))
        .map(g => { const [iv] = gvFreq(g, mo); const last = gvLast(g.id, addDays(d, -1), plan); const since = last ? dDiff(d, last) : 999; return { g, r: since / iv, last }; })
        .filter(x => x.r >= 0.5).sort((x, y) => y.r - x.r || y.g.p - x.g.p);
      for (const { g, last } of pre) { if (cap[a.id] < Math.min(g.h, 1)) break; const h = Math.min(g.h, cap[a.id]); got[a.id].push({ gid: g.id, dom: g.dom, label: g.label, nature: g.nature, zone: g.zone, h, conseil: g.conseil, sec: g.sec, motif: `${SAISONS[mo]} — anticipation${last ? ' (dernière : ' + fmtD(last) + ')' : ''}` }); cap[a.id] -= h; }
    }
    // au moins une tâche par agent présent : complément saisonnier
    for (const a of present) if (!got[a.id].length && cap[a.id] > 0) {
      const g = GV_GUIDE.filter(x => gvActiveIn(x, d) && x.dom === 'ev').sort((x, y) => y.p - x.p)[0] || GV_GUIDE.find(x => x.id === 'mat-atelier');
      got[a.id].push({ gid: g.id, dom: g.dom, label: g.label, nature: g.nature, zone: g.zone, h: Math.min(g.h, cap[a.id]), conseil: g.conseil, sec: g.sec, motif: SAISONS[mo] + ' — travaux de la saison' });
    }
    for (const a of present) {
      // remplissage matin (jusqu'à 12h00) puis après-midi (à partir de 13h30)
      const start = timeToMin(a.heureDebut || '08:00'); const slots = [{ t: start, end: 720 }, { t: 810, end: 24 * 60 }];
      const L = got[a.id].slice().sort((x, y) => (y.first ? 1 : 0) - (x.first ? 1 : 0) || (y.p || 0) - (x.p || 0) || y.h - x.h);
      const placed = [];
      for (const t of L) { const sl = slots.find(z => z.t + t.h * 60 <= z.end) || slots[1]; placed.push([sl.t, t]); sl.t += t.h * 60; }
      for (const [t0, t] of placed.sort((x, y) => x[0] - y[0]))
        plan.push({ date: d, agent: a.id, guide: t.gid, dom: t.dom, label: t.label, nature: t.nature, zone: t.zone, duree: t.h, heure: pad(Math.floor(t0 / 60)) + ':' + pad(Math.round(t0 % 60)), motif: t.motif, conseil: t.conseil, sec: t.sec, on: true });
    }
  }
  return plan;
}
function gvCreateFromPlan(plan) {
  let n = 0;
  for (const p of plan.filter(x => x.on)) {
    DB.insert('gv_interventions', { date: p.date, heure: p.heure, agent: p.agent, nature: p.nature, zone: p.zone, duree: p.duree, statut: firstStatus('gv_interventions', 'todo'), guide: p.guide,
      description: `${p.label}\nMission (fiche de poste) : ${GV_DOM[p.dom] || ''}\nConseils : ${p.conseil || '—'}\nSécurité : ${p.sec || '—'}` }, { action: 'Création (plan de travail validé)' }); n++;
  }
  return n;
}

/* ---------- Onglet « Plan de travail » ---------- */
function renderGvPlan(host) {
  const t = today(); const st = UI.gvplan = Object.assign({ from: '', to: '', agent: '', plan: null }, UI.gvplan || {});
  if (!st.from) { let d = addDays(t, 1); while (isWeekend(d) || holidayOf(d)) d = addDays(d, 1); st.from = d; st.to = d; }
  const agents = DB.all('gv_agents').filter(a => a.actif !== false);
  const sel = st.plan || [];
  const byDay = {}; sel.forEach((p, i) => { (byDay[p.date] = byDay[p.date] || []).push([p, i]); });
  const mo = +st.from.slice(5, 7);
  host.innerHTML = `<div class="notice">${ic('info')}<div><b>Plan proposé automatiquement</b> selon le mois (${esc(MOIS[mo - 1])}, ${esc(SAISONS[mo].toLowerCase())}), les cérémonies et événements de la caserne, les entrées et sorties de logements, les restitutions de véhicules, les absences et jours fériés, et les missions de la fiche de poste. <b>Rien n’est enregistré avant votre validation.</b></div></div>
    <div class="toolbar"><div class="tb-l"><span class="per">Du <input type="date" data-p="from" value="${esc(st.from)}"> au <input type="date" data-p="to" value="${esc(st.to)}"></span>
      <button class="btn sm" data-q="t">Aujourd'hui</button><button class="btn sm" data-q="n">Prochain jour ouvré</button><button class="btn sm" data-q="w">Semaine prochaine</button>
      <select data-p="agent"><option value="">Tous les agents (${agents.length})</option>${agents.map(a => `<option value="${esc(a.id)}" ${st.agent === a.id ? 'selected' : ''}>${esc(gvAgentName(a))}</option>`).join('')}</select></div>
      <div class="tb-r"><button class="btn primary" data-go>${ic('spark', 'sm')} Proposer le plan</button></div></div>
    ${!agents.length ? '<div class="empty">Aucun agent actif : créez la fiche du jardinier dans l’onglet « Agents ».</div>' : !st.plan ? '<div class="empty">Choisissez la période puis « Proposer le plan ».</div>' : !sel.length ? '<div class="empty">Aucune tâche à proposer sur cette période (jours non ouvrés, absences ou planning déjà complet).</div>' :
    Object.entries(byDay).map(([d, rows]) => `<div class="card" style="margin-bottom:12px"><div class="card-h">${ic('calendar')} ${esc(fmtLong(d))} <span class="r muted small">${esc(SAISONS[+d.slice(5, 7)])}</span></div><div class="card-b" style="padding:0"><table class="t static"><thead><tr><th class="nosort"></th><th class="nosort">Agent</th><th class="nosort">Heure</th><th class="nosort">Tâche</th><th class="nosort">Zone</th><th class="nosort">Durée</th><th class="nosort">Mission</th><th class="nosort">Motif</th></tr></thead><tbody>
      ${rows.map(([p, i]) => `<tr title="${esc('Conseils : ' + (p.conseil || '') + '\nSécurité : ' + (p.sec || ''))}"><td><input type="checkbox" data-on="${i}" ${p.on ? 'checked' : ''}></td><td>${esc(gvAgentName(DB.get('gv_agents', p.agent), false))}</td><td>${esc(p.heure)}</td><td><b>${esc(p.label)}</b></td><td>${esc(p.zone)}</td><td>${fmtNum(p.duree, 1)} h</td><td class="small">${esc(GV_DOM[p.dom] || '')}</td><td class="small muted">${esc(p.motif || '')}</td></tr>`).join('')}
      </tbody></table><div class="muted small" style="padding:6px 12px">${agents.filter(a => rows.some(([p]) => p.agent === a.id)).map(a => `${esc(gvAgentName(a, false))} : ${fmtNum(rows.filter(([p]) => p.agent === a.id && p.on).reduce((s, [p]) => s + p.duree, 0), 1)} h / ${fmtNum(gvCapacity(a), 1)} h`).join(' · ')}</div></div></div>`).join('') +
    `<div class="row-btns"><button class="btn primary" data-ok>${ic('check', 'sm')} Valider et créer ${sel.filter(p => p.on).length} intervention(s)</button><button class="btn" data-print>${ic('printer', 'sm')} Imprimer les fiches de travail</button><span class="muted small">Survolez une ligne pour voir les conseils et consignes de sécurité.</span></div>`}`;
  host.onchange = e => {
    const k = e.target.dataset.p; if (k) { st[k] = e.target.value; if (st.to < st.from) st.to = st.from; if (dDiff(st.to, st.from) > 31) st.to = addDays(st.from, 31); st.plan = null; renderGvPlan(host); return; }
    if (e.target.dataset.on != null) { st.plan[+e.target.dataset.on].on = e.target.checked; }
  };
  host.onclick = e => {
    const q = e.target.closest('[data-q]')?.dataset.q;
    if (q) { let d = q === 't' ? t : addDays(t, 1); if (q === 'n') while (isWeekend(d) || holidayOf(d)) d = addDays(d, 1); if (q === 'w') { st.from = addDays(startOfWeek(t), 7); st.to = addDays(st.from, 4); } else { st.from = d; st.to = d; } st.plan = null; renderGvPlan(host); return; }
    if (e.target.closest('[data-go]')) { st.plan = gvProposePlan(st.from, st.to, st.agent ? [st.agent] : null); renderGvPlan(host); return; }
    if (e.target.closest('[data-ok]')) { const n = gvCreateFromPlan(st.plan); st.plan = null; toast(plural(n, 'intervention') + ' créée(s) : elles figurent au planning, dans l’agenda et sur les fiches de travail.'); go('espaces-verts', 'planning'); return; }
    if (e.target.closest('[data-print]')) printGvSheets(st.plan.filter(p => p.on));
  };
}
function printGvSheets(plan) {
  const groups = {}; plan.forEach(p => { const k = p.date + '|' + p.agent; (groups[k] = groups[k] || []).push(p); });
  const html = Object.entries(groups).map(([k, rows]) => { const [d, aid] = k.split('|'); const a = DB.get('gv_agents', aid);
    return `<div style="page-break-after:always"><h2 style="margin:0">Fiche de travail du ${esc(fmtLong(d))}</h2><p>Agent : <b>${esc(gvAgentName(a))}</b> — ${esc(SAISONS[+d.slice(5, 7)])} · capacité ${fmtNum(gvCapacity(a), 1)} h</p>
    <table><thead><tr><th>Heure</th><th>Tâche</th><th>Zone</th><th>Durée</th><th>Consignes et sécurité</th><th>Fait</th></tr></thead><tbody>${rows.map(p => `<tr><td>${esc(p.heure)}</td><td><b>${esc(p.label)}</b><br><i>${esc(GV_DOM[p.dom] || '')}</i></td><td>${esc(p.zone)}</td><td>${fmtNum(p.duree, 1)} h</td><td>${esc(p.conseil || '')}<br><b>Sécurité :</b> ${esc(p.sec || '')}</td><td>☐</td></tr>`).join('')}</tbody></table>
    <p style="font-size:9pt">Rappels : signaler immédiatement au poste de garde et au N+1 toute anomalie de sûreté. Port des EPI obligatoire. Observations : ………………………………………………</p></div>`; }).join('');
  printHTML('Fiches de travail — espaces verts', html || '<p>Aucune tâche.</p>');
}

/* ---------- Onglet « Guide saisonnier » ---------- */
function renderGvGuide(host) {
  const st = UI.gvg = UI.gvg || { m: +today().slice(5, 7) };
  const m = st.m; const list = GV_GUIDE.filter(g => g.m.includes(m));
  const freqL = g => gvFreq(g, m)[1];
  host.innerHTML = `<div class="toolbar"><div class="tb-l"><div class="seg">${MOIS_C.map((x, i) => `<button data-m="${i + 1}" class="${i + 1 === m ? 'on' : ''}">${x}</button>`).join('')}</div></div><div class="tb-r"><button class="btn" data-print>${ic('printer', 'sm')} Imprimer le guide</button></div></div>
    <div class="grid g2"><div class="card" style="grid-column:1/-1"><div class="card-h">${ic('leaf')} ${esc(MOIS[m - 1][0].toUpperCase() + MOIS[m - 1].slice(1))} — ${esc(SAISONS[m])} <span class="r muted small">climat océanique dégradé (Centre-Val de Loire)</span></div><div class="card-b"><p style="margin:0">${esc(GV_MONTH_NOTES[m])}</p>
      ${GV_CEREMONIES.filter(([md]) => +md.slice(0, 2) === m).map(([md, l]) => `<p style="margin:6px 0 0"><span class="badge k-violet">${esc(md.slice(3) + '/' + md.slice(0, 2))}</span> ${esc(l)} : mise en valeur de la cour d’honneur les jours précédents.</p>`).join('')}</div></div>
    ${GV_FICHE.map(([dom, lab]) => { const L = list.filter(g => g.dom === dom); if (!L.length && dom !== 'secu') return ''; if (dom === 'secu') return `<div class="card"><div class="card-h">${ic('shield')} ${esc(lab)}</div><div class="card-b small">Chaque tâche du guide précise les équipements de protection et les consignes. Travail isolé : prévenir le poste de garde. Chaleur et froid : horaires adaptés, hydratation, pauses.</div></div>`;
      return `<div class="card"><div class="card-h">${ic(dom === 'auto' ? 'car' : dom === 'loge' ? 'building' : dom === 'mat' ? 'wrench' : dom === 'devis' ? 'file' : dom === 'surv' ? 'eye' : dom === 'manu' ? 'box' : 'leaf')} ${esc(lab)}</div><div class="card-b"><div class="listed">${L.map(g => `<div class="li" style="cursor:default"><i class="bar ${g.p >= 3 ? 'red' : g.p === 2 ? 'orange' : 'blue'}"></i><div class="lt"><div><b>${esc(g.label)}</b></div><div class="s">${esc(freqL(g))} · env. ${fmtNum(g.h, 1)} h · ${esc(g.zone)}${g.j ? ' · de préférence le ' + JOURS[g.j] : ''}</div><div class="s">${esc(g.conseil)}</div><div class="s"><b>Sécurité :</b> ${esc(g.sec)}</div></div></div>`).join('')}</div></div></div>`; }).join('')}
    <div class="card"><div class="card-h">${ic('flag')} Spécificités d’une caserne</div><div class="card-b">${GV_CASERNE.map(([t, x]) => `<p style="margin:0 0 8px"><b>${esc(t)}.</b> ${esc(x)}</p>`).join('')}</div></div>
    <div class="card"><div class="card-h">${ic('book')} Cadre réglementaire (points à vérifier)</div><div class="card-b">${GV_REGLES.map(([t, x]) => `<p style="margin:0 0 8px"><b>${esc(t)}.</b> ${esc(x)}</p>`).join('')}<p class="muted small">Références à confirmer sur Légifrance et auprès du service infrastructure et de la prévention avant toute diffusion.</p></div></div>
    <div class="card" style="grid-column:1/-1"><div class="card-h">${ic('calendar')} Calendrier annuel des travaux</div><div class="card-b" style="overflow:auto"><table class="t static" id="gvyear"><thead><tr><th class="nosort">Travaux</th>${MOIS_C.map((x, i) => `<th class="nosort ${i + 1 === m ? 'k-blue' : ''}" style="text-align:center">${x}</th>`).join('')}</tr></thead><tbody>${GV_GUIDE.map(g => `<tr><td>${esc(g.label)}</td>${M_ALL.map(i => `<td style="text-align:center">${g.m.includes(i) ? `<span title="${esc(gvFreq(g, i)[1])}">${{ quot: '●●●', bihebdo: '●●', hebdo: '●●', quinz: '●', mens: '○', saison: '◆' }[typeof g.f === 'object' ? g.f[i] : g.f] || '○'}</span>` : ''}</td>`).join('')}</tr>`).join('')}</tbody></table>
      <p class="muted small">●●● quotidien · ●● hebdomadaire ou plus · ● tous les 15 jours · ○ mensuel · ◆ une fois dans la période.</p></div></div></div>`;
  host.onclick = e => { const b = e.target.closest('[data-m]'); if (b) { st.m = +b.dataset.m; renderGvGuide(host); } if (e.target.closest('[data-print]')) printHTML('Guide saisonnier des espaces verts — ' + MOIS[m - 1], `<h2>${esc(MOIS[m - 1])} — ${esc(SAISONS[m])}</h2><p>${esc(GV_MONTH_NOTES[m])}</p><table><thead><tr><th>Mission</th><th>Travaux</th><th>Fréquence</th><th>Conseils</th><th>Sécurité</th></tr></thead><tbody>${list.map(g => `<tr><td>${esc(GV_DOM[g.dom])}</td><td>${esc(g.label)}</td><td>${esc(freqL(g))}</td><td>${esc(g.conseil)}</td><td>${esc(g.sec)}</td></tr>`).join('')}</tbody></table><h3>Spécificités d’une caserne</h3>${GV_CASERNE.map(([t, x]) => `<p><b>${esc(t)}.</b> ${esc(x)}</p>`).join('')}<h3>Calendrier annuel</h3>${$('#gvyear', host).outerHTML}`); };
}

/* ---------- Migrations de données (mise à jour du logiciel) ---------- */
function runMigrations() {
  const M = S.meta.migr = Array.isArray(S.meta.migr) ? S.meta.migr : [];
  if (!M.includes('gv2')) {
    for (const a of DB.all('gv_agents')) if (!a.nom && a.libelle) { a.nom = String(a.libelle).toUpperCase(); a.prenom = a.prenom || ''; if (!a.heuresJour) a.heuresJour = 7; }
    const L = S.settings.lists;
    for (const k of ['gvNatures', 'zonesGV', 'gradesGV']) for (const v of DEFAULT_LISTS[k] || []) if (Array.isArray(L[k]) && !L[k].includes(v)) L[k].push(v);
    M.push('gv2');
  }
  if (!M.includes('odt1')) { const P = S.settings.profile; if (P.ville === undefined) P.ville = 'Orléans'; M.push('odt1'); }
}
