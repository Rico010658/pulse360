/* ==========================================================================
   Module 10 : gestion centralisée des tâches (liste, Kanban, calendrier, chronologie).
   ========================================================================== */
const DEFAULT_TASK_TEMPLATES = [
  { name: 'Préparation réunion de section', titre: 'Préparer la réunion de section', categorie: 'Management', priorite: 'Normale', duree: 5, checklist: ["Arrêter l'ordre du jour", 'Réserver la salle', 'Envoyer la convocation', 'Préparer les documents'] },
  { name: 'Réponse à un courrier', titre: 'Rédiger la réponse au courrier', categorie: 'Courrier', priorite: 'Haute', duree: 10, checklist: ['Analyser la demande', 'Recueillir les éléments', 'Rédiger le projet', 'Soumettre à la signature'] },
  { name: 'Accueil stagiaire (hébergement)', titre: "Organiser l'hébergement du stagiaire", categorie: 'Hébergement', priorite: 'Normale', duree: 7, checklist: ["Vérifier la disponibilité", "Établir la fiche d'attribution", "Planifier l'état des lieux d'entrée", 'Remettre les clés et badges'] },
];
const DEFAULT_CHECKLISTS = [
  { name: 'Contrôle sécurité incendie', items: ['Extincteurs présents et vérifiés', 'Issues de secours dégagées', 'Éclairage de sécurité fonctionnel', 'Consignes affichées', 'Registre de sécurité à jour'] },
  { name: 'État des lieux logement', items: ['Relevé des compteurs', 'État des murs et sols', 'Équipements de cuisine', 'Sanitaires', 'Remise / restitution des clés'] },
  { name: 'Contrôle véhicule', items: ['Niveaux', 'Pneumatiques', 'Éclairage', 'Carnet de bord renseigné', 'Propreté intérieure', 'Lot de bord complet'] },
  { name: 'Dossier badge complet', items: ['Demande signée', 'Visa hiérarchique', "Fiche d'attribution signée"] },
];
const PRIO_W = { Urgente: 4, Haute: 3, Normale: 2, Basse: 1 };

DEFS.tasks = {
  label: 'Tâche', plural: 'Tâches', page: 'taches', titleKey: 'titre', category: 'Divers', newLabel: 'Nouvelle tâche', agSrc: 'task',
  title: r => r.titre || '(sans titre)',
  statuses: [['À faire', 'todo'], ['En cours', 'progress'], ['En attente de validation', 'validation'], ['En attente de réponse', 'waiting'], ['Terminée', 'done'], ['Archivée', 'archived']],
  fields: [
    { k: 'titre', l: 'Intitulé', req: true, w: 'full' },
    { k: 'description', l: 'Description', t: 'textarea' },
    { k: 'categorie', l: 'Catégorie', t: 'select', list: 'categories' },
    { k: 'module', l: 'Module associé', t: 'module' },
    { k: 'priorite', l: 'Priorité', t: 'select', list: 'priorites', def: 'Normale', req: true },
    { k: 'statut', l: 'Statut', t: 'status', req: true },
    { k: 'responsable', l: 'Responsable', t: 'select', list: 'responsables' },
    { k: 'avancement', l: 'Avancement', t: 'percent', def: 0 },
    { k: 'debut', l: 'Date de début', t: 'date' },
    { k: 'echeance', l: "Date d'échéance", t: 'date', rec: true },
    { k: 'relance', l: 'Date de relance', t: 'date' },
    { k: 'recurrence', l: 'Récurrence', t: 'recurrence', hint: 'À la clôture, la prochaine occurrence est créée automatiquement.' },
    { k: 'refDoc', l: 'Référence documentaire', ph: 'N° de dossier, référence courrier…' },
    { k: 'createdInfo', l: 'Date de création', t: 'info', hidden: true },
    { k: 'sousTaches', l: 'Sous-tâches', t: 'checklist' },
    { k: 'checklist', l: 'Liste de contrôle', t: 'checklist' },
    { k: 'commentaires', l: 'Commentaires', t: 'comments' },
  ],
  virtual: { created: { k: 'createdAt', l: 'Créée le', cell: r => esc(fmtD((r.createdAt || '').slice(0, 10))), text: r => fmtD((r.createdAt || '').slice(0, 10)) } },
  cols: ['titre', 'categorie', 'responsable', 'priorite', 'echeance', 'statut', 'avancement', 'created'],
  filters: ['statut', 'priorite', 'responsable', 'categorie'],
  dateKey: 'echeance', sort: 'echeance', sortDir: 1, due: ['echeance'],
  ranges: [['debut', 'echeance', "L'échéance doit être postérieure ou égale à la date de début"]],
  beforeSave(r, old) {
    const k = statusKind('tasks', r.statut);
    if (k === 'done') { r.avancement = 100; if (!r.closedAt) r.closedAt = today(); }
    else if (k !== 'archived') { r.closedAt = ''; }
    const st = (r.sousTaches || []).concat(r.checklist || []);
    if (k !== 'done' && st.length && (!old || JSON.stringify(old.sousTaches) !== JSON.stringify(r.sousTaches) || JSON.stringify(old.checklist) !== JSON.stringify(r.checklist)) && (r.avancement === old?.avancement || !old)) {
      r.avancement = Math.round(st.filter(i => i.done).length / st.length * 100 / 5) * 5;
    }
  },
  afterSave(r, old) {
    // Récurrence : création de l'occurrence suivante à la clôture
    if (statusKind('tasks', r.statut) === 'done' && r.recurrence && !r.recSpawned && (!old || statusKind('tasks', old.statut) !== 'done')) {
      r.recSpawned = true;
      const base = r.echeance || today(); const nxt = nextOcc(base, r.recurrence);
      const n = clone(r); delete n.id; delete n.createdAt; delete n.updatedAt; delete n.closedAt; delete n.recSpawned; delete n.link;
      n.echeance = nxt; n.debut = r.debut ? addDays(r.debut, dDiff(nxt, base)) : ''; n.relance = '';
      n.statut = firstStatus('tasks', 'todo'); n.avancement = 0; n.commentaires = [];
      n.sousTaches = (r.sousTaches || []).map(i => ({ t: i.t, done: false })); n.checklist = (r.checklist || []).map(i => ({ t: i.t, done: false }));
      DB.insert('tasks', n, { action: 'Création (récurrence)' });
      toast('Tâche récurrente : prochaine occurrence créée pour le ' + fmtD(nxt) + '.', 'info');
    }
  },
  onDuplicate(c) { c.statut = firstStatus('tasks', 'todo'); c.avancement = 0; c.commentaires = []; c.sousTaches = (c.sousTaches || []).map(i => ({ t: i.t, done: false })); c.checklist = (c.checklist || []).map(i => ({ t: i.t, done: false })); },
  dates(r) {
    const out = [];
    if (r.echeance) out.push({ date: r.echeance, label: 'Tâche : ' + r.titre, alert: true });
    if (r.recurrence && r.echeance && !isDone('tasks', r)) { const n = nextOcc(r.echeance, r.recurrence); if (n) out.push({ date: n, rec: r.recurrence, label: '↻ ' + r.titre + ' (occurrence prévue)', virtual: true }); }
    return out;
  },
  alerts(r, t) {
    const out = [];
    if (r.relance && r.relance <= t && !isDone('tasks', r)) out.push({ type: 'reminder', sev: 'yellow', title: 'Relance prévue : ' + r.titre, date: r.relance, detail: 'Date de relance : ' + fmtD(r.relance) });
    if (statusKind('tasks', r.statut) === 'waiting') out.push({ type: 'noreply', sev: 'yellow', title: 'En attente de réponse : ' + r.titre, date: (r.updatedAt || '').slice(0, 10), detail: 'Depuis le ' + fmtD((r.updatedAt || '').slice(0, 10)) });
    return out;
  },
  checks(r) {
    const out = [];
    if (statusKind('tasks', r.statut) === 'done' && (r.sousTaches || []).some(i => !i.done)) out.push('Tâche terminée alors que des sous-tâches restent ouvertes');
    if (!r.echeance && ['Urgente', 'Haute'].includes(r.priorite) && !isDone('tasks', r)) out.push('Tâche prioritaire sans date d’échéance');
    if (!r.responsable && !isDone('tasks', r)) out.push('Tâche sans responsable désigné');
    return out;
  },
  actions: [
    { label: 'Clôturer', icon: 'check', primary: true, show: r => !isDone('tasks', r), run: r => closeTask(r) },
    { label: 'Reporter', icon: 'postpone', show: r => !isDone('tasks', r), run: r => postponeTask(r) },
    { label: 'Déléguer', icon: 'delegate', show: r => !isDone('tasks', r), run: r => delegateTask(r) },
    { label: 'Archiver', icon: 'archive', show: r => !isArchived('tasks', r), run: r => { DB.patch('tasks', r.id, { statut: firstStatus('tasks', 'archived') }, { action: 'Archivage' }); toast('Tâche archivée.'); rerender(); } },
    { label: 'Réactiver', icon: 'undo', show: r => isDone('tasks', r), run: r => { DB.patch('tasks', r.id, { statut: firstStatus('tasks', 'progress') }, { action: 'Réactivation' }); toast('Tâche réactivée.'); rerender(); } },
  ],
};
function closeTask(r) {
  const c = clone(r); c.statut = firstStatus('tasks', 'done'); c.avancement = 100; c.closedAt = today();
  DB.update('tasks', c, { action: 'Clôture' }); toast('Tâche clôturée.'); rerender();
}
async function postponeTask(r) {
  const base = r.echeance && r.echeance > today() ? r.echeance : today();
  const v = await formDlg('Reporter la tâche', [
    { k: 'echeance', l: 'Nouvelle échéance', t: 'date', req: true },
    { k: 'motif', l: 'Motif du report', t: 'text' },
  ], { echeance: addDays(base, 7) }, { intro: `Échéance actuelle : <b>${esc(fmtD(r.echeance) || 'non définie')}</b>. Raccourcis : +7 jours proposé par défaut.` });
  if (!v) return;
  const c = clone(r); c.echeance = v.echeance; if (c.debut && c.debut > v.echeance) c.debut = v.echeance;
  c.commentaires = (c.commentaires || []).concat([{ ts: nowStamp(), t: `Reportée du ${fmtD(r.echeance) || '—'} au ${fmtD(v.echeance)}${v.motif ? ' — motif : ' + v.motif : ''}` }]);
  DB.update('tasks', c, { action: 'Report' }); toast('Tâche reportée au ' + fmtD(v.echeance) + '.'); rerender();
}
async function delegateTask(r) {
  const v = await formDlg('Déléguer la tâche', [
    { k: 'responsable', l: 'Nouveau responsable', t: 'select', list: 'responsables', req: true },
    { k: 'consigne', l: 'Consigne de délégation', t: 'textarea' },
  ], { responsable: '' });
  if (!v) return;
  const c = clone(r); c.responsable = v.responsable;
  c.commentaires = (c.commentaires || []).concat([{ ts: nowStamp(), t: `Déléguée de « ${r.responsable || 'non attribuée'} » à « ${v.responsable} »${v.consigne ? ' — ' + v.consigne : ''}` }]);
  DB.update('tasks', c, { action: 'Délégation' }); toast('Tâche déléguée à ' + v.responsable + '.'); rerender();
}
async function newTaskFromTemplate() {
  const T = S.settings.taskTemplates; if (!T.length) { toast('Aucun modèle de tâche : créez-en dans Paramètres.', 'info'); return; }
  const v = await formDlg('Nouvelle tâche depuis un modèle', [{ k: 'i', l: 'Modèle', t: 'select', opts: T.map((t, i) => [String(i), t.name]), req: true }, { k: 'debut', l: 'Date de début', t: 'date', def: today() }]);
  if (!v) return; const t = T[+v.i];
  openForm('tasks', null, { titre: t.titre, description: t.description || '', categorie: t.categorie || '', priorite: t.priorite || 'Normale', debut: v.debut || today(), echeance: addDays(v.debut || today(), +t.duree || 7), checklist: (t.checklist || []).map(x => ({ t: x, done: false })) });
}
/** Création d'une tâche à partir d'une fiche d'un autre module (lien conservé). */
function taskFromRecord(col, r, preset = {}) {
  const def = DEFS[col];
  openForm('tasks', null, Object.assign({ titre: 'Traiter : ' + def.title(r), categorie: def.category || 'Divers', module: def.page, refDoc: r.num || r.reference || r.refMessage || '', linkCol: col, linkId: r.id, link: col + ':' + r.id + ':manuel:' + uid() }, preset));
}

/* ---------- Page Tâches ---------- */
registerPage({
  id: 'taches', label: 'Tâches', icon: 'checksq', group: 'Pilotage', order: 5,
  kpi: () => ({ v: DB.all('tasks').filter(t => !isDone('tasks', t)).length, l: 'tâches ouvertes' }),
  count: () => cached('cnt.tasks', () => DB.all('tasks').filter(t => !isDone('tasks', t) && t.echeance && t.echeance < today()).length),
  render(c) {
    const open = DB.all('tasks').filter(t => !isDone('tasks', t));
    const late = open.filter(t => t.echeance && t.echeance < today()).length;
    c.innerHTML = pageHeader(this, `${open.length} ouverte(s) · ${late} en retard`, `
      <div class="seg" role="tablist">${[['liste', 'list', 'Liste'], ['kanban', 'kanban', 'Kanban'], ['calendrier', 'calendar', 'Calendrier'], ['chrono', 'timeline', 'Chronologie']].map(([k, i, l]) => `<button data-v="${k}" class="${UI.taskView === k ? 'on' : ''}">${ic(i, 'sm')} ${l}</button>`).join('')}</div>
      <button class="btn" data-tpl>${ic('copy', 'sm')} Depuis un modèle</button><button class="btn primary" data-new>${ic('plus', 'sm')} Nouvelle tâche</button>`) + '<div id="tv"></div>';
    $$('[data-v]', c).forEach(b => b.onclick = () => { UI.taskView = b.dataset.v; render(); });
    $('[data-new]', c).onclick = () => openForm('tasks');
    $('[data-tpl]', c).onclick = newTaskFromTemplate;
    const tv = $('#tv', c);
    if (UI.taskView === 'kanban') renderKanban(tv);
    else if (UI.taskView === 'calendrier') renderTaskCalendar(tv);
    else if (UI.taskView === 'chrono') renderTaskTimeline(tv);
    else tableView(tv, 'tasks', { noNew: true });
  },
});
function taskCardHTML(t) {
  const dc = dueClass(t.echeance, isDone('tasks', t));
  return `<div class="kc" draggable="true" data-id="${esc(t.id)}"><div class="kt">${esc(t.titre)}</div><div class="km">
    <span class="prio prio-${esc(t.priorite)}">${esc(t.priorite || '')}</span>
    ${t.echeance ? `<span class="${dc}">${ic('calendar', 'sm')} ${esc(fmtD(t.echeance))}</span>` : ''}
    ${t.responsable ? `<span>${ic('users', 'sm')} ${esc(t.responsable)}</span>` : ''}
    ${t.linkCol ? `<span title="Générée automatiquement">${ic('refresh', 'sm')}</span>` : ''}</div>
    ${t.avancement ? `<div class="pbar" style="margin-top:6px"><i style="width:${+t.avancement}%"></i></div>` : ''}</div>`;
}
function renderKanban(host) {
  const sts = statusList('tasks').filter(s => s.k !== 'archived' && s.k !== 'cancel');
  const all = DB.all('tasks').filter(t => !isArchived('tasks', t));
  const doneLimit = addDays(today(), -30);
  host.innerHTML = `<div class="notice">${ic('info')}<div>Glissez-déposez une carte pour changer son statut. Les tâches terminées depuis plus de 30 jours sont masquées (consultables en vue Liste).</div></div>
  <div class="kanban">${sts.map(s => { const list = all.filter(t => t.statut === s.l && !(s.k === 'done' && (t.closedAt || '9') < doneLimit)).sort((a, b) => (PRIO_W[b.priorite] || 0) - (PRIO_W[a.priorite] || 0) || String(a.echeance || '9').localeCompare(String(b.echeance || '9')));
    return `<div class="kcol" data-st="${esc(s.l)}"><h4><span class="badge k-${s.k}">${esc(s.l)}</span><span class="muted" style="margin-left:auto">${list.length}</span></h4><div class="kl">${list.map(taskCardHTML).join('') || '<div class="empty">—</div>'}</div></div>`; }).join('')}</div>`;
  host.addEventListener('click', e => { const k = e.target.closest('.kc'); if (k) openForm('tasks', k.dataset.id); });
  host.addEventListener('dragstart', e => { const k = e.target.closest('.kc'); if (k) { e.dataTransfer.setData('text/plain', k.dataset.id); e.dataTransfer.effectAllowed = 'move'; } });
  host.addEventListener('dragover', e => { const col = e.target.closest('.kcol'); if (col) { e.preventDefault(); $$('.kcol', host).forEach(x => x.classList.toggle('over', x === col)); } });
  host.addEventListener('dragleave', e => { if (!e.relatedTarget || !host.contains(e.relatedTarget)) $$('.kcol', host).forEach(x => x.classList.remove('over')); });
  host.addEventListener('drop', e => {
    const col = e.target.closest('.kcol'); if (!col) return; e.preventDefault();
    const id = e.dataTransfer.getData('text/plain'); const t = DB.get('tasks', id); if (!t || t.statut === col.dataset.st) { rerender(); return; }
    DB.update('tasks', Object.assign(clone(t), { statut: col.dataset.st }), { action: 'Changement de statut' });
    toast('Statut : ' + col.dataset.st); rerender();
  });
}
function renderTaskCalendar(host) {
  UI.tcal = UI.tcal || today();
  const m0 = startOfMonth(UI.tcal), m1 = endOfMonth(UI.tcal); const from = startOfWeek(m0); const days = rangeDays(from, addDays(startOfWeek(m1), 6));
  const tasks = DB.all('tasks').filter(t => t.echeance && t.echeance >= from && !isArchived('tasks', t));
  const d = pd(m0);
  host.innerHTML = `<div class="cal-h no-print"><button class="btn" data-m="-1">${ic('left', 'sm')}</button><button class="btn" data-m="0">Aujourd'hui</button><button class="btn" data-m="1">${ic('right', 'sm')}</button><h2>${MOIS[d.getMonth()]} ${d.getFullYear()}</h2><span class="muted small">Tâches positionnées à leur date d'échéance · cliquez sur « + » pour créer une tâche à cette date.</span></div>
  <div class="month">${['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'].map(x => `<div class="dh">${x}</div>`).join('')}
  ${days.map(day => `<div class="dc ${day.slice(0, 7) !== m0.slice(0, 7) ? 'out' : ''} ${isWeekend(day) ? 'we' : ''} ${day === today() ? 'td' : ''}"><span class="dn">${+day.slice(8)}</span><button class="add" data-add="${day}" title="Nouvelle tâche">${ic('plus', 'sm')}</button>
    ${tasks.filter(t => t.echeance === day).map(t => `<div class="ev src-task ${dueClass(t.echeance, isDone('tasks', t)) === 'due-late' ? 'late' : ''} ${isDone('tasks', t) ? 'done' : ''}" data-id="${esc(t.id)}" title="${esc(t.titre)}">${esc(t.titre)}</div>`).join('')}</div>`).join('')}</div>`;
  $$('[data-m]', host).forEach(b => b.onclick = () => { UI.tcal = b.dataset.m === '0' ? today() : addMonths(m0, +b.dataset.m); renderTaskCalendar(host); });
  host.onclick = e => { const a = e.target.closest('[data-add]'); if (a) { openForm('tasks', null, { echeance: a.dataset.add }); return; } const ev = e.target.closest('[data-id]'); if (ev) openForm('tasks', ev.dataset.id); };
}
function renderTaskTimeline(host) {
  UI.tline = UI.tline || addDays(today(), -7);
  const from = UI.tline, n = 42, to = addDays(from, n - 1), days = rangeDays(from, to);
  const tasks = DB.all('tasks').filter(t => !isArchived('tasks', t) && (t.echeance || t.debut)).map(t => ({ t, a: t.debut || t.echeance, b: t.echeance || t.debut })).filter(x => x.a <= to && x.b >= from).sort((x, y) => x.a.localeCompare(y.a));
  const color = t => { const k = statusKind('tasks', t.statut); if (k === 'done') return 'var(--green)'; if (dueClass(t.echeance, false) === 'due-late') return 'var(--red)'; if (dueClass(t.echeance, false) === 'due-soon') return 'var(--orange)'; return { validation: 'var(--violet)', waiting: '#b08900', progress: 'var(--blue)' }[k] || '#5a6f99'; };
  host.innerHTML = `<div class="cal-h no-print"><button class="btn" data-m="-14">${ic('left', 'sm')}</button><button class="btn" data-m="0">Aujourd'hui</button><button class="btn" data-m="14">${ic('right', 'sm')}</button><h2>Du ${fmtD(from)} au ${fmtD(to)}</h2><span class="legend"><span class="badge k-red">En retard</span><span class="badge k-orange">Échéance proche</span><span class="badge k-blue">En cours</span><span class="badge k-violet">Validation</span><span class="badge k-yellow">Attente réponse</span><span class="badge k-green">Terminée</span></span></div>
  <div class="tl"><div class="tl-grid" style="grid-template-columns:260px repeat(${n},minmax(22px,1fr))">
    <div class="tl-hd" style="position:sticky;left:0;z-index:2">Tâche (début → échéance)</div>${days.map(d => `<div class="tl-hd">${+d.slice(8)}<br>${['D', 'L', 'M', 'M', 'J', 'V', 'S'][pd(d).getDay()]}</div>`).join('')}
    ${tasks.map(({ t, a, b }) => { const s = Math.max(0, dDiff(a, from)), e = Math.min(n - 1, dDiff(b, from));
      return `<div class="tl-lab" data-id="${esc(t.id)}" title="${esc(t.titre)}">${esc(t.titre)}</div>${days.map((d, i) => `<div class="tl-cell ${isWeekend(d) ? 'we' : ''} ${d === today() ? 'td' : ''}">${i === s ? `<div class="tl-bar" data-id="${esc(t.id)}" style="left:2px;width:calc(${(e - s + 1) * 100}% - 4px);background:${color(t)}" title="${esc(t.titre + ' — ' + fmtD(a) + ' → ' + fmtD(b))}">${esc(t.titre)}</div>` : ''}</div>`).join('')}`; }).join('')}
  </div></div>${tasks.length ? '' : '<div class="empty">Aucune tâche datée sur cette période.</div>'}`;
  $$('[data-m]', host).forEach(b => b.onclick = () => { UI.tline = b.dataset.m === '0' ? addDays(today(), -7) : addDays(from, +b.dataset.m); renderTaskTimeline(host); });
  host.onclick = e => { const x = e.target.closest('[data-id]'); if (x) openForm('tasks', x.dataset.id); };
}
