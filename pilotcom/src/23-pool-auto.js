/* ==========================================================================
   Module 23 : gestion du pool automobile — véhicules, réservations (conflits),
   kilométrages, entretiens, contrôles techniques, pannes et réparations.
   ========================================================================== */
DEFS.vehicules = {
  label: 'Véhicule', plural: 'Véhicules', page: 'pool', titleKey: 'immat', category: 'Pool automobile', newLabel: 'Nouveau véhicule', agSrc: 'veh',
  title: r => (r.immat || '') + ' — ' + (r.modele || ''),
  kindOf: r => r.statut === 'Réformé' ? 'archived' : r.statut === 'Disponible' ? 'progress' : 'waiting',
  fields: [
    { k: 'immat', l: 'Immatriculation', req: true, ph: 'AB-123-CD' }, { k: 'modele', l: 'Marque / modèle', req: true },
    { k: 'type', l: 'Type', t: 'select', list: 'typesVehicule' }, { k: 'energie', l: 'Énergie', t: 'select', opts: ['Gazole', 'Essence', 'Hybride', 'Électrique'] },
    { k: 'places', l: 'Places', t: 'number', min: 1, max: 9 },
    { k: 'statut', l: 'Disponibilité', t: 'select', opts: ['Disponible', 'En réparation', 'Immobilisé', 'Réformé'], req: true, def: 'Disponible' },
    { k: 'kmActuel', l: 'Kilométrage actuel', t: 'number', min: 0 },
    { k: 'section1', l: 'Échéances techniques', t: 'section' },
    { k: 'dateEntretien', l: 'Prochain entretien (date)', t: 'date' }, { k: 'kmEntretien', l: 'Prochain entretien (km)', t: 'number', min: 0 },
    { k: 'dateCT', l: 'Prochain contrôle technique', t: 'date' }, { k: 'dateAssurance', l: 'Échéance carte / assurance', t: 'date' },
    { k: 'observations', l: 'Observations', t: 'textarea', rows: 2 },
  ],
  virtual: { dispo: { k: '_dispo', l: "Aujourd'hui", nosort: true, cell: r => { const res = reservationOn(r.id, today()); return r.statut !== 'Disponible' ? `<span class="badge k-red">${esc(r.statut)}</span>` : res ? `<span class="badge k-blue">Réservé · ${esc(res.demandeur)}</span>` : '<span class="badge k-done">Disponible</span>'; }, text: r => r.statut } },
  cols: ['immat', 'modele', 'type', 'kmActuel', 'dateEntretien', 'kmEntretien', 'dateCT', 'dispo'], filters: ['type', 'statut'], sort: 'immat', sortDir: 1, uniq: ['immat'], due: ['dateEntretien', 'dateCT', 'dateAssurance'],
  validate(r) { return { errors: DB.all('vehicules').some(o => o.id !== r.id && norm(o.immat).replace(/[\s-]/g, '') === norm(r.immat).replace(/[\s-]/g, '')) ? ['Immatriculation déjà enregistrée.'] : [] }; },
  beforeSave(r) { r.immat = String(r.immat || '').toUpperCase(); },
  dates(r) {
    if (r.statut === 'Réformé') return [];
    const o = [];
    if (r.dateEntretien) o.push({ date: r.dateEntretien, label: 'Entretien ' + r.immat, alert: true, soon: 30 });
    if (r.dateCT) o.push({ date: r.dateCT, label: 'Contrôle technique ' + r.immat, alert: true, soon: 30 });
    if (r.dateAssurance) o.push({ date: r.dateAssurance, label: 'Assurance / carte ' + r.immat, alert: true, soon: 30 });
    return o;
  },
  alerts(r) {
    const m = +S.settings.alerts.kmMarge || 1000;
    if (r.kmEntretien && r.kmActuel && +r.kmActuel >= +r.kmEntretien - m && r.statut !== 'Réformé') return [{ type: +r.kmActuel >= +r.kmEntretien ? 'late' : 'soon', sev: +r.kmActuel >= +r.kmEntretien ? 'red' : 'orange', title: 'Entretien kilométrique ' + r.immat, date: today(), detail: `${fmtNum(r.kmActuel)} km pour une échéance à ${fmtNum(r.kmEntretien)} km` }];
    return [];
  },
  autoTasks(r) {
    if (r.statut === 'Réformé') return [];
    const t = [];
    if (r.dateEntretien) t.push({ key: 'entretien', titre: 'Planifier l’entretien du véhicule ' + r.immat, echeance: addDays(r.dateEntretien, -14), categorie: 'Pool automobile' });
    if (r.dateCT) t.push({ key: 'ct', titre: 'Organiser le contrôle technique du véhicule ' + r.immat, echeance: addDays(r.dateCT, -21), categorie: 'Pool automobile', priorite: 'Haute' });
    return t;
  },
  actions: [
    { label: 'Réserver', icon: 'calendar', primary: true, show: r => r.statut === 'Disponible', run: r => openForm('reservations', null, { vehicule: r.id }) },
    { label: 'Signaler une panne', icon: 'alert', run: r => openForm('veh_suivi', null, { vehicule: r.id, type: 'Panne', km: r.kmActuel }) },
    { label: 'Enregistrer un entretien', icon: 'wrench', run: r => openForm('veh_suivi', null, { vehicule: r.id, type: 'Entretien', km: r.kmActuel }) },
  ],
};
function reservationOn(vid, day) { return DB.all('reservations').find(x => x.vehicule === vid && !['cancel', 'done'].includes(statusKind('reservations', x.statut)) && x.debutDate <= day && x.finDate >= day); }
const resInterval = x => [stamp(x.debutDate, x.debutHeure, 0), stamp(x.finDate, x.finHeure, 1440)];
DEFS.reservations = {
  label: 'Réservation de véhicule', plural: 'Réservations', page: 'pool', category: 'Pool automobile', newLabel: 'Nouvelle réservation', agSrc: 'veh',
  title: r => (DB.title('vehicules', r.vehicule) || 'Véhicule ?') + ' — ' + (r.demandeur || '') + ' (' + fmtD(r.debutDate) + ')',
  statuses: [['Demandée', 'todo'], ['En attente de validation', 'validation'], ['Confirmée', 'progress'], ['En cours', 'progress'], ['Restituée', 'done'], ['Annulée', 'cancel']],
  fields: [
    { k: 'vehicule', l: 'Véhicule', t: 'ref', ref: 'vehicules', refFilter: v => v.statut !== 'Réformé', req: true },
    { k: 'demandeur', l: 'Demandeur', req: true, list2: 'responsables' }, { k: 'service', l: 'Service', t: 'select', list: 'services' },
    { k: 'motif', l: 'Motif / destination', w: 'full' },
    { k: 'debutDate', l: 'Départ (date)', t: 'date', req: true, def: () => today() }, { k: 'debutHeure', l: 'Départ (heure)', t: 'time', def: '08:00' },
    { k: 'finDate', l: 'Retour prévu (date)', t: 'date', req: true, def: () => today() }, { k: 'finHeure', l: 'Retour prévu (heure)', t: 'time', def: '18:00' },
    { k: 'statut', l: 'Statut', t: 'status', req: true },
    { k: 'kmDepart', l: 'Km au départ', t: 'number', min: 0 }, { k: 'kmRetour', l: 'Km au retour', t: 'number', min: 0 },
    { k: 'dateRestitution', l: 'Date de restitution effective', t: 'date' }, { k: 'etatRetour', l: 'État au retour / observations', t: 'textarea', rows: 2 },
  ],
  virtual: { dist: { k: '_d', l: 'Distance', nosort: true, cell: r => r.kmRetour && r.kmDepart ? esc(fmtNum(r.kmRetour - r.kmDepart)) + ' km' : '<span class="muted">—</span>', text: r => r.kmRetour && r.kmDepart ? String(r.kmRetour - r.kmDepart) : '' } },
  cols: ['vehicule', 'demandeur', 'service', 'debutDate', 'debutHeure', 'finDate', 'finHeure', 'statut', 'dist'], filters: ['statut', 'vehicule', 'service'], dateKey: 'debutDate', sort: 'debutDate', due: ['finDate'],
  ranges: [['debutDate', 'finDate', 'Le retour doit suivre le départ']],
  validate(r) {
    const e = [], w = [];
    if (r.debutDate === r.finDate && r.debutHeure && r.finHeure && r.finHeure <= r.debutHeure) e.push("L'heure de retour doit suivre l'heure de départ.");
    if (r.kmRetour !== '' && r.kmDepart !== '' && r.kmRetour != null && r.kmDepart != null && +r.kmRetour < +r.kmDepart) e.push('Le kilométrage de retour est inférieur au kilométrage de départ.');
    if (statusKind('reservations', r.statut) !== 'cancel') {
      const o = overlapping('reservations', r, x => x.vehicule, resInterval, x => statusKind('reservations', x.statut) === 'cancel');
      if (o.length) e.push(`Conflit de réservation : le véhicule est déjà réservé par ${o[0].demandeur} du ${fmtD(o[0].debutDate)} ${o[0].debutHeure || ''} au ${fmtD(o[0].finDate)} ${o[0].finHeure || ''}.`);
      const v = DB.get('vehicules', r.vehicule); if (v && v.statut !== 'Disponible' && !isDone('reservations', r)) w.push(`Le véhicule est actuellement « ${v.statut} ».`);
      if (v && v.dateCT && v.dateCT < r.finDate && !isDone('reservations', r)) w.push(`Le contrôle technique du véhicule arrive à échéance le ${fmtD(v.dateCT)}.`);
    }
    return { errors: e, warnings: w };
  },
  beforeSave(r) { if (r.kmRetour && statusKind('reservations', r.statut) !== 'done' && statusKind('reservations', r.statut) !== 'cancel') r.statut = 'Restituée'; if (statusKind('reservations', r.statut) === 'done' && !r.dateRestitution) r.dateRestitution = today(); },
  afterSave(r) {
    // Interconnexion : le kilométrage de retour met à jour la fiche véhicule.
    const v = DB.get('vehicules', r.vehicule);
    if (v && r.kmRetour && +r.kmRetour > (+v.kmActuel || 0)) { DB.patch('vehicules', v.id, { kmActuel: +r.kmRetour }, { action: 'Mise à jour automatique (km)' }); }
  },
  dates(r) {
    const o = [{ date: r.debutDate, endDate: r.finDate !== r.debutDate ? r.finDate : '', time: r.debutHeure, endTime: r.finHeure, label: 'Véhicule ' + (DB.get('vehicules', r.vehicule)?.immat || '?') + ' — ' + r.demandeur }];
    if (['progress', 'todo', 'validation'].includes(statusKind('reservations', r.statut)) && r.finDate < today()) o.push({ date: r.finDate, label: 'Restitution véhicule ' + (DB.get('vehicules', r.vehicule)?.immat || '?') + ' (' + r.demandeur + ')', alert: true, atype: 'restitution', virtual: true });
    return o;
  },
  checks(r) { const o = []; if (statusKind('reservations', r.statut) === 'done' && !r.kmRetour) o.push('Restitution sans kilométrage de retour'); return o; },
  onDuplicate(c) { c.statut = firstStatus('reservations', 'todo'); c.kmDepart = ''; c.kmRetour = ''; c.dateRestitution = ''; c.etatRetour = ''; },
  actions: [
    { label: 'Confirmer', icon: 'check', primary: true, show: r => ['todo', 'validation'].includes(statusKind('reservations', r.statut)), run: r => { const c = Object.assign(clone(r), { statut: 'Confirmée' }); const v = validateRecord('reservations', c); if (!v.ok) { toast(v.errors.join(' '), 'err', 6000); return; } DB.update('reservations', c, { action: 'Confirmation' }); toast('Réservation confirmée.'); rerender(); } },
    { label: 'Départ (km)', icon: 'car', show: r => r.statut === 'Confirmée', run: async r => { const v = await formDlg('Départ du véhicule', [{ k: 'kmDepart', l: 'Km au départ', t: 'number', min: 0, req: true }], { kmDepart: DB.get('vehicules', r.vehicule)?.kmActuel || '' }); if (!v) return; DB.update('reservations', Object.assign(clone(r), v, { statut: 'En cours' }), { action: 'Départ' }); toast('Départ enregistré.'); rerender(); } },
    { label: 'Restitution', icon: 'undo', primary: true, show: r => ['progress'].includes(statusKind('reservations', r.statut)), run: r => restitutionVehicule(r) },
    { label: 'Annuler', icon: 'x', show: r => !isDone('reservations', r), run: r => { DB.patch('reservations', r.id, { statut: firstStatus('reservations', 'cancel') }, { action: 'Annulation' }); toast('Réservation annulée.'); rerender(); } },
  ],
};
async function restitutionVehicule(r) {
  const v = await formDlg('Restitution du véhicule', [
    { k: 'kmRetour', l: 'Km au retour', t: 'number', min: 0, req: true }, { k: 'dateRestitution', l: 'Date de restitution', t: 'date', req: true },
    { k: 'etatRetour', l: 'État / observations', t: 'textarea' }, { k: 'panne', l: 'Panne ou dommage', t: 'bool', cb: 'Signaler une panne / un dommage (fiche de suivi créée)' },
  ], { kmRetour: r.kmDepart || DB.get('vehicules', r.vehicule)?.kmActuel || '', dateRestitution: today() });
  if (!v) return;
  if (r.kmDepart && +v.kmRetour < +r.kmDepart) { toast('Le kilométrage de retour est inférieur au départ.', 'err'); return; }
  DB.update('reservations', Object.assign(clone(r), { kmRetour: v.kmRetour, dateRestitution: v.dateRestitution, etatRetour: v.etatRetour, statut: 'Restituée' }), { action: 'Restitution' });
  if (v.panne) openForm('veh_suivi', null, { vehicule: r.vehicule, type: 'Panne', date: v.dateRestitution, km: v.kmRetour, description: v.etatRetour || '' });
  toast('Restitution enregistrée — kilométrage du véhicule mis à jour.'); rerender();
}
CONFLICT_RULES.push(() => pairOverlaps(DB.all('reservations').filter(x => statusKind('reservations', x.statut) !== 'cancel'), x => x.vehicule, resInterval).map(([a, b]) => ({ title: 'Conflit de réservation : ' + DB.title('vehicules', a.vehicule), detail: `${a.demandeur} (${fmtD(a.debutDate)} → ${fmtD(a.finDate)}) et ${b.demandeur} (${fmtD(b.debutDate)} → ${fmtD(b.finDate)})`, date: b.debutDate, col: 'reservations', id: b.id })));
CONFLICT_RULES.push(() => DB.all('reservations').filter(x => ['todo', 'validation', 'progress'].includes(statusKind('reservations', x.statut)) && x.finDate >= today()).flatMap(x => { const v = DB.get('vehicules', x.vehicule); return v && v.statut !== 'Disponible' ? [{ title: 'Réservation sur un véhicule indisponible', detail: `${v.immat} est « ${v.statut} » mais réservé par ${x.demandeur} le ${fmtD(x.debutDate)}`, date: x.debutDate, col: 'reservations', id: x.id }] : []; }));
DEFS.veh_suivi = {
  label: 'Suivi technique véhicule', plural: 'Suivi technique (entretiens, pannes, réparations)', page: 'pool', category: 'Pool automobile', newLabel: 'Nouvelle opération', agSrc: 'veh',
  title: r => (r.type || 'Opération') + ' — ' + (DB.get('vehicules', r.vehicule)?.immat || '?') + ' (' + fmtD(r.date) + ')',
  statuses: [['Signalé', 'todo'], ['Devis / validation', 'validation'], ['En cours', 'progress'], ['En attente pièces / prestataire', 'waiting'], ['Clos', 'done']],
  fields: [
    { k: 'vehicule', l: 'Véhicule', t: 'ref', ref: 'vehicules', req: true },
    { k: 'type', l: "Type d'opération", t: 'select', opts: ['Entretien', 'Contrôle technique', 'Panne', 'Réparation', 'Sinistre', 'Pneumatiques'], req: true },
    { k: 'date', l: 'Date', t: 'date', req: true, def: () => today() }, { k: 'km', l: 'Kilométrage', t: 'number', min: 0 },
    { k: 'statut', l: 'Statut', t: 'status', req: true }, { k: 'prestataire', l: 'Prestataire / garage' },
    { k: 'description', l: 'Description', t: 'textarea', req: true }, { k: 'dateFin', l: 'Date de fin / retour au parc', t: 'date' },
    { k: 'refDossier', l: 'Référence de dossier / bon' },
    { k: 'prochaineDate', l: 'Prochaine échéance (date)', t: 'date', hint: 'Pour un entretien ou un CT : met à jour la fiche véhicule.' },
    { k: 'prochainKm', l: 'Prochain entretien (km)', t: 'number', min: 0 },
  ],
  cols: ['date', 'vehicule', 'type', 'km', 'prestataire', 'description', 'statut'], filters: ['type', 'statut', 'vehicule'], dateKey: 'date', sort: 'date',
  ranges: [['date', 'dateFin']],
  beforeSave(r) { if (statusKind('veh_suivi', r.statut) === 'done' && !r.dateFin) r.dateFin = today(); },
  afterSave(r, old) {
    const v = DB.get('vehicules', r.vehicule); if (!v) return; const ch = {};
    if (r.km && +r.km > (+v.kmActuel || 0)) ch.kmActuel = +r.km;
    const open = !isDone('veh_suivi', r);
    if (['Panne', 'Sinistre', 'Réparation'].includes(r.type) && open && v.statut === 'Disponible') ch.statut = 'En réparation';
    if (!open && v.statut === 'En réparation' && !DB.all('veh_suivi').some(o => o.id !== r.id && o.vehicule === v.id && ['Panne', 'Sinistre', 'Réparation'].includes(o.type) && !isDone('veh_suivi', o))) ch.statut = 'Disponible';
    if (!open && r.type === 'Entretien') { if (r.prochaineDate) ch.dateEntretien = r.prochaineDate; if (r.prochainKm) ch.kmEntretien = +r.prochainKm; }
    if (!open && r.type === 'Contrôle technique' && r.prochaineDate) ch.dateCT = r.prochaineDate;
    if (Object.keys(ch).length) { DB.patch('vehicules', v.id, ch, { action: 'Mise à jour automatique (suivi technique)' }); if (ch.statut) toast('Disponibilité du véhicule mise à jour : ' + ch.statut + '.', 'info'); }
  },
  dates: r => !isDone('veh_suivi', r) ? [{ date: r.date, endDate: r.dateFin || '', label: r.type + ' — ' + (DB.get('vehicules', r.vehicule)?.immat || '?') }] : [],
  checks(r) { const o = []; if (!isDone('veh_suivi', r) && ['Entretien', 'Contrôle technique'].includes(r.type) && !r.prochaineDate && r.statut !== 'Signalé') o.push('Prochaine échéance non renseignée'); return o; },
};
function renderPoolRecap(host) {
  const t = today(); const m0 = startOfMonth(t), m1 = endOfMonth(t);
  const veh = DB.all('vehicules').filter(v => v.statut !== 'Réformé').sort((a, b) => a.immat.localeCompare(b.immat));
  const cls = d => dueClass(d, false);
  const nbRes = v => DB.all('reservations').filter(r => r.vehicule === v.id && statusKind('reservations', r.statut) !== 'cancel' && r.debutDate <= m1 && r.finDate >= m0).length;
  const kmMois = v => DB.all('reservations').filter(r => r.vehicule === v.id && r.kmRetour && r.kmDepart && r.debutDate >= m0 && r.debutDate <= m1).reduce((s, r) => s + (r.kmRetour - r.kmDepart), 0);
  host.innerHTML = `<div class="grid g4" style="margin-bottom:14px">
    <div class="card kpi"><div class="l">Véhicules en service</div><div class="v">${veh.length}</div></div>
    <div class="card kpi"><div class="l">Disponibles aujourd'hui</div><div class="v">${veh.filter(v => v.statut === 'Disponible' && !reservationOn(v.id, t)).length}</div></div>
    <div class="card kpi"><div class="l">Réservations du mois</div><div class="v">${DB.all('reservations').filter(r => statusKind('reservations', r.statut) !== 'cancel' && r.debutDate >= m0 && r.debutDate <= m1).length}</div></div>
    <div class="card kpi"><div class="l">Immobilisés / en réparation</div><div class="v">${veh.filter(v => v.statut !== 'Disponible').length}</div></div></div>
    <div class="tbl-wrap"><table class="t" id="poolrecap"><thead><tr><th>Véhicule</th><th>Disponibilité</th><th>Km actuel</th><th>Entretien</th><th>Contrôle technique</th><th>Réservations (mois)</th><th>Km parcourus (mois)</th></tr></thead><tbody>
    ${veh.map(v => { const res = reservationOn(v.id, t); const kmA = v.kmEntretien && v.kmActuel && +v.kmActuel >= +v.kmEntretien - (+S.settings.alerts.kmMarge || 1000);
      return `<tr data-id="${esc(v.id)}"><td><b>${esc(v.immat)}</b><br><span class="muted small">${esc(v.modele)}</span></td><td>${v.statut !== 'Disponible' ? `<span class="badge k-red">${esc(v.statut)}</span>` : res ? `<span class="badge k-blue">Réservé</span>` : '<span class="badge k-done">Disponible</span>'}</td><td>${esc(fmtNum(v.kmActuel))}</td><td><span class="${cls(v.dateEntretien)}">${esc(fmtD(v.dateEntretien) || '—')}</span>${v.kmEntretien ? `<br><span class="${kmA ? 'due-soon' : 'muted'} small">ou ${esc(fmtNum(v.kmEntretien))} km</span>` : ''}</td><td><span class="${cls(v.dateCT)}">${esc(fmtD(v.dateCT) || '—')}</span></td><td>${nbRes(v)}</td><td>${esc(fmtNum(kmMois(v)))}</td></tr>`; }).join('') || '<tr><td colspan="7" class="empty">Aucun véhicule.</td></tr>'}</tbody></table></div>
    <div style="margin-top:10px" class="no-print"><button class="btn" data-print>${ic('printer', 'sm')} Imprimer le récapitulatif</button></div>`;
  host.onclick = e => { if (e.target.closest('[data-print]')) { printHTML('Récapitulatif du pool automobile', $('#poolrecap', host).outerHTML); return; } const tr = e.target.closest('tr[data-id]'); if (tr) openRec('vehicules', tr.dataset.id); };
}
function renderPoolCalendar(host) {
  UI.poolc = UI.poolc || { date: today(), veh: '' };
  const m0 = startOfMonth(UI.poolc.date); const from = startOfWeek(m0), to = addDays(startOfWeek(endOfMonth(m0)), 6);
  const res = DB.all('reservations').filter(r => statusKind('reservations', r.statut) !== 'cancel' && r.debutDate <= to && r.finDate >= from && (!UI.poolc.veh || r.vehicule === UI.poolc.veh));
  const d = pd(m0);
  host.innerHTML = `<div class="cal-h"><button class="btn" data-m="-1">${ic('left', 'sm')}</button><button class="btn" data-m="0">Ce mois</button><button class="btn" data-m="1">${ic('right', 'sm')}</button><h2>${MOIS[d.getMonth()]} ${d.getFullYear()}</h2>
    <select data-veh><option value="">Tous les véhicules</option>${DB.all('vehicules').map(v => `<option value="${esc(v.id)}" ${UI.poolc.veh === v.id ? 'selected' : ''}>${esc(v.immat + ' — ' + v.modele)}</option>`).join('')}</select>
    <button class="btn primary" data-new style="margin-left:auto">${ic('plus', 'sm')} Réserver</button></div>
    <div class="month">${['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'].map(x => `<div class="dh">${x}</div>`).join('')}${rangeDays(from, to).map(day => `<div class="dc ${day.slice(0, 7) !== m0.slice(0, 7) ? 'out' : ''} ${isWeekend(day) ? 'we' : ''} ${day === today() ? 'td' : ''}"><span class="dn">${+day.slice(8)}</span><button class="add" data-add="${day}" title="Réserver ce jour">${ic('plus', 'sm')}</button>${res.filter(r => r.debutDate <= day && r.finDate >= day).map(r => `<div class="ev src-veh ${statusKind('reservations', r.statut) === 'done' ? 'done' : ''}" data-id="${esc(r.id)}" title="${esc(DEFS.reservations.title(r) + ' — ' + r.statut)}">${esc((r.debutDate === day && r.debutHeure ? r.debutHeure + ' ' : '') + (DB.get('vehicules', r.vehicule)?.immat || '?') + ' · ' + r.demandeur)}</div>`).join('')}</div>`).join('')}</div>`;
  $$('[data-m]', host).forEach(b => b.onclick = () => { UI.poolc.date = b.dataset.m === '0' ? today() : addMonths(m0, +b.dataset.m); renderPoolCalendar(host); });
  $('[data-veh]', host).onchange = e => { UI.poolc.veh = e.target.value; renderPoolCalendar(host); };
  $('[data-new]', host).onclick = () => openForm('reservations', null, { vehicule: UI.poolc.veh });
  host.onclick = e => { const a = e.target.closest('[data-add]'); if (a) { openForm('reservations', null, { vehicule: UI.poolc.veh, debutDate: a.dataset.add, finDate: a.dataset.add }); return; } const ev = e.target.closest('.ev[data-id]'); if (ev) openRec('reservations', ev.dataset.id); };
}
registerPage({
  id: 'pool', label: 'Pool automobile', icon: 'car', group: 'Missions', order: 15,
  count: () => cached('cnt.pool', () => allAlerts().filter(a => ['vehicules', 'reservations', 'veh_suivi'].includes(a.col) && a.sev === 'red').length),
  kpi: () => ({ v: DB.all('vehicules').filter(v => v.statut === 'Disponible' && !reservationOn(v.id, today())).length + ' / ' + DB.all('vehicules').filter(v => v.statut !== 'Réformé').length, l: "véhicules disponibles aujourd'hui" }),
  tabs: [
    { id: 'recap', label: 'Récapitulatif', icon: 'grid', render: renderPoolRecap },
    { id: 'reservations', label: 'Réservations', icon: 'list', col: 'reservations' },
    { id: 'calendrier', label: 'Calendrier des réservations', icon: 'calendar', render: renderPoolCalendar },
    { id: 'vehicules', label: 'Véhicules', icon: 'car', col: 'vehicules' },
    { id: 'suivi', label: 'Entretiens, pannes & réparations', icon: 'wrench', col: 'veh_suivi' },
    { id: 'historique', label: 'Historique', icon: 'clock', render: h => renderHistoryFor(h, ['vehicules', 'reservations', 'veh_suivi']) },
  ],
});
