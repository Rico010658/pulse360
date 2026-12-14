/* ==========================================================================
   Module 26 : management et coordination du service — charge de travail,
   validations attendues, consignes, décisions, réunions et comptes rendus,
   demandes des services, passation de consignes, point de situation.
   ========================================================================== */
DEFS.consignes = {
  label: 'Consigne', plural: 'Consignes', page: 'coordination', titleKey: 'objet', category: 'Management', newLabel: 'Nouvelle consigne', agSrc: 'ech',
  title: r => r.objet || 'Consigne',
  statuses: [['Active', 'progress'], ['À valider', 'validation'], ['Appliquée', 'done'], ['Caduque', 'archived']],
  fields: [
    { k: 'date', l: 'Date', t: 'date', req: true, def: () => today() }, { k: 'type', l: 'Type', t: 'select', opts: ['Permanente', 'Temporaire', 'Passation (absence)'], def: 'Temporaire' },
    { k: 'objet', l: 'Objet', req: true, w: 'full' }, { k: 'contenu', l: 'Contenu de la consigne', t: 'textarea', rows: 6 },
    { k: 'emetteur', l: 'Émetteur', t: 'select', list: 'responsables' }, { k: 'destinataires', l: 'Destinataires' },
    { k: 'priorite', l: 'Priorité', t: 'select', list: 'priorites', def: 'Normale' }, { k: 'validite', l: "Valable jusqu'au", t: 'date' },
    { k: 'statut', l: 'Statut', t: 'status', req: true },
  ],
  cols: ['date', 'type', 'objet', 'emetteur', 'destinataires', 'priorite', 'validite', 'statut'], filters: ['statut', 'type', 'priorite'], dateKey: 'date', sort: 'date',
  ranges: [['date', 'validite']],
  alerts(r) { if (r.statut === 'Active' && r.validite && r.validite < today()) return [{ type: 'incoherence', sev: 'yellow', title: 'Consigne échue toujours active : ' + r.objet, date: r.validite, detail: 'Validité expirée le ' + fmtD(r.validite) + ' — à clore ou prolonger' }]; return []; },
  actions: [{ label: 'Marquer appliquée', icon: 'check', primary: true, show: r => !isDone('consignes', r), run: r => { DB.patch('consignes', r.id, { statut: firstStatus('consignes', 'done') }, { action: 'Application' }); toast('Consigne marquée appliquée.'); rerender(); } }],
};
DEFS.decisions = {
  label: 'Décision hiérarchique', plural: 'Décisions hiérarchiques', page: 'coordination', titleKey: 'objet', category: 'Management', newLabel: 'Nouvelle décision', agSrc: 'ech',
  title: r => r.objet || 'Décision',
  statuses: [['À mettre en œuvre', 'todo'], ['En cours', 'progress'], ['En attente de validation', 'validation'], ['Réalisée', 'done'], ['Abandonnée', 'cancel']],
  fields: [
    { k: 'date', l: 'Date de la décision', t: 'date', req: true, def: () => today() }, { k: 'decideur', l: 'Décideur', t: 'select', list: 'responsables' },
    { k: 'objet', l: 'Objet', req: true, w: 'full' }, { k: 'contenu', l: 'Décision', t: 'textarea' }, { k: 'suites', l: 'Suites à donner', t: 'textarea', rows: 2 },
    { k: 'responsable', l: 'Responsable de la mise en œuvre', t: 'select', list: 'responsables' }, { k: 'echeance', l: 'Échéance', t: 'date' }, { k: 'statut', l: 'Statut', t: 'status', req: true },
  ],
  cols: ['date', 'objet', 'decideur', 'responsable', 'echeance', 'statut'], filters: ['statut', 'decideur', 'responsable'], dateKey: 'date', sort: 'date', due: ['echeance'],
  dates: r => r.echeance ? [{ date: r.echeance, label: 'Décision : ' + r.objet, alert: true }] : [],
  autoTasks: r => r.echeance && !isDone('decisions', r) ? [{ key: 'mise', titre: 'Mettre en œuvre la décision : ' + r.objet, echeance: r.echeance, responsable: r.responsable, description: r.suites || r.contenu || '', categorie: 'Management' }] : [],
};
DEFS.reunions = {
  label: 'Réunion', plural: 'Réunions & comptes rendus', page: 'coordination', titleKey: 'titre', category: 'Management', newLabel: 'Préparer une réunion', agSrc: 'evt',
  title: r => (r.titre || 'Réunion') + (r.date ? ' — ' + fmtD(r.date) : ''),
  statuses: [['En préparation', 'todo'], ['Convoquée', 'progress'], ['Tenue — CR à rédiger', 'progress'], ['CR en validation', 'validation'], ['CR diffusé', 'done'], ['Annulée', 'cancel']],
  fields: [
    { k: 'titre', l: 'Intitulé', req: true, w: 'full' }, { k: 'type', l: 'Type', t: 'select', list: 'typesReunion' },
    { k: 'date', l: 'Date', t: 'date', req: true }, { k: 'heure', l: 'Heure de début', t: 'time' }, { k: 'heureFin', l: 'Heure de fin', t: 'time' }, { k: 'lieu', l: 'Lieu' },
    { k: 'participants', l: 'Participants', w: 'full' }, { k: 'statut', l: 'Statut', t: 'status', req: true },
    { k: 'preparation', l: 'Préparation', t: 'checklist', def: () => [{ t: "Arrêter l'ordre du jour", done: false }, { t: 'Réserver la salle', done: false }, { t: 'Envoyer la convocation', done: false }] },
    { k: 'ordreDuJour', l: 'Ordre du jour', t: 'textarea', rows: 4 },
    { k: 'compteRendu', l: 'Compte rendu (relevé de décisions)', t: 'textarea', rows: 6 },
    { k: 'actionsCR', l: 'Actions décidées (une par ligne : action ; responsable ; échéance JJ/MM/AAAA)', t: 'textarea', rows: 4, hint: 'Le bouton « Créer les tâches » transforme chaque ligne en tâche suivie.' },
    { k: 'dateDiffusionCR', l: 'Date de diffusion du CR', t: 'date' },
  ],
  cols: ['date', 'heure', 'titre', 'type', 'lieu', 'statut', 'dateDiffusionCR'], filters: ['statut', 'type'], dateKey: 'date', sort: 'date',
  validate(r) { const e = []; if (r.heure && r.heureFin && r.heureFin <= r.heure) e.push("L'heure de fin doit suivre l'heure de début."); return { errors: e }; },
  beforeSave(r) { if (r.dateDiffusionCR && statusKind('reunions', r.statut) !== 'cancel') r.statut = 'CR diffusé'; },
  dates(r) {
    const o = [{ date: r.date, time: r.heure, endTime: r.heureFin, label: 'Réunion : ' + r.titre, kind: r.heure ? 'meeting' : '', done: statusKind('reunions', r.statut) === 'cancel' }];
    if (r.date < today() && ['Tenue — CR à rédiger', 'CR en validation'].includes(r.statut)) o.push({ date: addDays(r.date, 7), label: 'Diffusion du compte rendu : ' + r.titre, alert: true, virtual: true });
    return o;
  },
  checks(r) { const o = []; if (r.date < today() && ['todo'].includes(statusKind('reunions', r.statut))) o.push('Réunion passée encore « en préparation »'); if (statusKind('reunions', r.statut) === 'done' && !r.compteRendu) o.push('CR diffusé sans contenu de compte rendu'); return o; },
  onDuplicate(c) { c.statut = firstStatus('reunions', 'todo'); c.compteRendu = ''; c.actionsCR = ''; c.dateDiffusionCR = ''; c.preparation = (c.preparation || []).map(i => ({ t: i.t, done: false })); },
  actions: [
    { label: 'Créer les tâches des actions', icon: 'checksq', primary: true, show: r => !!(r.actionsCR || '').trim(), run: r => createTasksFromMeeting(r) },
    { label: 'Rédiger le compte rendu', icon: 'file', run: r => openDocFor('reunions', r, 'cr') },
  ],
};
function createTasksFromMeeting(r) {
  const lines = (r.actionsCR || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean); let n = 0, skip = 0;
  for (const l of lines) {
    const [titre, resp, ech] = l.split(';').map(x => (x || '').trim());
    const key = 'reunions:' + r.id + ':manuel:' + norm(titre).slice(0, 40);
    if (DB.all('tasks').some(t => t.link === key)) { skip++; continue; }
    DB.insert('tasks', { titre, responsable: resp || '', echeance: toISODate(ech) || '', categorie: 'Management', module: 'coordination', priorite: 'Normale', statut: firstStatus('tasks', 'todo'), avancement: 0, description: 'Action décidée en réunion : ' + r.titre + ' (' + fmtD(r.date) + ')', refDoc: 'CR ' + r.titre, link: key, linkCol: 'reunions', linkId: r.id, sousTaches: [], checklist: [], commentaires: [] });
    n++;
  }
  toast(`${plural(n, 'tâche')} créée(s)${skip ? ', ' + skip + ' déjà existante(s)' : ''}.`); rerender();
}
DEFS.demandes = {
  label: 'Demande de service', plural: 'Demandes des services', page: 'coordination', titleKey: 'objet', category: 'Administratif', newLabel: 'Nouvelle demande', agSrc: 'ech',
  title: r => (r.service ? r.service + ' — ' : '') + (r.objet || ''),
  statuses: [['Reçue', 'todo'], ['En cours', 'progress'], ['En attente de validation', 'validation'], ['En attente de réponse', 'waiting'], ['Traitée', 'done'], ['Rejetée', 'cancel']],
  fields: [
    { k: 'date', l: 'Date de la demande', t: 'date', req: true, def: () => today() }, { k: 'service', l: 'Service demandeur', t: 'select', list: 'services', req: true },
    { k: 'objet', l: 'Objet', req: true, w: 'full' }, { k: 'description', l: 'Description', t: 'textarea', rows: 3 },
    { k: 'responsable', l: 'Responsable du traitement', t: 'select', list: 'responsables' }, { k: 'echeance', l: 'Réponse attendue pour le', t: 'date', rec: true },
    { k: 'statut', l: 'Statut', t: 'status', req: true }, { k: 'dateReponse', l: 'Date de réponse', t: 'date' }, { k: 'reponse', l: 'Réponse apportée', t: 'textarea', rows: 2 },
  ],
  cols: ['date', 'service', 'objet', 'responsable', 'echeance', 'statut'], filters: ['statut', 'service', 'responsable'], dateKey: 'date', sort: 'date', due: ['echeance'],
  ranges: [['date', 'dateReponse', 'La réponse ne peut précéder la demande']],
  beforeSave(r) { if (statusKind('demandes', r.statut) === 'done' && !r.dateReponse) r.dateReponse = today(); },
  dates: r => r.echeance ? [{ date: r.echeance, label: 'Demande ' + (r.service || '') + ' : ' + r.objet, alert: true }] : [],
  alerts(r) { const d = +S.settings.alerts.demandeRelance || 5; const since = (r.updatedAt || r.date || '').slice(0, 10); if (recKind('demandes', r) === 'waiting' && dDiff(today(), since) >= d) return [{ type: 'noreply', sev: 'yellow', title: 'Demande sans réponse : ' + r.objet, date: since, detail: 'En attente depuis le ' + fmtD(since) }]; return []; },
  actions: [{ label: 'Créer une tâche', icon: 'checksq', primary: true, show: r => !isDone('demandes', r), run: r => taskFromRecord('demandes', r, { titre: 'Demande ' + r.service + ' : ' + r.objet, echeance: r.echeance || addDays(today(), 5), responsable: r.responsable }) }],
};

/* ---------- Charge de travail ---------- */
function renderCharge(host) {
  const open = DB.all('tasks').filter(t => !isDone('tasks', t)); const t0 = today();
  const resp = [...new Set(S.settings.lists.responsables.concat(open.map(t => t.responsable || '(non attribuée)')))];
  const rows = resp.map(r => { const l = open.filter(t => (t.responsable || '(non attribuée)') === r); return { r, n: l.length, late: l.filter(t => t.echeance && t.echeance < t0).length, urg: l.filter(t => ['Urgente', 'Haute'].includes(t.priorite)).length, wk: l.filter(t => t.echeance && t.echeance >= t0 && t.echeance <= addDays(t0, 7)).length, val: l.filter(t => statusKind('tasks', t.statut) === 'validation').length }; }).filter(x => x.n || S.settings.lists.responsables.includes(x.r)).sort((a, b) => b.n - a.n);
  const max = Math.max(1, ...rows.map(x => x.n));
  const cats = {}; open.forEach(t => { cats[t.categorie || '—'] = (cats[t.categorie || '—'] || 0) + 1; });
  host.innerHTML = `<div class="grid g2"><div class="card"><div class="card-h">${ic('users')} Répartition de la charge (tâches ouvertes)</div><div class="card-b">
    <table class="t" id="chargeT"><thead><tr><th class="nosort">Responsable</th><th class="nosort">Ouvertes</th><th class="nosort">En retard</th><th class="nosort">Prioritaires</th><th class="nosort">7 jours</th><th class="nosort">En validation</th><th class="nosort" style="width:28%">Charge</th></tr></thead><tbody>
    ${rows.map(x => `<tr data-resp="${esc(x.r)}"><td>${esc(x.r)}</td><td><b>${x.n}</b></td><td>${x.late ? `<span class="badge k-red">${x.late}</span>` : '0'}</td><td>${x.urg}</td><td>${x.wk}</td><td>${x.val}</td><td><div class="pbar"><i style="width:${x.n / max * 100}%;background:${x.late ? 'var(--red)' : 'var(--accent)'}"></i></div></td></tr>`).join('')}</tbody></table>
    <p class="muted small">Cliquez sur une ligne pour afficher les tâches du responsable.</p></div></div>
    <div class="card"><div class="card-h">${ic('grid')} Par catégorie</div><div class="card-b">${Object.entries(cats).sort((a, b) => b[1] - a[1]).map(([c, n]) => `<div class="stat-row"><span>${esc(c)}</span><b>${n}</b></div>`).join('') || '<div class="empty">Aucune tâche ouverte.</div>'}</div></div></div>`;
  host.onclick = e => { const tr = e.target.closest('tr[data-resp]'); if (!tr) return; const st = UI.tbl.tasks = UI.tbl.tasks || { q: '', from: '', to: '', sort: 'echeance', dir: 1, arch: false, f: {}, limit: 150 }; st.f = { responsable: tr.dataset.resp === '(non attribuée)' ? '' : tr.dataset.resp }; UI.taskView = 'liste'; go('taches'); };
}
function renderValidations(host) {
  const list = recordsByKind('validation');
  host.innerHTML = `<div class="card"><div class="card-h">${ic('shield')} Dossiers en attente de validation hiérarchique <span class="badge k-violet">${list.length}</span></div><div class="card-b">${list.map(([c, r]) => liRec(c, r, esc(DEFS[c].label) + ' · en attente depuis le ' + esc(fmtD((r.updatedAt || '').slice(0, 10))) + ' (' + dDiff(today(), (r.updatedAt || today()).slice(0, 10)) + ' j)', 'violet')).join('') || '<div class="empty">Aucun dossier en attente de validation.</div>'}</div></div>
  <p class="muted small">La validation se saisit dans chaque fiche (statut). PILOT'COM ne valide ni ne signe aucun document automatiquement.</p>`;
  host.onclick = e => { const r = e.target.closest('[data-col][data-id]'); if (r) openRec(r.dataset.col, r.dataset.id); };
}

/* ---------- Passation de consignes & point de situation ---------- */
function renderPassation(host) {
  UI.pass = UI.pass || { from: today(), to: addDays(today(), 7) };
  const s = passationData(UI.pass.from, UI.pass.to);
  host.innerHTML = `<div class="notice">${ic('info')}<div>La passation de consignes synthétise automatiquement les dossiers non clôturés, les urgences et les échéances de la période d'absence. Le texte généré est modifiable avant impression ou enregistrement comme consigne.</div></div>
  <div class="toolbar"><div class="tb-l"><span class="per">Absence du <input type="date" data-k="from" value="${UI.pass.from}"> au <input type="date" data-k="to" value="${UI.pass.to}"></span></div><div class="tb-r"><button class="btn primary" data-gen>${ic('handover', 'sm')} Générer la passation</button><button class="btn" data-pt>${ic('file', 'sm')} Point de situation</button></div></div>
  <div class="grid g4"><div class="card kpi"><div class="l">Urgences / retards</div><div class="v">${s.urgent.length}</div></div><div class="card kpi"><div class="l">Échéances sur la période</div><div class="v">${s.ech.length}</div></div><div class="card kpi"><div class="l">Tâches non clôturées</div><div class="v">${s.open.length}</div></div><div class="card kpi"><div class="l">Validations attendues</div><div class="v">${s.valid.length}</div></div></div>`;
  host.onchange = e => { if (e.target.dataset.k) { UI.pass[e.target.dataset.k] = e.target.value; if (UI.pass.to >= UI.pass.from) renderPassation(host); } };
  $('[data-gen]', host).onclick = () => openDocGenerator({ tplKey: 'passation', from: UI.pass.from, to: UI.pass.to });
  $('[data-pt]', host).onclick = () => openDocGenerator({ tplKey: 'point', from: today(), to: addDays(today(), 14) });
}
function passationData(from, to) {
  const A = allAlerts();
  return {
    urgent: A.filter(a => a.sev === 'red' && a.type !== 'backup'),
    ech: agendaItems(from, to).filter(i => i.alert && !i.done && !i.virtual),
    open: DB.all('tasks').filter(t => !isDone('tasks', t)).sort((a, b) => String(a.echeance || '9').localeCompare(String(b.echeance || '9'))),
    valid: recordsByKind('validation'), waiting: recordsByKind('waiting'),
    meetings: agendaItems(from, to).filter(i => i.kind === 'meeting' && !i.done),
    consignes: DB.all('consignes').filter(c => c.statut === 'Active'),
  };
}
registerPage({
  id: 'coordination', label: 'Coordination du service', icon: 'users', group: 'Service', order: 30,
  count: () => cached('cnt.coord', () => recordsByKind('validation').length),
  kpi: () => ({ v: recordsByKind('validation').length, l: 'dossiers en attente de validation' }),
  tabs: [
    { id: 'charge', label: 'Charge de travail', icon: 'chart', render: renderCharge },
    { id: 'validations', label: 'Validations attendues', icon: 'shield', count: () => recordsByKind('validation').length, render: renderValidations },
    { id: 'consignes', label: 'Consignes', icon: 'flag', col: 'consignes' },
    { id: 'decisions', label: 'Décisions', icon: 'check', col: 'decisions' },
    { id: 'reunions', label: 'Réunions & CR', icon: 'users', col: 'reunions' },
    { id: 'demandes', label: 'Demandes des services', icon: 'msg', col: 'demandes', count: () => DB.all('demandes').filter(d => recKind('demandes', d) === 'todo').length },
    { id: 'passation', label: 'Passation & point de situation', icon: 'handover', render: renderPassation },
  ],
});
