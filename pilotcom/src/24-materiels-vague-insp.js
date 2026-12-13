/* ==========================================================================
   Module 24 : matériels de l'état-major (inventaire, stocks, mouvements),
   vaguemestre (colis et plis suivis), inspections et contrôles.
   ========================================================================== */
DEFS.materiels = {
  label: 'Matériel', plural: "Matériels de l'état-major", page: 'materiels', titleKey: 'designation', category: 'Matériel', newLabel: 'Nouveau matériel', agSrc: 'ech',
  title: r => (r.reference ? r.reference + ' — ' : '') + (r.designation || ''),
  kindOf: r => r.etat === 'Réformé' ? 'archived' : 'progress',
  fields: [
    { k: 'reference', l: 'Référence', req: true }, { k: 'designation', l: 'Désignation', req: true },
    { k: 'categorie', l: 'Catégorie', t: 'select', list: 'catMateriel' }, { k: 'numInventaire', l: "N° d'inventaire" },
    { k: 'quantite', l: 'Quantité en stock', t: 'number', min: 0, def: 1, hint: 'Mise à jour automatiquement par les mouvements.' },
    { k: 'seuil', l: "Seuil d'alerte", t: 'number', min: 0, hint: 'Alerte lorsque la quantité est inférieure ou égale au seuil.' },
    { k: 'service', l: 'Service attributaire', t: 'select', list: 'services' },
    { k: 'dateAttribution', l: "Date d'attribution", t: 'date' }, { k: 'dateRestitution', l: 'Restitution prévue le', t: 'date' },
    { k: 'etat', l: 'État', t: 'select', opts: ['Neuf', 'Bon', 'Usagé', 'En réparation', 'Hors service', 'Réformé'], def: 'Bon', req: true },
    { k: 'maintenance', l: 'Prochaine maintenance', t: 'date' }, { k: 'localisation', l: 'Localisation' },
    { k: 'observations', l: 'Observations / réparations', t: 'textarea', rows: 2 },
  ],
  virtual: { stock: { k: 'quantite', l: 'Stock', cell: r => { const low = r.seuil !== '' && r.seuil != null && +r.quantite <= +r.seuil; return `<b class="${low ? 'due-late' : ''}">${esc(r.quantite ?? 0)}</b>${r.seuil !== '' && r.seuil != null ? ` <span class="muted small">/ seuil ${esc(r.seuil)}</span>` : ''}`; }, text: r => String(r.quantite ?? '') } },
  cols: ['reference', 'designation', 'categorie', 'numInventaire', 'stock', 'service', 'dateRestitution', 'etat'], filters: ['categorie', 'service', 'etat'], sort: 'reference', sortDir: 1, uniq: ['reference'], due: ['dateRestitution', 'maintenance'],
  ranges: [['dateAttribution', 'dateRestitution', 'La restitution ne peut précéder l’attribution']],
  validate: r => ({ errors: DB.all('materiels').some(o => o.id !== r.id && o.reference === r.reference) ? ['Référence déjà utilisée.'] : [] }),
  dates(r) {
    if (r.etat === 'Réformé') return [];
    const o = [];
    if (r.dateRestitution && r.service) o.push({ date: r.dateRestitution, label: 'Restitution matériel : ' + r.designation + ' (' + r.service + ')', alert: true, atype: 'restitution', soon: +S.settings.alerts.restitution || 7 });
    if (r.maintenance) o.push({ date: r.maintenance, label: 'Maintenance : ' + r.designation, alert: true });
    return o;
  },
  alerts(r) { if (r.etat !== 'Réformé' && r.seuil !== '' && r.seuil != null && +r.quantite <= +r.seuil) return [{ type: 'stock', sev: +r.quantite === 0 ? 'red' : 'orange', title: 'Seuil de stock atteint : ' + r.designation, date: today(), detail: `Stock ${r.quantite} pour un seuil de ${r.seuil}` }]; return []; },
  checks(r) { const o = []; if (+r.quantite < 0) o.push('Quantité négative'); if (r.dateRestitution && !r.service) o.push('Restitution prévue sans service attributaire'); return o; },
  actions: [
    { label: 'Mouvement', icon: 'refresh', primary: true, run: r => openForm('mat_mouvements', null, { materiel: r.id }) },
    { label: 'Bordereau / fiche', icon: 'file', run: r => openDocFor('materiels', r, 'attribution') },
  ],
};
const MVT_SIGN = { 'Entrée en stock': 1, 'Restitution': 1, 'Sortie / consommation': -1, 'Attribution': -1, 'Réforme': -1, 'Envoi en réparation': 0, 'Retour de réparation': 0 };
function applyMvt(m, sign) {
  const mat = DB.get('materiels', m.materiel); if (!mat) return;
  const d = (MVT_SIGN[m.type] || 0) * (+m.quantite || 0) * sign; if (!d && !['Envoi en réparation', 'Retour de réparation', 'Attribution', 'Restitution'].includes(m.type)) return;
  const ch = { quantite: (+mat.quantite || 0) + d };
  if (sign > 0) {
    if (m.type === 'Attribution') Object.assign(ch, { service: m.service || mat.service, dateAttribution: m.date, dateRestitution: m.restitutionPrevue || mat.dateRestitution });
    if (m.type === 'Restitution') Object.assign(ch, { dateRestitution: '' });
    if (m.type === 'Envoi en réparation') ch.etat = 'En réparation';
    if (m.type === 'Retour de réparation') ch.etat = 'Bon';
  }
  DB.patch('materiels', mat.id, ch, { action: 'Mouvement de stock (' + m.type + ')' });
}
DEFS.mat_mouvements = {
  label: 'Mouvement de matériel', plural: 'Mouvements', page: 'materiels', category: 'Matériel', newLabel: 'Nouveau mouvement', agSrc: 'ech',
  title: r => r.type + ' — ' + (DB.title('materiels', r.materiel) || '?') + ' × ' + r.quantite,
  fields: [
    { k: 'materiel', l: 'Matériel', t: 'ref', ref: 'materiels', req: true }, { k: 'date', l: 'Date', t: 'date', req: true, def: () => today() },
    { k: 'type', l: 'Type de mouvement', t: 'select', opts: Object.keys(MVT_SIGN), req: true }, { k: 'quantite', l: 'Quantité', t: 'number', min: 0, req: true, def: 1 },
    { k: 'service', l: 'Service concerné', t: 'select', list: 'services' }, { k: 'restitutionPrevue', l: 'Restitution prévue (attribution)', t: 'date' },
    { k: 'reference', l: 'Référence (bon, bordereau)' }, { k: 'observations', l: 'Observations', t: 'textarea', rows: 2 },
  ],
  cols: ['date', 'materiel', 'type', 'quantite', 'service', 'reference'], filters: ['type', 'materiel', 'service'], dateKey: 'date', sort: 'date',
  validate(r) {
    const mat = DB.get('materiels', r.materiel); const e = [];
    const old = r.id ? DB.get('mat_mouvements', r.id) : null;
    const back = old && old.materiel === r.materiel ? (MVT_SIGN[old.type] || 0) * (+old.quantite || 0) : 0;
    if (mat && (MVT_SIGN[r.type] || 0) < 0 && (+mat.quantite || 0) - back < +r.quantite) e.push(`Stock insuffisant : ${(+mat.quantite || 0) - back} disponible(s).`);
    if (r.type === 'Attribution' && !r.service) e.push('Indiquez le service attributaire.');
    return { errors: e };
  },
  afterSave(r, old) { if (old) applyMvt(old, -1); applyMvt(r, 1); },
  afterDelete(r) { applyMvt(r, -1); },
};
function renderMatAlertes(host) {
  const A = allAlerts().filter(a => a.col === 'materiels');
  host.innerHTML = `<div class="grid g2"><div class="card"><div class="card-h">${ic('box')} Seuils de stock</div><div class="card-b" data-l="stock">${A.filter(a => a.type === 'stock').map(a => alertLi(a, { showType: false })).join('') || '<div class="empty">Aucun seuil atteint.</div>'}</div></div>
  <div class="card"><div class="card-h">${ic('undo')} Restitutions attendues</div><div class="card-b">${A.filter(a => a.type === 'restitution').map(a => alertLi(a, { showType: false })).join('') || '<div class="empty">Aucune restitution attendue.</div>'}</div></div>
  <div class="card"><div class="card-h">${ic('wrench')} Maintenances</div><div class="card-b">${A.filter(a => a.title.startsWith('Maintenance')).map(a => alertLi(a, { showType: false })).join('') || '<div class="empty">Aucune maintenance proche.</div>'}</div></div>
  <div class="card"><div class="card-h">${ic('alert')} Incohérences</div><div class="card-b">${A.filter(a => a.type === 'incoherence').map(a => alertLi(a, { showType: false })).join('') || '<div class="empty">Aucune incohérence.</div>'}</div></div></div>`;
  bindAlertList(host, A);
}
registerPage({
  id: 'materiels', label: 'Matériels EM', icon: 'box', group: 'Missions', order: 16, sub: "Inventaire et stocks de l'état-major",
  count: () => cached('cnt.mat', () => allAlerts().filter(a => a.col === 'materiels' && (a.type === 'stock' || a.sev === 'red')).length),
  kpi: () => ({ v: DB.all('materiels').filter(m => m.etat !== 'Réformé').length, l: 'références suivies' }),
  tabs: [
    { id: 'inventaire', label: 'Inventaire', icon: 'list', col: 'materiels' },
    { id: 'mouvements', label: 'Mouvements', icon: 'refresh', col: 'mat_mouvements', notice: 'Chaque mouvement met à jour automatiquement le stock, le service attributaire et les dates de la fiche matériel. Supprimer un mouvement annule son effet.' },
    { id: 'alertes', label: 'Alertes', icon: 'alert', count: () => allAlerts().filter(a => a.col === 'materiels' && ['stock', 'restitution'].includes(a.type)).length, render: renderMatAlertes },
    { id: 'historique', label: 'Historique', icon: 'clock', render: h => renderHistoryFor(h, ['materiels', 'mat_mouvements']) },
  ],
});

/* ---------- Vaguemestre ---------- */
DEFS.colis = {
  label: 'Colis / pli suivi', plural: 'Registre du vaguemestre', page: 'vaguemestre', category: 'Logistique', newLabel: 'Enregistrer une réception', agSrc: 'ech',
  title: r => (r.type || 'Pli') + ' ' + (r.refSuivi || '') + ' → ' + (r.destinataire || '?'),
  statuses: [['Reçu', 'todo'], ['Destinataire avisé', 'waiting'], ['Remis', 'done'], ['Retourné à l’expéditeur', 'archived']],
  fields: [
    { k: 'dateReception', l: 'Date de réception', t: 'date', req: true, def: () => today() }, { k: 'heure', l: 'Heure', t: 'time' },
    { k: 'type', l: 'Type', t: 'select', list: 'typesPli', req: true }, { k: 'refSuivi', l: 'Référence de suivi' },
    { k: 'expediteur', l: 'Expéditeur (organisme)' }, { k: 'destinataire', l: 'Destinataire administratif', req: true, list2: 'services', hint: 'Service ou identifiant interne.' },
    { k: 'service', l: 'Service', t: 'select', list: 'services' }, { k: 'statut', l: 'Statut', t: 'status', req: true },
    { k: 'dateAvis', l: "Date d'avis au destinataire", t: 'date' }, { k: 'dateRemise', l: 'Date de remise', t: 'date' },
    { k: 'remisA', l: 'Remis à (identifiant interne)' }, { k: 'observations', l: 'Observations', t: 'textarea', rows: 2 },
  ],
  cols: ['dateReception', 'type', 'refSuivi', 'expediteur', 'destinataire', 'dateRemise', 'statut'], filters: ['statut', 'type', 'service'], dateKey: 'dateReception', sort: 'dateReception',
  ranges: [['dateReception', 'dateRemise', 'La remise ne peut précéder la réception'], ['dateReception', 'dateAvis']],
  validate(r) { const e = []; if (statusKind('colis', r.statut) === 'done' && !r.remisA) e.push('Indiquez à qui le pli a été remis.'); if (r.refSuivi && DB.all('colis').some(o => o.id !== r.id && o.refSuivi === r.refSuivi)) e.push('Référence de suivi déjà enregistrée.'); return { errors: e }; },
  beforeSave(r) { if (statusKind('colis', r.statut) === 'done' && !r.dateRemise) r.dateRemise = today(); if (r.statut === 'Destinataire avisé' && !r.dateAvis) r.dateAvis = today(); },
  alerts(r) { const d = +S.settings.alerts.colisAttente || 2; if (!isDone('colis', r) && dDiff(today(), r.dateReception) >= d) return [{ type: 'noreply', sev: dDiff(today(), r.dateReception) >= d * 3 ? 'red' : 'yellow', title: 'Distribution en attente : ' + DEFS.colis.title(r), date: r.dateReception, detail: `Reçu le ${fmtD(r.dateReception)}, non remis depuis ${plural(dDiff(today(), r.dateReception), 'jour')}` }]; return []; },
  actions: [
    { label: 'Aviser le destinataire', icon: 'bell', show: r => r.statut === 'Reçu', run: r => { DB.patch('colis', r.id, { statut: 'Destinataire avisé', dateAvis: today() }, { action: 'Avis' }); toast('Avis enregistré.'); rerender(); } },
    { label: 'Remettre', icon: 'check', primary: true, show: r => !isDone('colis', r), run: async r => { const v = await formDlg('Remise du pli', [{ k: 'remisA', l: 'Remis à (identifiant interne)', req: true }, { k: 'dateRemise', l: 'Date de remise', t: 'date', req: true }], { dateRemise: today(), remisA: r.destinataire }); if (!v) return; DB.update('colis', Object.assign(clone(r), v, { statut: 'Remis' }), { action: 'Remise' }); toast('Remise enregistrée.'); rerender(); } },
  ],
};
registerPage({
  id: 'vaguemestre', label: 'Vaguemestre', icon: 'send', group: 'Missions', order: 17,
  count: () => cached('cnt.vag', () => DB.all('colis').filter(c => !isDone('colis', c)).length),
  kpi: () => ({ v: DB.all('colis').filter(c => !isDone('colis', c)).length, l: 'distributions en attente' }),
  tabs: [
    { id: 'attente', label: 'Distributions en attente', icon: 'clock', col: 'colis', opts: { key: 'col-a', filter: r => !isDone('colis', r) } },
    { id: 'registre', label: 'Registre complet', icon: 'book', col: 'colis' },
    { id: 'historique', label: 'Historique des opérations', icon: 'clock', render: h => renderHistoryFor(h, ['colis']) },
  ],
});

/* ---------- Inspections et contrôles ---------- */
DEFS.inspections = {
  label: 'Contrôle / inspection', plural: 'Inspections et contrôles', page: 'inspections', titleKey: 'intitule', category: 'Inspection', newLabel: 'Nouveau contrôle', agSrc: 'ech',
  title: r => (r.intitule || 'Contrôle') + (r.datePrevue ? ' (' + fmtD(r.datePrevue) + ')' : ''),
  statuses: [['Planifié', 'todo'], ['Réalisé — anomalies à traiter', 'progress'], ['En attente de validation', 'validation'], ['Clos', 'done'], ['Annulé', 'cancel']],
  fields: [
    { k: 'intitule', l: 'Intitulé', req: true, w: 'full' }, { k: 'categorie', l: 'Catégorie', t: 'select', list: 'catControle', req: true },
    { k: 'lieu', l: 'Lieu / périmètre' }, { k: 'responsable', l: 'Responsable du suivi', t: 'select', list: 'responsables' },
    { k: 'statut', l: 'Statut', t: 'status', req: true },
    { k: 'datePrevue', l: 'Date prévisionnelle', t: 'date', req: true }, { k: 'dateRealisee', l: 'Date de réalisation', t: 'date' },
    { k: 'periodicite', l: 'Périodicité', t: 'recurrence', hint: 'Un contrôle périodique réalisé programme automatiquement le suivant.' },
    { k: 'checklist', l: 'Liste de vérification', t: 'checklist' },
    { k: 'anomalies', l: 'Anomalies constatées', t: 'textarea', rows: 3, hint: 'Toute anomalie génère automatiquement une tâche « action corrective ».' },
    { k: 'actions', l: 'Actions correctives', t: 'textarea', rows: 2 },
    { k: 'echeanceResolution', l: 'Échéance de résolution', t: 'date' },
    { k: 'observations', l: 'Observations', t: 'textarea', rows: 2 },
  ],
  virtual: { verif: { k: 'checklist', l: 'Vérifications', nosort: true, cell: r => { const c = r.checklist || []; return c.length ? `${c.filter(i => i.done).length}/${c.length}` : '<span class="muted">—</span>'; }, text: r => (r.checklist || []).filter(i => i.done).length + '/' + (r.checklist || []).length } },
  cols: ['datePrevue', 'intitule', 'categorie', 'responsable', 'verif', 'dateRealisee', 'echeanceResolution', 'statut'], filters: ['statut', 'categorie', 'responsable'], dateKey: 'datePrevue', sort: 'datePrevue', sortDir: 1, due: ['datePrevue', 'echeanceResolution'],
  ranges: [['dateRealisee', 'echeanceResolution', 'L’échéance de résolution doit suivre la réalisation']],
  validate(r) { const e = []; if (r.anomalies && !r.echeanceResolution && statusKind('inspections', r.statut) !== 'done') e.push('Fixez une échéance de résolution pour les anomalies constatées.'); if (statusKind('inspections', r.statut) === 'done' && !r.dateRealisee) e.push('Indiquez la date de réalisation pour clore le contrôle.'); return { errors: e }; },
  beforeSave(r) { if (r.dateRealisee && r.statut === 'Planifié') r.statut = r.anomalies ? 'Réalisé — anomalies à traiter' : 'Clos'; },
  afterSave(r) {
    if (r.periodicite && r.dateRealisee && !r.nextCreated) {
      r.nextCreated = true; const nx = nextOcc(r.datePrevue, r.periodicite);
      DB.insert('inspections', { intitule: r.intitule, categorie: r.categorie, lieu: r.lieu, responsable: r.responsable, statut: firstStatus('inspections', 'todo'), datePrevue: nx > today() ? nx : nextOcc(today(), r.periodicite), periodicite: r.periodicite, checklist: (r.checklist || []).map(i => ({ t: i.t, done: false })), anomalies: '', actions: '', echeanceResolution: '', observations: 'Contrôle périodique programmé automatiquement.' }, { auto: true });
      toast('Contrôle périodique suivant programmé.', 'info');
    }
  },
  dates(r) { const o = []; if (!r.dateRealisee) o.push({ date: r.datePrevue, label: 'Contrôle : ' + r.intitule, alert: true }); if (r.anomalies && r.echeanceResolution) o.push({ date: r.echeanceResolution, label: 'Résolution anomalies : ' + r.intitule, alert: true }); return o; },
  autoTasks(r) {
    const t = [];
    if (!r.dateRealisee && r.datePrevue) t.push({ key: 'realiser', titre: 'Réaliser le contrôle : ' + r.intitule, echeance: r.datePrevue, responsable: r.responsable, categorie: 'Inspection', checklist: [] });
    if (r.anomalies && statusKind('inspections', r.statut) !== 'done') t.push({ key: 'corrective', titre: 'Action corrective : ' + r.intitule + ' — ' + short(r.anomalies, 60), echeance: r.echeanceResolution || addDays(today(), 15), responsable: r.responsable, priorite: 'Haute', categorie: 'Inspection', description: 'Anomalies : ' + r.anomalies + (r.actions ? '\nActions prévues : ' + r.actions : '') });
    return t;
  },
  checks(r) { const o = []; if (statusKind('inspections', r.statut) === 'done' && (r.checklist || []).some(i => !i.done)) o.push('Contrôle clos avec des points de vérification non cochés'); return o; },
  onDuplicate(c) { c.statut = firstStatus('inspections', 'todo'); c.dateRealisee = ''; c.anomalies = ''; c.actions = ''; c.echeanceResolution = ''; c.nextCreated = false; c.checklist = (c.checklist || []).map(i => ({ t: i.t, done: false })); },
  actions: [
    { label: 'Saisir le résultat', icon: 'clipboard', primary: true, show: r => !r.dateRealisee, run: r => openForm('inspections', r.id) },
    { label: 'Clore', icon: 'check', show: r => r.dateRealisee && !isDone('inspections', r), run: r => { DB.patch('inspections', r.id, { statut: 'Clos' }, { action: 'Clôture' }); toast('Contrôle clos — action corrective clôturée.'); rerender(); } },
    { label: 'Planifier le suivant', icon: 'repeat', run: async r => { const v = await formDlg('Planifier le contrôle suivant', [{ k: 'datePrevue', l: 'Date prévisionnelle', t: 'date', req: true }], { datePrevue: r.periodicite ? nextOcc(r.datePrevue, r.periodicite) : addMonths(r.datePrevue, 12) }); if (!v) return; const c = clone(r); DEFS.inspections.onDuplicate(c); delete c.id; c.datePrevue = v.datePrevue; DB.insert('inspections', c); toast('Contrôle planifié.'); rerender(); } },
  ],
};
registerPage({
  id: 'inspections', label: 'Inspections', icon: 'clipboard', group: 'Missions', order: 18, sub: 'Suivi administratif des contrôles',
  count: () => cached('cnt.insp', () => allAlerts().filter(a => a.col === 'inspections' && a.sev === 'red').length),
  kpi: () => ({ v: DB.all('inspections').filter(i => !i.dateRealisee && !isArchived('inspections', i)).length, l: 'contrôles programmés' }),
  tabs: [
    { id: 'programme', label: 'Programme des contrôles', icon: 'calendar', col: 'inspections', opts: { key: 'insp-p', filter: r => !isDone('inspections', r) } },
    { id: 'anomalies', label: 'Anomalies & actions correctives', icon: 'alert', col: 'inspections', count: () => DB.all('inspections').filter(r => r.anomalies && !isDone('inspections', r)).length, opts: { key: 'insp-a', noNew: true, filter: r => !!r.anomalies, cols: ['dateRealisee', 'intitule', 'anomalies', 'actions', 'responsable', 'echeanceResolution', 'statut'] } },
    { id: 'tous', label: 'Tous les contrôles', icon: 'list', col: 'inspections' },
    { id: 'historique', label: 'Historique', icon: 'clock', render: h => renderHistoryFor(h, ['inspections']) },
  ],
  notice: 'Les listes de vérification types sont personnalisables dans Paramètres › Listes de contrôle. Les anomalies génèrent automatiquement les tâches d’action corrective.',
});
