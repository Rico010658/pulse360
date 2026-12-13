/* ==========================================================================
   Module 20 : registre du courrier (arrivée / départ) et suivi des messageries
   organiques (saisie manuelle, aucune connexion aux messageries institutionnelles).
   ========================================================================== */
function courrierNumber(r) {
  const fmt = S.settings.courrierFormat || '{SENS}-{AAAA}-{N:4}';
  const date = r.date || today(); const y = date.slice(0, 4), m = date.slice(5, 7);
  const sens = r.sens === 'Départ' ? 'D' : 'A';
  const build = n => fmt.replace(/\{SENS\}/g, sens).replace(/\{AAAA\}/g, y).replace(/\{AA\}/g, y.slice(2)).replace(/\{MM\}/g, m).replace(/\{N(?::(\d))?\}/g, (_, w) => String(n).padStart(+(w || 1), '0'));
  // Séquence annuelle par sens : on prend le plus grand numéro existant correspondant au format
  const scope = /\{MM\}/.test(fmt) ? date.slice(0, 7) : y; // séquence mensuelle si le format contient le mois
  const others = DB.all('courriers').filter(o => o.id !== r.id && o.sens === r.sens && (o.date || '').startsWith(scope));
  let n = others.length + 1; const used = new Set(DB.all('courriers').map(o => o.num));
  while (used.has(build(n))) n++;
  return build(n);
}
function lastContact(r) { const rl = (r.relances || []).map(x => x.ts.slice(0, 10)).sort().pop(); return [rl, r.dateDiffusion, r.date].filter(Boolean).sort().pop(); }
function needsRelance(col, r, days) {
  if (recKind(col, r) !== 'waiting') return false;
  const last = lastContact(r); return last && dDiff(today(), last) >= days;
}
DEFS.courriers = {
  label: 'Courrier', plural: 'Courriers', page: 'courrier', titleKey: 'objet', category: 'Courrier', newLabel: 'Enregistrer un courrier', agSrc: 'ech',
  title: r => (r.num ? r.num + ' — ' : '') + (r.objet || '(sans objet)'),
  statuses: [['Enregistré', 'todo'], ['À traiter', 'todo'], ['En cours', 'progress'], ['En attente de validation', 'validation'], ['En attente de réponse', 'waiting'], ['Traité', 'done'], ['Classé', 'archived']],
  fields: [
    { k: 'sens', l: 'Sens', t: 'select', opts: ['Arrivée', 'Départ'], req: true, def: 'Arrivée' },
    { k: 'num', l: "N° d'enregistrement", hint: 'Laissez vide : numéro généré automatiquement selon le format paramétré.' },
    { k: 'date', l: "Date de réception / d'envoi", t: 'date', req: true, def: () => today() },
    { k: 'statut', l: 'Statut', t: 'status', req: true },
    { k: 'objet', l: 'Objet', req: true, w: 'full' },
    { k: 'expediteur', l: 'Expéditeur', list2: 'services' },
    { k: 'destinataire', l: 'Destinataire', list2: 'services' },
    { k: 'service', l: 'Service concerné', t: 'select', list: 'services' },
    { k: 'reference', l: 'Référence (du courrier)' },
    { k: 'dateLimite', l: 'Date limite de réponse', t: 'date' },
    { k: 'reponseAttendue', l: 'Réponse attendue', t: 'bool', cb: 'Une réponse du destinataire est attendue (suivi des relances)' },
    { k: 'dateDiffusion', l: 'Date de diffusion', t: 'date' },
    { k: 'dateTraitement', l: 'Date de traitement', t: 'date' },
    { k: 'refArchivage', l: "Référence d'archivage" },
    { k: 'observations', l: 'Observations', t: 'textarea' },
    { k: 'relances', l: 'Relances effectuées', t: 'comments', hidden: true },
  ],
  virtual: { nbRel: { k: 'relances', l: 'Relances', cell: r => (r.relances || []).length ? `<span class="badge k-yellow">${r.relances.length}</span>` : '<span class="muted">—</span>', text: r => String((r.relances || []).length) } },
  cols: ['num', 'sens', 'date', 'objet', 'expediteur', 'destinataire', 'service', 'dateLimite', 'statut', 'nbRel'],
  filters: ['sens', 'statut', 'service'], dateKey: 'date', sort: 'date', due: ['dateLimite'], uniq: ['num'],
  ranges: [['date', 'dateTraitement', 'La date de traitement ne peut précéder la date du courrier'], ['date', 'dateDiffusion', 'La date de diffusion ne peut précéder la date du courrier']],
  beforeSave(r) {
    if (!r.num) r.num = courrierNumber(r);
    if (statusKind('courriers', r.statut) === 'done' && !r.dateTraitement) r.dateTraitement = today();
  },
  validate(r) { const e = []; if (r.num && DB.all('courriers').some(o => o.id !== r.id && o.num === r.num)) e.push(`Le numéro ${r.num} est déjà attribué.`); return { errors: e }; },
  dates: r => r.dateLimite ? [{ date: r.dateLimite, label: 'Réponse courrier ' + (r.num || '') + ' : ' + r.objet, alert: true }] : [],
  alerts(r) {
    const out = []; const d = +S.settings.alerts.courrierRelance || 10;
    if (needsRelance('courriers', r, d)) out.push({ type: 'noreply', sev: 'yellow', title: 'Relance à prévoir : ' + (r.num || '') + ' ' + r.objet, date: lastContact(r), detail: `Sans réponse depuis le ${fmtD(lastContact(r))} (${(r.relances || []).length} relance(s) effectuée(s))` });
    return out;
  },
  checks(r) { const o = []; if (statusKind('courriers', r.statut) === 'done' && !r.dateTraitement) o.push('Courrier traité sans date de traitement'); if (r.sens === 'Arrivée' && !r.service && !isDone('courriers', r)) o.push('Courrier arrivé non attribué à un service'); return o; },
  incomplete: r => r.reponseAttendue && !r.dateLimite ? ['date limite de réponse'] : [],
  onDuplicate(c) { c.num = ''; c.relances = []; c.statut = firstStatus('courriers', 'todo'); },
  actions: [
    { label: 'Relancer', icon: 'send', primary: true, show: r => recKind('courriers', r) === 'waiting', run: r => relanceRecord('courriers', r) },
    { label: 'Créer une tâche', icon: 'checksq', run: r => taskFromRecord('courriers', r, { titre: (r.sens === 'Arrivée' ? 'Traiter le courrier ' : 'Suivre le courrier ') + r.num + ' — ' + r.objet, echeance: r.dateLimite || addDays(today(), 7), refDoc: r.num }) },
    { label: 'Marquer comme traité', icon: 'check', show: r => !isDone('courriers', r), run: r => { DB.patch('courriers', r.id, { statut: firstStatus('courriers', 'done'), dateTraitement: r.dateTraitement || today() }, { action: 'Traitement' }); toast('Courrier marqué comme traité.'); rerender(); } },
    { label: 'Rédiger un document (bordereau, relance…)', icon: 'file', run: r => openDocFor('courriers', r) },
  ],
};
async function relanceRecord(col, r) {
  const v = await formDlg('Enregistrer une relance', [
    { k: 'mode', l: 'Mode de relance', t: 'select', opts: ['Message', 'Courrier', 'Téléphone', 'Entretien'], req: true, def: 'Message' },
    { k: 'note', l: 'Observation', t: 'text' },
    { k: 'doc', l: 'Préparer un message de relance', t: 'bool', cb: 'Ouvrir le modèle « Message de relance » prérempli', def: true },
  ], {}, { intro: `Dernier contact : <b>${esc(fmtD(lastContact(r)))}</b> — ${(r.relances || []).length} relance(s) déjà effectuée(s).` });
  if (!v) return;
  const c = clone(DB.get(col, r.id)); c.relances = (c.relances || []).concat([{ ts: nowStamp(), t: `Relance n°${(c.relances || []).length + 1} (${v.mode})${v.note ? ' — ' + v.note : ''}` }]);
  DB.update(col, c, { action: 'Relance' }); toast('Relance enregistrée.'); rerender();
  if (v.doc) openDocFor(col, c, 'relance');
}
/** Ouvre l'assistant de rédaction sur une fiche (défini dans le module Rédaction). */
function openDocFor(col, r, tplKey) { if (typeof openDocGenerator === 'function') openDocGenerator({ col, id: r.id, tplKey }); else toast("Module de rédaction indisponible.", 'warn'); }

registerPage({
  id: 'courrier', label: 'Courrier', icon: 'mail', group: 'Missions', order: 10,
  count: () => cached('cnt.courrier', () => allAlerts().filter(a => a.col === 'courriers' && (a.type === 'late' || a.type === 'noreply')).length),
  kpi: () => ({ v: DB.all('courriers').filter(r => !isDone('courriers', r)).length, l: 'courriers en cours de suivi' }),
  tabs: [
    { id: 'registre', label: 'Registre', icon: 'list', col: 'courriers' },
    { id: 'arrivees', label: 'Arrivées', col: 'courriers', opts: { key: 'cour-a', filter: r => r.sens === 'Arrivée', preset: () => ({ sens: 'Arrivée' }) } },
    { id: 'departs', label: 'Départs', col: 'courriers', opts: { key: 'cour-d', filter: r => r.sens === 'Départ', preset: () => ({ sens: 'Départ', reponseAttendue: true, statut: 'En attente de réponse' }) } },
    { id: 'relances', label: 'Relances & sans réponse', icon: 'send', count: () => allAlerts().filter(a => a.col === 'courriers' && a.type === 'noreply').length, notice: 'Courriers en attente de réponse. Une relance est proposée après le délai paramétré (Paramètres › Alertes et délais).', col: 'courriers', opts: { key: 'cour-r', filter: r => recKind('courriers', r) === 'waiting', noNew: true } },
    { id: 'echeances', label: 'Échéances de réponse', icon: 'calendar', col: 'courriers', opts: { key: 'cour-e', filter: r => r.dateLimite && !isDone('courriers', r), sort: 'dateLimite', dir: 1, noNew: true } },
  ],
});

/* ---------- Messageries organiques ---------- */
DEFS.messages = {
  label: 'Message organique', plural: 'Messages organiques', page: 'messages', titleKey: 'objet', category: 'Administratif', newLabel: 'Enregistrer un message', agSrc: 'ech',
  formNotice: "Saisie manuelle des seuls éléments de suivi. PILOT'COM ne se connecte à aucune messagerie et ne récupère aucun contenu automatiquement.",
  title: r => (r.refMessage ? r.refMessage + ' — ' : '') + (r.objet || '(sans objet)'),
  statuses: [['À traiter', 'todo'], ['En cours', 'progress'], ['Transmis pour attribution', 'waiting'], ['En attente de réponse', 'waiting'], ['En attente de validation', 'validation'], ['Traité', 'done'], ['Archivé', 'archived']],
  fields: [
    { k: 'dateReception', l: 'Date de réception', t: 'date', req: true, def: () => today() },
    { k: 'service', l: 'Service (classement)', t: 'select', list: 'services', req: true },
    { k: 'refMessage', l: 'Référence du message' },
    { k: 'expediteur', l: 'Émetteur', list2: 'services' },
    { k: 'objet', l: 'Objet', req: true, w: 'full' },
    { k: 'actionRequise', l: 'Action requise', t: 'textarea', rows: 2 },
    { k: 'statut', l: 'Statut', t: 'status', req: true },
    { k: 'echeance', l: 'Échéance', t: 'date' },
    { k: 'transmisA', l: 'Transmis à', list2: 'services' },
    { k: 'dateTransmission', l: 'Date de transmission', t: 'date' },
    { k: 'dateReponse', l: 'Date de réponse', t: 'date' },
    { k: 'refArchivage', l: "Référence d'archivage" },
    { k: 'observations', l: 'Observations / réponse apportée', t: 'textarea' },
    { k: 'relances', l: 'Relances', t: 'comments', hidden: true },
  ],
  cols: ['dateReception', 'refMessage', 'objet', 'service', 'transmisA', 'echeance', 'statut'],
  filters: ['statut', 'service'], dateKey: 'dateReception', sort: 'dateReception', due: ['echeance'],
  ranges: [['dateReception', 'dateTransmission', 'La transmission ne peut précéder la réception'], ['dateReception', 'dateReponse', 'La réponse ne peut précéder la réception']],
  beforeSave(r) { if (statusKind('messages', r.statut) === 'done' && !r.dateReponse) r.dateReponse = today(); },
  dates: r => r.echeance ? [{ date: r.echeance, label: 'Message : ' + r.objet, alert: true }] : [],
  alerts(r) {
    const d = +S.settings.alerts.messageRelance || 5; const last = [(r.relances || []).map(x => x.ts.slice(0, 10)).sort().pop(), r.dateTransmission, r.dateReception].filter(Boolean).sort().pop();
    if (recKind('messages', r) === 'waiting' && last && dDiff(today(), last) >= d) return [{ type: 'noreply', sev: 'yellow', title: 'Sans réponse : ' + r.objet, date: last, detail: `Transmis / en attente depuis le ${fmtD(last)}${r.transmisA ? ' — ' + r.transmisA : ''}` }];
    return [];
  },
  checks(r) { const o = []; if (r.transmisA && !r.dateTransmission) o.push('Message transmis sans date de transmission'); return o; },
  incomplete: r => r.actionRequise && !r.echeance && !isDone('messages', r) ? ['échéance de l’action requise'] : [],
  actions: [
    { label: 'Créer une tâche', icon: 'checksq', primary: true, show: r => !isDone('messages', r), run: r => taskFromRecord('messages', r, { titre: 'Message : ' + r.objet, description: r.actionRequise || '', echeance: r.echeance || addDays(today(), 3), refDoc: r.refMessage || '' }) },
    { label: 'Transmettre', icon: 'send', show: r => !isDone('messages', r), run: r => transmitMessage(r) },
    { label: 'Relancer', icon: 'postpone', show: r => recKind('messages', r) === 'waiting', run: r => relanceRecord('messages', r) },
    { label: 'Marquer comme traité', icon: 'check', show: r => !isDone('messages', r), run: r => { DB.patch('messages', r.id, { statut: firstStatus('messages', 'done'), dateReponse: r.dateReponse || today() }, { action: 'Traitement' }); toast('Message traité.'); rerender(); } },
  ],
};
async function transmitMessage(r) {
  const v = await formDlg('Transmettre le message', [{ k: 'transmisA', l: 'Transmis à', t: 'select', list: 'services', req: true }, { k: 'dateTransmission', l: 'Date de transmission', t: 'date', req: true }, { k: 'echeance', l: 'Réponse attendue pour le', t: 'date' }], { dateTransmission: today(), echeance: r.echeance });
  if (!v) return;
  DB.patch('messages', r.id, { ...v, statut: 'Transmis pour attribution' }, { action: 'Transmission' }); toast('Transmission enregistrée.'); rerender();
}
registerPage({
  id: 'messages', label: 'Messageries organiques', icon: 'msg', group: 'Missions', order: 11,
  notice: "Suivi administratif manuel des messages nécessitant une action. Aucune connexion aux messageries institutionnelles, aucune récupération automatique de contenu.",
  count: () => cached('cnt.msg', () => DB.all('messages').filter(r => recKind('messages', r) === 'todo').length),
  kpi: () => ({ v: DB.all('messages').filter(r => !isDone('messages', r)).length, l: 'messages à suivre' }),
  tabs: [
    { id: 'atraiter', label: 'À traiter', icon: 'flag', col: 'messages', opts: { key: 'msg-t', filter: r => !isDone('messages', r) } },
    { id: 'tous', label: 'Tous les messages', icon: 'list', col: 'messages' },
    { id: 'transmis', label: 'Transmissions & réponses', icon: 'send', col: 'messages', opts: { key: 'msg-tr', filter: r => !!r.transmisA, cols: ['dateReception', 'objet', 'transmisA', 'dateTransmission', 'echeance', 'dateReponse', 'statut'] } },
  ],
});
