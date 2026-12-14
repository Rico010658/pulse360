/* ==========================================================================
   Module 21 : management de l'équipe des espaces verts.
   Fiches agents limitées aux informations professionnelles nécessaires.
   ========================================================================== */
const agentRef = { t: 'ref', ref: 'gv_agents', refFilter: r => r.actif !== false };
DEFS.gv_agents = {
  label: 'Agent (espaces verts)', plural: 'Agents espaces verts', page: 'espaces-verts', titleKey: 'nom', category: 'Espaces verts', newLabel: 'Nouvel agent', agSrc: 'gv',
  formNotice: "Identité et informations professionnelles uniquement (grade, nom, prénom, fonction, temps de travail, compétences, habilitations). Aucune donnée médicale ni personnelle étrangère au service.",
  title: r => gvAgentName(r),
  kindOf: r => r.actif === false ? 'archived' : 'progress',
  fields: [
    { k: 'grade', l: 'Grade / corps', ph: 'Ex. : adjoint technique principal', list2: 'gradesGV' },
    { k: 'nom', l: 'Nom', req: true, max: 80 },
    { k: 'prenom', l: 'Prénom', req: true, max: 80 },
    { k: 'matricule', l: 'Identifiant interne', ph: 'Généré si vide (EV-01…)', hint: 'Sert aux exports et aux documents pseudonymisés.' },
    { k: 'fonction', l: 'Fonction', def: 'Agent des espaces verts' },
    { k: 'quotite', l: 'Temps de travail', t: 'select', opts: ['100 %', '90 %', '80 %', '50 %'], def: '100 %' },
    { k: 'heuresJour', l: 'Heures de travail par jour (à 100 %)', t: 'number', min: 1, max: 12, step: 0.5, def: 7, hint: 'Base de calcul du plan de travail quotidien.' },
    { k: 'heureDebut', l: 'Heure de prise de service', t: 'time', def: '08:00' },
    { k: 'competences', l: 'Compétences', w: 'full' },
    { k: 'habilitations', l: 'Habilitations / autorisations de conduite d’engins', w: 'full' },
    { k: 'prochainEntretien', l: 'Prochain entretien périodique', t: 'date' },
    { k: 'actif', l: 'Agent en poste', t: 'bool', def: true },
    { k: 'observations', l: 'Observations professionnelles', t: 'textarea' },
    { k: 'libelle', l: 'Ancien libellé', hidden: true },
  ],
  cols: ['grade', 'nom', 'prenom', 'fonction', 'quotite', 'prochainEntretien', 'actif'],
  sort: 'nom', sortDir: 1, uniq: ['matricule'], due: ['prochainEntretien'],
  beforeSave(r) {
    r.nom = String(r.nom || '').trim().toUpperCase();
    if (!r.matricule) { let n = DB.all('gv_agents').length + 1; const used = new Set(DB.all('gv_agents').filter(o => o.id !== r.id).map(o => o.matricule)); while (used.has('EV-' + pad(n))) n++; r.matricule = 'EV-' + pad(n); }
  },
  validate(r) { return { errors: r.matricule && DB.all('gv_agents').some(o => o.id !== r.id && o.matricule === r.matricule) ? ['Identifiant interne déjà utilisé.'] : [] }; },
  dates: r => r.prochainEntretien && r.actif !== false ? [{ date: r.prochainEntretien, label: 'Entretien périodique : ' + gvAgentName(r), alert: true }] : [],
  actions: [
    { label: 'Plan de travail de l’agent', icon: 'calendar', primary: true, run: r => { UI.gvplan = Object.assign(UI.gvplan || {}, { agent: r.id }); go('espaces-verts', 'plan'); } },
    { label: 'Programmer un entretien', icon: 'calendar', run: r => openForm('gv_entretiens', null, { agent: r.id, datePrevue: r.prochainEntretien || addDays(today(), 14) }) },
  ],
};
/** « Grade Prénom NOM » ; repli sur l'ancien libellé ou l'identifiant. */
function gvAgentName(r, withGrade = true) {
  if (!r) return '';
  const id = [r.prenom, r.nom].filter(Boolean).join(' ');
  return (id ? (withGrade && r.grade ? r.grade + ' ' : '') + id : (r.libelle || r.matricule || 'Agent'));
}
/** Capacité journalière en heures (quotité appliquée). */
function gvCapacity(a) { return Math.round((+a.heuresJour || 7) * (parseInt(a.quotite || '100', 10) / 100) * 2) / 2; }
DEFS.gv_interventions = {
  label: 'Intervention', plural: 'Interventions espaces verts', page: 'espaces-verts', titleKey: 'zone', category: 'Espaces verts', newLabel: 'Nouvelle intervention', agSrc: 'gv',
  title: r => (r.nature || 'Intervention') + ' — ' + (r.zone || '') + (r.date ? ' (' + fmtD(r.date) + ')' : ''),
  statuses: [['Planifiée', 'todo'], ['En cours', 'progress'], ['Réalisée', 'done'], ['Reportée', 'waiting'], ['Annulée', 'cancel']],
  fields: [
    { k: 'date', l: 'Date', t: 'date', req: true, def: () => today() },
    { k: 'heure', l: 'Heure de début', t: 'time' },
    { k: 'agent', l: 'Agent', ...agentRef, req: true },
    { k: 'nature', l: 'Nature des travaux', t: 'select', list: 'gvNatures', req: true },
    { k: 'zone', l: 'Zone / lieu', t: 'select', list: 'zonesGV', req: true },
    { k: 'duree', l: 'Durée prévue (heures)', t: 'number', min: 0, max: 24, step: 0.5 },
    { k: 'statut', l: 'Statut', t: 'status', req: true },
    { k: 'equipement', l: 'Équipement utilisé', t: 'ref', ref: 'gv_equipements' },
    { k: 'description', l: 'Consignes / description', t: 'textarea', rows: 2 },
    { k: 'travauxRealises', l: 'Travaux réalisés (compte rendu)', t: 'textarea', rows: 2 },
    { k: 'dureeReelle', l: 'Durée réelle (heures)', t: 'number', min: 0, max: 24, step: 0.5 },
    { k: 'anomalie', l: 'Anomalie constatée', t: 'textarea', rows: 2, hint: 'Une anomalie saisie ici crée automatiquement une fiche dans « Anomalies ».' },
    { k: 'modele', l: 'Modèle', hidden: true },
    { k: 'guide', l: 'Activité du guide saisonnier', hidden: true },
  ],
  cols: ['date', 'heure', 'agent', 'nature', 'zone', 'duree', 'statut'],
  filters: ['statut', 'agent', 'nature', 'zone'], dateKey: 'date', sort: 'date', due: ['date'],
  validate(r) {
    const w = [];
    const abs = DB.all('gv_absences').find(a => a.agent === r.agent && a.debut <= r.date && a.fin >= r.date);
    if (abs && !isDone('gv_interventions', r)) w.push(`L'agent est absent ce jour (${abs.type || 'absence'} du ${fmtD(abs.debut)} au ${fmtD(abs.fin)}).`);
    if (r.equipement) { const e = DB.get('gv_equipements', r.equipement); if (e && ['En panne', 'Réformé'].includes(e.etat)) w.push(`L'équipement « ${e.designation} » est signalé « ${e.etat} ».`); }
    return { warnings: w };
  },
  beforeSave(r) { if (statusKind('gv_interventions', r.statut) === 'done' && !r.dureeReelle && r.duree) r.dureeReelle = r.duree; },
  afterSave(r, old) {
    if (r.anomalie && (!old || old.anomalie !== r.anomalie) && !DB.all('gv_anomalies').some(a => a.intervention === r.id && a.description === r.anomalie)) {
      DB.insert('gv_anomalies', { date: r.date, zone: r.zone, description: r.anomalie, gravite: 'Moyenne', signalePar: gvAgentName(DB.get('gv_agents', r.agent)), statut: 'Ouverte', intervention: r.id }, { auto: true });
      toast('Anomalie reportée automatiquement dans le registre des anomalies.', 'info');
    }
  },
  dates: r => [{ date: r.date, time: r.heure, label: (r.nature || 'Intervention') + ' — ' + (r.zone || '') + ' (' + (DB.title('gv_agents', r.agent) || '?') + ')', alert: true, soon: 0 }],
  checks(r) { const o = []; if (statusKind('gv_interventions', r.statut) === 'done' && !r.travauxRealises) o.push('Intervention réalisée sans compte rendu des travaux'); return o; },
  actions: [
    { label: 'Marquer réalisée', icon: 'check', primary: true, show: r => !isDone('gv_interventions', r), run: async r => { const v = await formDlg('Intervention réalisée', [{ k: 'travauxRealises', l: 'Travaux réalisés', t: 'textarea', req: true }, { k: 'dureeReelle', l: 'Durée réelle (h)', t: 'number', min: 0 }, { k: 'anomalie', l: 'Anomalie constatée (facultatif)', t: 'textarea' }], { travauxRealises: r.travauxRealises || r.nature + ' effectué(e) — ' + r.zone, dureeReelle: r.duree, anomalie: r.anomalie }); if (!v) return; DB.update('gv_interventions', Object.assign(clone(r), v, { statut: firstStatus('gv_interventions', 'done') }), { action: 'Réalisation' }); toast('Intervention réalisée.'); rerender(); } },
    { label: "Fiche d'intervention", icon: 'printer', run: r => openDocFor('gv_interventions', r, 'intervention') },
  ],
};
DEFS.gv_absences = {
  label: 'Absence', plural: 'Absences', page: 'espaces-verts', category: 'Espaces verts', newLabel: 'Nouvelle absence', agSrc: 'gv',
  title: r => (DB.title('gv_agents', r.agent) || '?') + ' — ' + (r.type || 'Absence') + ' du ' + fmtD(r.debut) + ' au ' + fmtD(r.fin),
  fields: [
    { k: 'agent', l: 'Agent', ...agentRef, req: true },
    { k: 'type', l: "Type d'absence", t: 'select', list: 'typesAbsence', req: true },
    { k: 'debut', l: 'Du', t: 'date', req: true }, { k: 'fin', l: 'Au', t: 'date', req: true },
    { k: 'observations', l: 'Observations', t: 'textarea', rows: 2, hint: "Aucun motif médical ou personnel : seule la période d'indisponibilité est utile au planning." },
  ],
  cols: ['agent', 'type', 'debut', 'fin', 'observations'], filters: ['agent', 'type'], dateKey: 'debut', sort: 'debut',
  ranges: [['debut', 'fin']],
  validate(r) { const o = overlapping('gv_absences', r, x => x.agent, x => [stamp(x.debut, '', 0), stamp(x.fin, '', 1440)]); return { errors: o.length ? [`Chevauchement avec une absence déjà saisie (${fmtD(o[0].debut)} → ${fmtD(o[0].fin)}).`] : [] }; },
  dates: r => [{ date: r.debut, endDate: r.fin, label: 'Absence : ' + (DB.title('gv_agents', r.agent) || '?') }],
};
CONFLICT_RULES.push(() => DB.all('gv_interventions').filter(i => !isDone('gv_interventions', i)).flatMap(i => {
  const a = DB.all('gv_absences').find(x => x.agent === i.agent && x.debut <= i.date && x.fin >= i.date);
  return a ? [{ title: `Agent absent le ${fmtD(i.date)}`, detail: `${DB.title('gv_agents', i.agent)} est en ${a.type || 'absence'} mais affecté(e) à « ${i.nature} — ${i.zone} »`, date: i.date, col: 'gv_interventions', id: i.id }] : [];
}));
DEFS.gv_entretiens = {
  label: 'Entretien périodique', plural: 'Entretiens périodiques', page: 'espaces-verts', category: 'Management', newLabel: 'Programmer un entretien', agSrc: 'gv',
  title: r => (r.type || 'Entretien') + ' — ' + (DB.title('gv_agents', r.agent) || '?'),
  statuses: [['Programmé', 'todo'], ['Réalisé', 'done'], ['Reporté', 'waiting'], ['Annulé', 'cancel']],
  fields: [
    { k: 'agent', l: 'Agent', ...agentRef, req: true },
    { k: 'type', l: "Type d'entretien", t: 'select', opts: ['Entretien annuel', 'Entretien professionnel', "Point d'étape", 'Entretien de fin de période'], req: true },
    { k: 'datePrevue', l: 'Date prévue', t: 'date', req: true }, { k: 'heure', l: 'Heure', t: 'time' },
    { k: 'dateRealisee', l: 'Date de réalisation', t: 'date' },
    { k: 'statut', l: 'Statut', t: 'status', req: true },
    { k: 'observations', l: 'Points à aborder / suites', t: 'textarea' },
  ],
  cols: ['agent', 'type', 'datePrevue', 'dateRealisee', 'statut'], filters: ['statut', 'agent'], dateKey: 'datePrevue', sort: 'datePrevue', due: ['datePrevue'],
  beforeSave(r) { if (r.dateRealisee && statusKind('gv_entretiens', r.statut) === 'todo') r.statut = firstStatus('gv_entretiens', 'done'); },
  afterSave(r) { if (isDone('gv_entretiens', r)) { const a = DB.get('gv_agents', r.agent); if (a && a.prochainEntretien && a.prochainEntretien <= (r.dateRealisee || r.datePrevue)) DB.patch('gv_agents', a.id, { prochainEntretien: '' }, { action: 'Mise à jour automatique' }); } },
  dates: r => [{ date: r.datePrevue, time: r.heure, label: (r.type || 'Entretien') + ' : ' + (DB.title('gv_agents', r.agent) || '?'), alert: true, kind: r.heure ? 'meeting' : '' }],
  autoTasks: r => isDone('gv_entretiens', r) ? [] : [{ key: 'prep', titre: 'Préparer ' + (r.type || "l'entretien").toLowerCase() + ' — ' + DB.title('gv_agents', r.agent), echeance: addDays(r.datePrevue, -2), categorie: 'Management', responsable: 'Adjointe au chef de section' }],
};
DEFS.gv_anomalies = {
  label: 'Anomalie (espaces verts)', plural: 'Anomalies espaces verts', page: 'espaces-verts', titleKey: 'description', category: 'Espaces verts', newLabel: 'Signaler une anomalie', agSrc: 'gv',
  title: r => short(r.description || 'Anomalie', 70) + (r.zone ? ' — ' + r.zone : ''),
  statuses: [['Ouverte', 'todo'], ['En traitement', 'progress'], ['En attente de validation', 'validation'], ['Résolue', 'done']],
  fields: [
    { k: 'date', l: 'Date de constat', t: 'date', req: true, def: () => today() },
    { k: 'zone', l: 'Zone', t: 'select', list: 'zonesGV', req: true },
    { k: 'gravite', l: 'Gravité', t: 'select', opts: ['Faible', 'Moyenne', 'Élevée'], req: true, def: 'Moyenne' },
    { k: 'statut', l: 'Statut', t: 'status', req: true },
    { k: 'description', l: 'Description', t: 'textarea', req: true },
    { k: 'signalePar', l: 'Signalée par' },
    { k: 'echeance', l: 'Résolution attendue pour le', t: 'date' },
    { k: 'actions', l: 'Actions engagées', t: 'textarea', rows: 2 },
    { k: 'dateResolution', l: 'Date de résolution', t: 'date' },
    { k: 'intervention', l: 'Intervention d’origine', t: 'ref', ref: 'gv_interventions', hidden: true },
  ],
  cols: ['date', 'zone', 'description', 'gravite', 'echeance', 'statut'], filters: ['statut', 'gravite', 'zone'], dateKey: 'date', sort: 'date', due: ['echeance'],
  ranges: [['date', 'dateResolution', 'La résolution ne peut précéder le constat']],
  beforeSave(r) { if (statusKind('gv_anomalies', r.statut) === 'done' && !r.dateResolution) r.dateResolution = today(); },
  dates: r => r.echeance ? [{ date: r.echeance, label: 'Anomalie à résoudre : ' + short(r.description, 50), alert: true }] : [],
  autoTasks: r => !isDone('gv_anomalies', r) && r.gravite === 'Élevée' ? [{ key: 'traiter', titre: 'Traiter l’anomalie (gravité élevée) : ' + short(r.description, 60), echeance: r.echeance || addDays(r.date, 7), priorite: 'Haute', categorie: 'Espaces verts' }] : [],
  incomplete: r => r.gravite === 'Élevée' && !r.echeance ? ['échéance de résolution'] : [],
};
DEFS.gv_equipements = {
  label: 'Équipement (espaces verts)', plural: 'Équipements espaces verts', page: 'espaces-verts', titleKey: 'designation', category: 'Espaces verts', newLabel: 'Nouvel équipement', agSrc: 'gv',
  title: r => (r.reference ? r.reference + ' — ' : '') + (r.designation || ''),
  kindOf: r => r.etat === 'Réformé' ? 'archived' : r.etat === 'En panne' ? 'waiting' : 'progress',
  fields: [
    { k: 'reference', l: 'Référence', req: true }, { k: 'designation', l: 'Désignation', req: true },
    { k: 'type', l: 'Type', t: 'select', opts: ['Tondeuse', 'Débroussailleuse', 'Taille-haie', 'Souffleur', 'Tracteur', 'Outillage manuel', 'Équipement de protection', 'Autre'] },
    { k: 'etat', l: 'État', t: 'select', opts: ['Bon', 'À surveiller', 'En panne', 'Réformé'], req: true, def: 'Bon' },
    { k: 'affecteA', l: 'Affecté à', t: 'ref', ref: 'gv_agents' },
    { k: 'prochaineVerif', l: 'Prochaine vérification / révision', t: 'date' },
    { k: 'observations', l: 'Observations', t: 'textarea', rows: 2 },
  ],
  cols: ['reference', 'designation', 'type', 'etat', 'affecteA', 'prochaineVerif'], filters: ['etat', 'type'], sort: 'reference', sortDir: 1, due: ['prochaineVerif'],
  dates: r => r.prochaineVerif && r.etat !== 'Réformé' ? [{ date: r.prochaineVerif, label: 'Vérification équipement : ' + r.designation, alert: true }] : [],
  alerts: r => r.etat === 'En panne' ? [{ type: 'incoherence', sev: 'orange', title: 'Équipement en panne : ' + r.designation, date: (r.updatedAt || '').slice(0, 10), detail: 'Prévoir réparation ou remplacement' }] : [],
};
DEFS.gv_fournitures = {
  label: 'Besoin en fournitures', plural: 'Besoins en fournitures', page: 'espaces-verts', titleKey: 'designation', category: 'Logistique', newLabel: 'Nouveau besoin', agSrc: 'gv',
  title: r => (r.designation || '') + (r.quantite ? ' × ' + r.quantite + ' ' + (r.unite || '') : ''),
  statuses: [['À commander', 'todo'], ['Demande en validation', 'validation'], ['Commandé', 'waiting'], ['Reçu', 'done'], ['Annulé', 'cancel']],
  fields: [
    { k: 'designation', l: 'Désignation', req: true }, { k: 'quantite', l: 'Quantité', t: 'number', min: 0, req: true },
    { k: 'unite', l: 'Unité', t: 'select', opts: ['unité(s)', 'kg', 'litre(s)', 'sac(s)', 'm', 'lot(s)'], def: 'unité(s)' },
    { k: 'urgence', l: 'Priorité', t: 'select', list: 'priorites', def: 'Normale' },
    { k: 'dateBesoin', l: 'Besoin pour le', t: 'date' }, { k: 'statut', l: 'Statut', t: 'status', req: true },
    { k: 'refCommande', l: 'Référence de commande' }, { k: 'dateReception', l: 'Date de réception', t: 'date' },
    { k: 'observations', l: 'Observations', t: 'textarea', rows: 2 },
  ],
  cols: ['designation', 'quantite', 'unite', 'urgence', 'dateBesoin', 'statut', 'refCommande'], filters: ['statut', 'urgence'], dateKey: 'dateBesoin', sort: 'dateBesoin', due: ['dateBesoin'],
  beforeSave(r) { if (statusKind('gv_fournitures', r.statut) === 'done' && !r.dateReception) r.dateReception = today(); },
  dates: r => r.dateBesoin ? [{ date: r.dateBesoin, label: 'Fournitures : ' + r.designation, alert: true }] : [],
};
DEFS.gv_modeles = {
  label: "Modèle d'intervention récurrente", plural: 'Interventions récurrentes', page: 'espaces-verts', titleKey: 'titre', category: 'Espaces verts', newLabel: 'Nouveau modèle', agSrc: 'gv',
  title: r => r.titre || r.nature || 'Modèle',
  kindOf: r => r.actif === false ? 'archived' : 'progress',
  fields: [
    { k: 'titre', l: 'Intitulé', req: true }, { k: 'nature', l: 'Nature', t: 'select', list: 'gvNatures', req: true },
    { k: 'zone', l: 'Zone', t: 'select', list: 'zonesGV', req: true }, { k: 'agent', l: 'Agent', ...agentRef },
    { k: 'recurrence', l: 'Récurrence', t: 'recurrence', req: true, def: 'hebdomadaire' },
    { k: 'debut', l: 'Première occurrence', t: 'date', req: true, def: () => today() }, { k: 'fin', l: 'Fin (facultatif)', t: 'date' },
    { k: 'heure', l: 'Heure', t: 'time' }, { k: 'duree', l: 'Durée (h)', t: 'number', min: 0, step: 0.5 },
    { k: 'actif', l: 'Modèle actif', t: 'bool', def: true }, { k: 'description', l: 'Consignes', t: 'textarea', rows: 2 },
  ],
  cols: ['titre', 'nature', 'zone', 'agent', 'recurrence', 'debut', 'fin', 'actif'], sort: 'titre', sortDir: 1,
  ranges: [['debut', 'fin']],
  validate: r => ({ errors: r.recurrence ? [] : ['Choisissez une récurrence.'] }),
  dates: r => r.actif === false || !r.recurrence ? [] : [{ date: r.debut, rec: r.recurrence, until: r.fin, time: r.heure, virtual: true, label: '↻ ' + (r.titre || r.nature) + ' — ' + r.zone, skip: occ => DB.all('gv_interventions').some(i => i.modele === r.id && i.date === occ) }],
  actions: [{ label: 'Générer les interventions (30 j)', icon: 'refresh', primary: true, show: r => r.actif !== false, run: r => { const n = generateFromModels(30, [r]); toast(plural(n, 'intervention') + ' générée(s).'); rerender(); } }],
};
/** Crée les interventions réelles à partir des modèles récurrents (sans doublon). */
function generateFromModels(days, models) {
  const from = today(), to = addDays(from, days); let n = 0;
  for (const m of models || DB.all('gv_modeles').filter(x => x.actif !== false)) {
    for (const d of occurrences(m.debut, m.recurrence, from, to, m.fin)) {
      if (DB.all('gv_interventions').some(i => i.modele === m.id && i.date === d)) continue;
      DB.insert('gv_interventions', { date: d, heure: m.heure || '', agent: m.agent || '', nature: m.nature, zone: m.zone, duree: m.duree || '', statut: firstStatus('gv_interventions', 'todo'), description: m.description || '', modele: m.id }, { auto: true }); n++;
    }
  }
  return n;
}

/* ---------- Planning hebdomadaire ---------- */
function renderGvPlanning(host) {
  UI.gvw = UI.gvw || startOfWeek(today());
  const days = rangeDays(UI.gvw, addDays(UI.gvw, 6));
  const agents = DB.all('gv_agents').filter(a => a.actif !== false).sort((a, b) => gvAgentName(a, false).localeCompare(gvAgentName(b, false)));
  const its = agendaItems(days[0], days[6]).filter(i => i.col === 'gv_interventions' || i.col === 'gv_modeles');
  const agentOf = i => (DB.get(i.col, i.id) || {}).agent || '';
  const cell = (a, d) => {
    const abs = DB.all('gv_absences').find(x => x.agent === a.id && x.debut <= d && x.fin >= d);
    const list = its.filter(i => i.date === d && agentOf(i) === a.id);
    return `<td class="slot ${isWeekend(d) ? 'we' : ''}" data-ag="${esc(a.id)}" data-d="${d}">${abs ? `<span class="chip k-grey" title="${esc(abs.type)}">Absent·e</span>` : ''}${list.map(i => { const r = DB.get(i.col, i.id); const k = i.col === 'gv_modeles' ? 'k-todo' : 'k-' + statusKind('gv_interventions', r.statut); return `<span class="chip ${k} ${i.virtual ? 'ev virtual' : ''}" data-col="${i.col}" data-id="${esc(i.id)}" title="${esc(i.title)}">${esc((i.time ? i.time + ' ' : '') + (r.nature || r.titre) + ' · ' + r.zone)}</span>`; }).join('')}</td>`;
  };
  const unassigned = its.filter(i => !agentOf(i));
  host.innerHTML = `<div class="cal-h no-print"><button class="btn" data-w="-7">${ic('left', 'sm')}</button><button class="btn" data-w="0">Cette semaine</button><button class="btn" data-w="7">${ic('right', 'sm')}</button><h2>Semaine ${weekNum(UI.gvw)} — ${fmtD(days[0])} au ${fmtD(days[6])}</h2>
    <span style="margin-left:auto;display:flex;gap:6px"><button class="btn" data-gen>${ic('refresh', 'sm')} Générer depuis les modèles (30 j)</button><button class="btn" data-print>${ic('printer', 'sm')} Imprimer</button></span></div>
    <p class="muted small no-print">Cliquez sur une case vide pour planifier une intervention ; les occurrences en italique proviennent des modèles récurrents (non encore générées).</p>
    ${agents.length ? `<div class="tbl-wrap"><table class="pg" id="gvpg"><thead><tr><th>Agent</th>${days.map(d => `<th class="${d === today() ? 'k-blue' : ''}">${JOURS[pd(d).getDay()].slice(0, 3)}. ${fmtD(d).slice(0, 5)}</th>`).join('')}</tr></thead><tbody>${agents.map(a => `<tr><th>${esc(gvAgentName(a, false))}<br><span class="muted small">${esc(a.grade || a.fonction || '')}</span></th>${days.map(d => cell(a, d)).join('')}</tr>`).join('')}</tbody></table></div>` : '<div class="empty">Créez d’abord les fiches agents (onglet « Agents »).</div>'}
    ${unassigned.length ? `<div class="notice warn" style="margin-top:10px">${ic('alert')}<div>${plural(unassigned.length, 'intervention')} sans agent affecté cette semaine : ${unassigned.map(i => esc(fmtD(i.date) + ' ' + i.title)).join(' ; ')}</div></div>` : ''}`;
  $$('[data-w]', host).forEach(b => b.onclick = () => { UI.gvw = b.dataset.w === '0' ? startOfWeek(today()) : addDays(UI.gvw, +b.dataset.w); renderGvPlanning(host); });
  $('[data-gen]', host).onclick = () => { const n = generateFromModels(30); toast(n ? plural(n, 'intervention') + ' générée(s) à partir des modèles.' : 'Aucune nouvelle intervention à générer.', n ? 'ok' : 'info'); renderGvPlanning(host); };
  $('[data-print]', host).onclick = () => { const t = $('#gvpg', host); printHTML('Planning espaces verts — semaine ' + weekNum(UI.gvw), t ? t.outerHTML : '<p>Aucun agent.</p>'); };
  host.onclick = e => {
    const ch = e.target.closest('[data-col][data-id]'); if (ch) { e.stopPropagation(); openRec(ch.dataset.col, ch.dataset.id); return; }
    const td = e.target.closest('td.slot'); if (td) openForm('gv_interventions', null, { agent: td.dataset.ag, date: td.dataset.d });
  };
}

/* ---------- Bilan d'activité ---------- */
function gvBilanData(from, to) {
  const ints = DB.all('gv_interventions').filter(i => i.date >= from && i.date <= to);
  const done = ints.filter(i => isDone('gv_interventions', i) && statusKind('gv_interventions', i.statut) === 'done');
  const byAgent = {}, byNature = {};
  for (const i of ints) {
    const a = DB.title('gv_agents', i.agent) || 'Non affecté'; byAgent[a] = byAgent[a] || { prevues: 0, realisees: 0, heures: 0 };
    byAgent[a].prevues++; if (done.includes(i)) { byAgent[a].realisees++; byAgent[a].heures += +(i.dureeReelle || i.duree || 0); }
    byNature[i.nature || '—'] = (byNature[i.nature || '—'] || 0) + 1;
  }
  const anos = DB.all('gv_anomalies').filter(a => a.date >= from && a.date <= to);
  const abs = DB.all('gv_absences').filter(a => a.debut <= to && a.fin >= from);
  const fourn = DB.all('gv_fournitures').filter(f => !isDone('gv_fournitures', f));
  return { ints, done, byAgent, byNature, anos, abs, fourn, heures: done.reduce((s, i) => s + +(i.dureeReelle || i.duree || 0), 0) };
}
function gvBilanText(from, to) {
  const b = gvBilanData(from, to);
  const L = [`BILAN D'ACTIVITÉ — ÉQUIPE DES ESPACES VERTS`, `Période du ${fmtD(from)} au ${fmtD(to)}`, '',
    `1. Synthèse`, `- Interventions programmées : ${b.ints.length}`, `- Interventions réalisées : ${b.done.length} (${b.ints.length ? Math.round(b.done.length / b.ints.length * 100) : 0} %)`, `- Volume horaire réalisé : ${fmtNum(b.heures, 1)} h`, `- Anomalies signalées : ${b.anos.length} (dont ${b.anos.filter(a => !isDone('gv_anomalies', a)).length} non résolue(s))`, '',
    `2. Répartition par agent`, ...Object.entries(b.byAgent).map(([a, v]) => `- ${a} : ${v.realisees}/${v.prevues} réalisée(s), ${fmtNum(v.heures, 1)} h`), '',
    `3. Nature des travaux`, ...Object.entries(b.byNature).sort((x, y) => y[1] - x[1]).map(([n, c]) => `- ${n} : ${c}`), '',
    `4. Anomalies`, ...(b.anos.length ? b.anos.map(a => `- ${fmtD(a.date)} — ${a.zone} : ${a.description} [${a.statut}]`) : ['- Néant']), '',
    `5. Absences sur la période`, ...(b.abs.length ? b.abs.map(a => `- ${DB.title('gv_agents', a.agent)} : ${a.type} du ${fmtD(a.debut)} au ${fmtD(a.fin)}`) : ['- Néant']), '',
    `6. Besoins en fournitures en cours`, ...(b.fourn.length ? b.fourn.map(f => `- ${f.designation} × ${f.quantite || '?'} ${f.unite || ''} [${f.statut}]`) : ['- Néant'])];
  return L.join('\n');
}
function renderGvBilan(host) {
  UI.gvb = UI.gvb || { from: startOfMonth(today()), to: endOfMonth(today()) };
  const b = gvBilanData(UI.gvb.from, UI.gvb.to);
  host.innerHTML = `<div class="toolbar"><div class="tb-l"><span class="per">Période du <input type="date" data-b="from" value="${UI.gvb.from}"> au <input type="date" data-b="to" value="${UI.gvb.to}"></span>
    <button class="btn sm" data-p="w">Semaine en cours</button><button class="btn sm" data-p="m">Mois en cours</button><button class="btn sm" data-p="pm">Mois précédent</button></div>
    <div class="tb-r"><button class="btn" data-copy>${ic('copy', 'sm')} Copier le bilan</button><button class="btn" data-doc>${ic('file', 'sm')} Ouvrir dans la rédaction</button><button class="btn primary" data-print>${ic('printer', 'sm')} Imprimer</button></div></div>
    <div class="grid g4" style="margin-bottom:14px">
      <div class="card kpi"><div class="l">Interventions programmées</div><div class="v">${b.ints.length}</div></div>
      <div class="card kpi"><div class="l">Réalisées</div><div class="v">${b.done.length}</div><div class="l">${b.ints.length ? Math.round(b.done.length / b.ints.length * 100) : 0} % de réalisation</div></div>
      <div class="card kpi"><div class="l">Heures réalisées</div><div class="v">${fmtNum(b.heures, 1)}</div></div>
      <div class="card kpi"><div class="l">Anomalies signalées</div><div class="v">${b.anos.length}</div></div></div>
    <div class="card"><div class="card-h">${ic('file')} Bilan rédigé (modifiable avant copie ou impression)</div><div class="card-b"><textarea class="doc-area" data-txt rows="22">${esc(gvBilanText(UI.gvb.from, UI.gvb.to))}</textarea></div></div>`;
  host.onchange = e => { if (e.target.dataset.b) { UI.gvb[e.target.dataset.b] = e.target.value; if (UI.gvb.to >= UI.gvb.from) renderGvBilan(host); } };
  $$('[data-p]', host).forEach(x => x.onclick = () => { const t = today(); UI.gvb = x.dataset.p === 'w' ? { from: startOfWeek(t), to: addDays(startOfWeek(t), 6) } : x.dataset.p === 'm' ? { from: startOfMonth(t), to: endOfMonth(t) } : { from: startOfMonth(addMonths(startOfMonth(t), -1)), to: endOfMonth(addMonths(startOfMonth(t), -1)) }; renderGvBilan(host); });
  const txt = () => $('[data-txt]', host).value;
  $('[data-copy]', host).onclick = () => copyText(txt()).then(ok => toast(ok ? 'Bilan copié dans le presse-papiers.' : 'Copie impossible : sélectionnez le texte manuellement.', ok ? 'ok' : 'warn'));
  $('[data-print]', host).onclick = () => printHTML("Bilan d'activité espaces verts", `<pre>${esc(txt())}</pre>`, { draft: true });
  $('[data-doc]', host).onclick = () => { if (typeof openDocGenerator === 'function') openDocGenerator({ text: txt(), title: "Bilan d'activité espaces verts" }); };
}

registerPage({
  id: 'espaces-verts', label: 'Espaces verts', icon: 'leaf', group: 'Missions', order: 12,
  count: () => cached('cnt.gv', () => allAlerts().filter(a => a.col && a.col.startsWith('gv_') && (a.type === 'late' || a.type === 'conflict')).length),
  kpi: () => { const t = today(); return { v: DB.all('gv_interventions').filter(i => i.date >= startOfWeek(t) && i.date <= addDays(startOfWeek(t), 6)).length, l: 'interventions cette semaine' }; },
  tabs: [
    { id: 'plan', label: 'Plan de travail du jour', icon: 'spark', render: renderGvPlan },
    { id: 'planning', label: 'Planning', icon: 'calendar', render: renderGvPlanning },
    { id: 'interventions', label: 'Interventions', icon: 'wrench', col: 'gv_interventions', opts: { extraBtns: [{ label: 'Générer depuis les modèles', icon: 'refresh', run: () => { const n = generateFromModels(30); toast(plural(n, 'intervention') + ' générée(s).', n ? 'ok' : 'info'); rerender(); } }] } },
    { id: 'agents', label: 'Agents', icon: 'users', col: 'gv_agents' },
    { id: 'absences', label: 'Absences', col: 'gv_absences' },
    { id: 'entretiens', label: 'Entretiens', col: 'gv_entretiens' },
    { id: 'anomalies', label: 'Anomalies', icon: 'alert', col: 'gv_anomalies', count: () => DB.all('gv_anomalies').filter(a => !isDone('gv_anomalies', a)).length },
    { id: 'equipements', label: 'Équipements', col: 'gv_equipements' },
    { id: 'fournitures', label: 'Fournitures', col: 'gv_fournitures' },
    { id: 'modeles', label: 'Interventions récurrentes', icon: 'repeat', col: 'gv_modeles', notice: "Les modèles apparaissent automatiquement dans l'agenda et le planning (en italique). « Générer » crée les interventions réelles pour les 30 prochains jours, sans doublon." },
    { id: 'guide', label: 'Guide saisonnier', icon: 'book', render: renderGvGuide },
    { id: 'bilan', label: "Bilan d'activité", icon: 'chart', render: renderGvBilan },
  ],
});
