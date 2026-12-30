/* ==========================================================================
   Module 22 : suivi administratif des hébergements (GAV, CSTAGN, stagiaires)
   et registre administratif des badges et télécommandes.
   ========================================================================== */
DEFS.heb_logements = {
  label: 'Logement', plural: 'Logements', page: 'hebergements', titleKey: 'reference', category: 'Hébergement', newLabel: 'Nouveau logement', agSrc: 'heb',
  title: r => (r.reference || '') + (r.type ? ' (' + r.type + ')' : ''),
  kindOf: r => r.etat === 'Hors service' ? 'archived' : 'progress',
  fields: [
    { k: 'reference', l: 'Référence du logement', req: true, ph: 'LOG-B2-04' },
    { k: 'type', l: 'Type', t: 'select', list: 'typesLogement' },
    { k: 'batiment', l: 'Bâtiment / localisation interne' },
    { k: 'categorie', l: 'Destination', t: 'select', opts: ['GAV', 'CSTAGN', 'Stagiaire', 'Mixte'] },
    { k: 'capacite', l: 'Capacité (personnes)', t: 'number', min: 1, def: 1 },
    { k: 'etat', l: 'État administratif', t: 'select', opts: ['Disponible', 'Travaux en cours', 'Hors service'], def: 'Disponible', req: true },
    { k: 'observations', l: 'Observations', t: 'textarea', rows: 2 },
  ],
  virtual: { occ: { k: '_occ', l: "Occupation aujourd'hui", nosort: true, cell: r => { const a = currentAttribution(r.id); return a ? `<span class="badge k-progress">Occupé · ${esc(a.beneficiaire)}</span>` : r.etat !== 'Disponible' ? `<span class="badge k-grey">${esc(r.etat)}</span>` : '<span class="badge k-done">Libre</span>'; }, text: r => { const a = currentAttribution(r.id); return a ? 'Occupé (' + a.beneficiaire + ')' : r.etat; } } },
  cols: ['reference', 'type', 'batiment', 'categorie', 'capacite', 'etat', 'occ'], filters: ['categorie', 'etat'], sort: 'reference', sortDir: 1, uniq: ['reference'],
  validate: r => ({ errors: DB.all('heb_logements').some(o => o.id !== r.id && o.reference === r.reference) ? ['Référence de logement déjà utilisée.'] : [] }),
  actions: [{ label: 'Nouvelle attribution', icon: 'key', primary: true, run: r => openForm('heb_attributions', null, { logement: r.id, categorie: r.categorie !== 'Mixte' ? r.categorie : '' }) }],
};
function currentAttribution(logId, day = today()) { return DB.all('heb_attributions').find(a => a.logement === logId && statusKind('heb_attributions', a.statut) !== 'cancel' && statusKind('heb_attributions', a.statut) !== 'done' && a.entree <= day && (!a.sortie || a.sortie >= day)); }
const attrInterval = x => [stamp(x.entree, '', 720), x.sortie ? stamp(x.sortie, '', 720) : stamp('2999-12-31', '', 0)]; // rotation possible le jour de sortie à midi
DEFS.heb_attributions = {
  label: "Attribution d'hébergement", plural: 'Attributions', page: 'hebergements', category: 'Hébergement', newLabel: 'Nouvelle demande / attribution', agSrc: 'heb',
  formNotice: "Identifier le bénéficiaire par un identifiant interne ou pseudonymisé (ex. GAV-2026-014). Ne saisir que les éléments administratifs nécessaires.",
  title: r => (DB.title('heb_logements', r.logement) || 'Logement ?') + ' — ' + (r.beneficiaire || '?'),
  statuses: [['Demande reçue', 'todo'], ['En attente de validation', 'validation'], ['Attribuée', 'progress'], ['Occupée', 'progress'], ['Restitution en cours', 'waiting'], ['Restituée / soldée', 'done'], ['Annulée', 'cancel']],
  fields: [
    { k: 'beneficiaire', l: 'Bénéficiaire (identifiant interne)', req: true, ph: 'STG-2026-031' },
    { k: 'categorie', l: 'Catégorie', t: 'select', list: 'categoriesHeb', req: true },
    { k: 'logement', l: 'Logement', t: 'ref', ref: 'heb_logements', refFilter: r => r.etat !== 'Hors service', req: true },
    { k: 'statut', l: 'Statut', t: 'status', req: true },
    { k: 'dateDemande', l: 'Date de la demande', t: 'date', def: () => today() },
    { k: 'service', l: 'Service demandeur', t: 'select', list: 'services' },
    { k: 'entree', l: "Date d'entrée", t: 'date', req: true }, { k: 'sortie', l: 'Date de sortie prévue', t: 'date', rec: true },
    { k: 'edlEntree', l: "État des lieux d'entrée (date)", t: 'date' }, { k: 'edlSortie', l: 'État des lieux de sortie (date)', t: 'date' },
    { k: 'clesRemises', l: 'Clés remises', t: 'bool', cb: 'Clés / moyens d’accès remis' }, { k: 'clesRestituees', l: 'Clés restituées', t: 'bool', cb: 'Clés / moyens d’accès restitués' },
    { k: 'regularisation', l: 'Échéance de régularisation', t: 'date', hint: 'Ex. : décision d’attribution, convention, avenant à produire.' },
    { k: 'pieces', l: 'Pièces du dossier', t: 'checklist', def: () => [{ t: "Demande d'hébergement", done: false }, { t: "Décision / fiche d'attribution", done: false }, { t: "État des lieux d'entrée signé", done: false }] },
    { k: 'observations', l: 'Observations', t: 'textarea', rows: 2 },
  ],
  cols: ['beneficiaire', 'categorie', 'logement', 'entree', 'sortie', 'regularisation', 'statut'], filters: ['statut', 'categorie', 'logement'], dateKey: 'entree', sort: 'entree', due: ['sortie', 'regularisation'],
  ranges: [['entree', 'sortie', 'La date de sortie doit suivre la date d’entrée'], ['entree', 'edlSortie', "L'état des lieux de sortie ne peut précéder l'entrée"]],
  validate(r) {
    const e = [];
    if (statusKind('heb_attributions', r.statut) !== 'cancel') {
      const o = overlapping('heb_attributions', r, x => x.logement, attrInterval, x => statusKind('heb_attributions', x.statut) === 'cancel');
      if (o.length) e.push(`Double attribution impossible : le logement est déjà attribué à ${o[0].beneficiaire} du ${fmtD(o[0].entree)} au ${fmtD(o[0].sortie) || '(sans date de sortie)'}.`);
      const l = DB.get('heb_logements', r.logement); if (l && l.etat === 'Hors service') e.push('Ce logement est hors service.');
    }
    return { errors: e, warnings: DB.get('heb_logements', r.logement)?.etat === 'Travaux en cours' ? ['Le logement est signalé « travaux en cours ».'] : [] };
  },
  beforeSave(r) { if (r.edlSortie && r.clesRestituees && statusKind('heb_attributions', r.statut) === 'waiting') r.statut = 'Restituée / soldée'; },
  dates(r) {
    const out = [{ date: r.entree, label: 'Entrée hébergement : ' + r.beneficiaire + ' (' + DB.title('heb_logements', r.logement) + ')', alert: statusKind('heb_attributions', r.statut) === 'todo' || statusKind('heb_attributions', r.statut) === 'validation' }];
    if (r.sortie) out.push({ date: r.sortie, label: 'Sortie / restitution : ' + r.beneficiaire + ' (' + DB.title('heb_logements', r.logement) + ')', alert: true, atype: 'restitution', soon: +S.settings.alerts.restitution || 7 });
    if (r.regularisation) out.push({ date: r.regularisation, label: 'Régularisation hébergement : ' + r.beneficiaire, alert: true });
    return out;
  },
  checks(r) { const o = []; const k = statusKind('heb_attributions', r.statut); if (k === 'progress' && r.entree <= today() && !r.edlEntree) o.push("Occupation sans état des lieux d'entrée"); if (k === 'done' && !r.clesRestituees) o.push('Dossier soldé sans restitution des clés'); if (k === 'done' && !r.edlSortie) o.push('Dossier soldé sans état des lieux de sortie'); return o; },
  incomplete: r => (r.pieces || []).filter(p => !p.done).map(p => p.t),
  onDuplicate(c) { c.statut = firstStatus('heb_attributions', 'todo'); c.edlEntree = ''; c.edlSortie = ''; c.clesRemises = false; c.clesRestituees = false; c.beneficiaire = ''; },
  actions: [
    { label: 'Enregistrer la restitution', icon: 'undo', primary: true, show: r => !isDone('heb_attributions', r), run: r => restitutionHeb(r) },
    { label: "Fiche d'attribution", icon: 'printer', run: r => openDocFor('heb_attributions', r, 'attribution') },
    { label: 'Fiche de restitution', icon: 'file', run: r => openDocFor('heb_attributions', r, 'restitution') },
    { label: 'Signaler une anomalie', icon: 'alert', run: r => openForm('heb_anomalies', null, { logement: r.logement }) },
  ],
};
async function restitutionHeb(r) {
  const v = await formDlg('Restitution du logement', [{ k: 'edlSortie', l: 'Date de l’état des lieux de sortie', t: 'date', req: true }, { k: 'clesRestituees', l: 'Clés', t: 'bool', cb: 'Clés / moyens d’accès restitués', def: true }, { k: 'anomalie', l: 'Anomalie constatée (facultatif)', t: 'textarea' }], { edlSortie: today() });
  if (!v) return;
  DB.update('heb_attributions', Object.assign(clone(r), { edlSortie: v.edlSortie, clesRestituees: v.clesRestituees, statut: v.clesRestituees ? 'Restituée / soldée' : 'Restitution en cours' }), { action: 'Restitution' });
  if (v.anomalie) DB.insert('heb_anomalies', { logement: r.logement, date: v.edlSortie, description: v.anomalie, statut: 'Signalée', origine: 'État des lieux de sortie — ' + r.beneficiaire });
  toast(v.clesRestituees ? 'Restitution enregistrée, dossier soldé.' : 'Restitution partielle : clés à récupérer.', v.clesRestituees ? 'ok' : 'warn'); rerender();
}
CONFLICT_RULES.push(() => pairOverlaps(DB.all('heb_attributions').filter(a => statusKind('heb_attributions', a.statut) !== 'cancel'), a => a.logement, attrInterval).map(([a, b]) => ({ title: 'Double attribution : ' + DB.title('heb_logements', a.logement), detail: `${a.beneficiaire} (${fmtD(a.entree)} → ${fmtD(a.sortie)}) et ${b.beneficiaire} (${fmtD(b.entree)} → ${fmtD(b.sortie)})`, date: b.entree, col: 'heb_attributions', id: b.id, items: [['heb_attributions', a.id], ['heb_attributions', b.id]] })));
DEFS.heb_anomalies = {
  label: 'Anomalie / intervention logement', plural: 'Anomalies & interventions (logements)', page: 'hebergements', category: 'Hébergement', newLabel: 'Signaler une anomalie', agSrc: 'heb',
  title: r => (DB.title('heb_logements', r.logement) || '?') + ' — ' + short(r.description, 60),
  statuses: [['Signalée', 'todo'], ['Intervention demandée', 'waiting'], ['En cours', 'progress'], ['Résolue', 'done']],
  fields: [
    { k: 'logement', l: 'Logement', t: 'ref', ref: 'heb_logements', req: true }, { k: 'date', l: 'Date du signalement', t: 'date', req: true, def: () => today() },
    { k: 'description', l: 'Description', t: 'textarea', req: true }, { k: 'intervention', l: 'Intervention nécessaire', t: 'textarea', rows: 2 },
    { k: 'prestataire', l: 'Service / prestataire sollicité' }, { k: 'statut', l: 'Statut', t: 'status', req: true },
    { k: 'echeance', l: 'Intervention attendue pour le', t: 'date' }, { k: 'dateResolution', l: 'Date de résolution', t: 'date' }, { k: 'origine', l: 'Origine' },
  ],
  cols: ['date', 'logement', 'description', 'prestataire', 'echeance', 'statut'], filters: ['statut', 'logement'], dateKey: 'date', sort: 'date', due: ['echeance'],
  ranges: [['date', 'dateResolution']],
  beforeSave(r) { if (statusKind('heb_anomalies', r.statut) === 'done' && !r.dateResolution) r.dateResolution = today(); },
  dates: r => r.echeance ? [{ date: r.echeance, label: 'Intervention logement : ' + DB.title('heb_logements', r.logement), alert: true }] : [],
  autoTasks: r => isDone('heb_anomalies', r) ? [] : [{ key: 'suivi', titre: 'Suivre l’intervention : ' + DB.title('heb_logements', r.logement) + ' — ' + short(r.description, 50), echeance: r.echeance || addDays(r.date, 7), categorie: 'Hébergement' }],
};
function renderHebOccupation(host) {
  UI.hebw = UI.hebw || addDays(today(), -7);
  const from = UI.hebw, n = 56, to = addDays(from, n - 1), days = rangeDays(from, to);
  const logs = DB.all('heb_logements').sort((a, b) => String(a.reference).localeCompare(b.reference));
  const atts = DB.all('heb_attributions').filter(a => statusKind('heb_attributions', a.statut) !== 'cancel' && a.entree <= to && (a.sortie || '9999') >= from);
  const col = a => { const k = statusKind('heb_attributions', a.statut); return k === 'done' ? '#7c8697' : k === 'todo' || k === 'validation' ? 'var(--violet)' : a.sortie && a.sortie < today() ? 'var(--red)' : 'var(--blue)'; };
  host.innerHTML = `<div class="cal-h"><button class="btn" data-m="-28">${ic('left', 'sm')}</button><button class="btn" data-m="0">Aujourd'hui</button><button class="btn" data-m="28">${ic('right', 'sm')}</button><h2>Occupation du ${fmtD(from)} au ${fmtD(to)}</h2><span class="legend"><span class="badge k-blue">Occupé</span><span class="badge k-violet">Demande / validation</span><span class="badge k-red">Sortie dépassée</span><span class="badge k-grey">Soldé</span></span></div>
  ${logs.length ? `<div class="tl"><div class="tl-grid" style="grid-template-columns:180px repeat(${n},minmax(16px,1fr))"><div class="tl-hd" style="position:sticky;left:0;z-index:4">Logement</div>${days.map(d => `<div class="tl-hd">${+d.slice(8)}</div>`).join('')}
    ${logs.map(l => `<div class="tl-lab" data-col="heb_logements" data-id="${esc(l.id)}">${esc(l.reference)} <span class="muted small">${esc(l.type || '')}</span></div>${days.map((d, i) => { const starts = atts.filter(a => a.logement === l.id && (a.entree === d || (i === 0 && a.entree < from))); return `<div class="tl-cell ${isWeekend(d) ? 'we' : ''} ${d === today() ? 'td' : ''}" data-log="${esc(l.id)}" data-d="${d}">${starts.map(a => { const s = Math.max(0, dDiff(a.entree, from)); const e = Math.min(n - 1, dDiff(a.sortie || to, from)); return `<div class="tl-bar" data-col="heb_attributions" data-id="${esc(a.id)}" style="left:2px;width:calc(${(e - s + 1) * 100}% - 4px);background:${col(a)}" title="${esc(a.beneficiaire + ' — ' + fmtD(a.entree) + ' → ' + (fmtD(a.sortie) || '?') + ' — ' + a.statut)}">${esc(a.beneficiaire)}</div>`; }).join('')}</div>`; }).join('')}`).join('')}</div></div><p class="muted small">Cliquez sur une case libre pour créer une attribution à cette date.</p>` : '<div class="empty">Aucun logement référencé.</div>'}`;
  $$('[data-m]', host).forEach(b => b.onclick = () => { UI.hebw = b.dataset.m === '0' ? addDays(today(), -7) : addDays(from, +b.dataset.m); renderHebOccupation(host); });
  host.onclick = e => { const x = e.target.closest('[data-col][data-id]'); if (x) { openRec(x.dataset.col, x.dataset.id); return; } const c = e.target.closest('[data-log]'); if (c) openForm('heb_attributions', null, { logement: c.dataset.log, entree: c.dataset.d }); };
}
registerPage({
  id: 'hebergements', label: 'Hébergements', icon: 'building', group: 'Missions', order: 13,
  sub: 'GAV, CSTAGN, stagiaires', notice: 'Suivi administratif uniquement. Les bénéficiaires sont désignés par un identifiant interne ou pseudonymisé.',
  count: () => cached('cnt.heb', () => allAlerts().filter(a => a.col && a.col.startsWith('heb_') && a.sev === 'red').length),
  kpi: () => ({ v: DB.all('heb_logements').filter(l => currentAttribution(l.id)).length + ' / ' + DB.all('heb_logements').length, l: 'logements occupés' }),
  tabs: [
    { id: 'attributions', label: 'Demandes & attributions', icon: 'key', col: 'heb_attributions' },
    { id: 'occupation', label: "Planning d'occupation", icon: 'timeline', render: renderHebOccupation },
    { id: 'logements', label: 'Logements', icon: 'building', col: 'heb_logements' },
    { id: 'restitutions', label: 'Restitutions attendues', icon: 'undo', col: 'heb_attributions', count: () => DB.all('heb_attributions').filter(a => !isDone('heb_attributions', a) && a.sortie && a.sortie <= addDays(today(), S.settings.alerts.restitution)).length, opts: { key: 'heb-r', noNew: true, sort: 'sortie', dir: 1, filter: a => !isDone('heb_attributions', a) && a.sortie && a.sortie <= addDays(today(), +S.settings.alerts.restitution || 7) } },
    { id: 'anomalies', label: 'Anomalies & interventions', icon: 'wrench', col: 'heb_anomalies' },
    { id: 'historique', label: 'Historique', icon: 'clock', render: h => renderHistoryFor(h, ['heb_logements', 'heb_attributions', 'heb_anomalies']) },
  ],
});
/** Historique filtré par collections (réutilisé par plusieurs modules). */
function renderHistoryFor(host, cols) {
  const list = S.history.filter(h => cols.includes(h.col)).slice(0, 400);
  host.innerHTML = `<div class="card"><div class="card-b hlist" style="max-height:none">${list.map(h => `<div class="hl" ${DB.get(h.col, h.id) ? `data-col="${esc(h.col)}" data-id="${esc(h.id)}" style="cursor:pointer"` : ''}><b>${esc(h.label)}</b> — ${esc(h.action)} · ${esc(DEFS[h.col].label)} · ${esc(fmtDT(h.ts))}${h.changes && h.changes.length ? '<div class="ch">' + h.changes.map(c => `${esc(c.f)} : « ${esc(c.a) || '∅'} » → « ${esc(c.b) || '∅'} »`).join('<br>') + '</div>' : ''}</div>`).join('') || '<div class="empty">Aucun historique.</div>'}</div></div>`;
  host.onclick = e => { const x = e.target.closest('[data-col][data-id]'); if (x) openRec(x.dataset.col, x.dataset.id); };
}

/* ---------- Badges et télécommandes ---------- */
DEFS.badges = {
  label: 'Dossier badge / télécommande', plural: 'Badges & télécommandes', page: 'badges', titleKey: 'reference', category: 'Logistique', newLabel: 'Nouveau dossier', agSrc: 'ech', noSecrets: true,
  formNotice: "Registre administratif : ne JAMAIS enregistrer de code d'accès, code PIN, secret d'authentification ou information technique permettant de contourner un contrôle d'accès.",
  title: r => (r.type || 'Équipement') + ' ' + (r.reference || '') + ' — ' + (r.titulaire || '?'),
  statuses: [['Demande reçue', 'todo'], ['En attente de validation', 'validation'], ['Validée — à remettre', 'progress'], ['Attribué', 'progress'], ['Restitution attendue', 'waiting'], ['Perte déclarée', 'waiting'], ['Remplacement en cours', 'progress'], ['Restitué / clos', 'done'], ['Refusée', 'cancel']],
  fields: [
    { k: 'reference', l: "Référence administrative de l'équipement", req: true, ph: 'BDG-0142', hint: "Numéro d'inventaire uniquement, jamais un code." },
    { k: 'type', l: 'Type', t: 'select', opts: ['Badge', 'Télécommande', 'Clé', 'Autre moyen d’accès'], req: true, def: 'Badge' },
    { k: 'titulaire', l: 'Titulaire (identifiant interne)', req: true },
    { k: 'service', l: 'Service', t: 'select', list: 'services' },
    { k: 'operation', l: 'Opération', t: 'select', opts: ['Première attribution', 'Restitution', 'Perte déclarée', 'Remplacement', 'Prolongation'], req: true, def: 'Première attribution' },
    { k: 'statut', l: 'Statut', t: 'status', req: true },
    { k: 'dateDemande', l: 'Date de la demande', t: 'date', def: () => today() },
    { k: 'dateValidation', l: 'Date de validation', t: 'date' }, { k: 'validePar', l: 'Validé par', t: 'select', list: 'responsables' },
    { k: 'dateAttribution', l: "Date d'attribution", t: 'date' }, { k: 'restitutionPrevue', l: 'Restitution prévue le', t: 'date' },
    { k: 'dateRestitution', l: 'Date de restitution effective', t: 'date' }, { k: 'remplacement', l: 'Référence de remplacement' },
    { k: 'regularisation', l: 'Échéance de régularisation', t: 'date', hint: 'Ex. : déclaration de perte, facturation, pièce manquante.' },
    { k: 'pieces', l: 'Pièces du dossier', t: 'checklist', def: () => [{ t: 'Demande signée', done: false }, { t: 'Visa hiérarchique', done: false }, { t: "Fiche d'attribution signée", done: false }] },
    { k: 'observations', l: 'Observations administratives', t: 'textarea', rows: 2 },
  ],
  cols: ['reference', 'type', 'titulaire', 'service', 'operation', 'restitutionPrevue', 'statut', 'pieces'], filters: ['statut', 'type', 'operation', 'service'], dateKey: 'dateDemande', sort: 'dateDemande', due: ['restitutionPrevue', 'regularisation'],
  ranges: [['dateDemande', 'dateAttribution', "L'attribution ne peut précéder la demande"], ['dateAttribution', 'dateRestitution', 'La restitution ne peut précéder l’attribution']],
  validate(r) {
    const e = [];
    const k = statusKind('badges', r.statut);
    if (r.statut === 'Attribué' && !r.dateAttribution) e.push("Indiquez la date d'attribution.");
    if (k === 'done' && r.operation !== 'Perte déclarée' && !r.dateRestitution) e.push('Indiquez la date de restitution effective pour clore le dossier.');
    const other = DB.all('badges').find(o => o.id !== r.id && o.reference === r.reference && ['Attribué', 'Restitution attendue'].includes(o.statut) && ['Attribué', 'Restitution attendue'].includes(r.statut));
    if (other) e.push(`L'équipement ${r.reference} est déjà attribué à ${other.titulaire}.`);
    return { errors: e, warnings: ['Attribué', 'Validée — à remettre'].includes(r.statut) && (r.pieces || []).some(p => !p.done) ? ['Dossier incomplet : des pièces sont manquantes.'] : [] };
  },
  beforeSave(r) { if (r.dateRestitution && ['Attribué', 'Restitution attendue'].includes(r.statut)) r.statut = 'Restitué / clos'; },
  dates(r) {
    const o = [];
    if (r.restitutionPrevue && !r.dateRestitution) o.push({ date: r.restitutionPrevue, label: 'Restitution ' + (r.type || '').toLowerCase() + ' ' + r.reference + ' (' + r.titulaire + ')', alert: true, atype: 'restitution', soon: +S.settings.alerts.restitution || 7 });
    if (r.regularisation) o.push({ date: r.regularisation, label: 'Régularisation dossier ' + r.reference, alert: true });
    return o;
  },
  incomplete: r => (r.pieces || []).filter(p => !p.done).map(p => p.t),
  checks(r) { const o = []; if (r.operation === 'Perte déclarée' && !r.regularisation && !isDone('badges', r)) o.push('Perte déclarée sans échéance de régularisation'); if (r.statut === 'Attribué' && !r.restitutionPrevue) o.push('Attribution sans date de restitution prévue'); return o; },
  onDuplicate(c) { c.statut = firstStatus('badges', 'todo'); c.dateRestitution = ''; c.pieces = (c.pieces || []).map(p => ({ t: p.t, done: false })); },
  actions: [
    { label: 'Valider la demande', icon: 'check', primary: true, show: r => recKind('badges', r) === 'validation' || r.statut === 'Demande reçue', run: async r => { const v = await formDlg('Validation hiérarchique', [{ k: 'validePar', l: 'Validé par', t: 'select', list: 'responsables', req: true }, { k: 'dateValidation', l: 'Date', t: 'date', req: true }], { dateValidation: today(), validePar: r.validePar }); if (!v) return; DB.update('badges', Object.assign(clone(r), v, { statut: 'Validée — à remettre' }), { action: 'Validation' }); toast('Demande validée (validation saisie manuellement).'); rerender(); } },
    { label: 'Enregistrer la remise', icon: 'key', show: r => r.statut === 'Validée — à remettre', run: async r => { const v = await formDlg("Remise de l'équipement", [{ k: 'dateAttribution', l: "Date d'attribution", t: 'date', req: true }, { k: 'restitutionPrevue', l: 'Restitution prévue le', t: 'date' }], { dateAttribution: today(), restitutionPrevue: r.restitutionPrevue }); if (!v) return; const c = Object.assign(clone(r), v, { statut: 'Attribué' }); const chk = validateRecord('badges', c); if (!chk.ok) { toast(chk.errors.concat(Object.values(chk.fieldErr)).join(' '), 'err', 6000); return; } DB.update('badges', c, { action: 'Remise' }); toast('Remise enregistrée.'); rerender(); } },
    { label: 'Enregistrer la restitution', icon: 'undo', show: r => ['Attribué', 'Restitution attendue'].includes(r.statut), run: async r => { const v = await formDlg('Restitution', [{ k: 'dateRestitution', l: 'Date de restitution', t: 'date', req: true }], { dateRestitution: today() }); if (!v) return; DB.update('badges', Object.assign(clone(r), v, { statut: 'Restitué / clos' }), { action: 'Restitution' }); toast('Restitution enregistrée.'); rerender(); } },
    { label: 'Déclarer une perte', icon: 'alert', show: r => ['Attribué', 'Restitution attendue'].includes(r.statut), run: r => { DB.update('badges', Object.assign(clone(r), { operation: 'Perte déclarée', statut: 'Perte déclarée', regularisation: r.regularisation || addDays(today(), 15) }), { action: 'Déclaration de perte' }); toast('Perte déclarée : échéance de régularisation à J+15.', 'warn'); rerender(); } },
    { label: 'Créer le dossier de remplacement', icon: 'refresh', show: r => r.statut === 'Perte déclarée', run: r => openForm('badges', null, { type: r.type, titulaire: r.titulaire, service: r.service, operation: 'Remplacement', observations: 'Remplacement de ' + r.reference }) },
  ],
};
registerPage({
  id: 'badges', label: 'Badges & télécommandes', icon: 'key', group: 'Missions', order: 14,
  notice: "Registre administratif uniquement : aucun code d'accès, code PIN ou secret d'authentification ne doit être saisi (contrôle automatique à l'enregistrement).", noticeType: 'warn',
  count: () => cached('cnt.bdg', () => allAlerts().filter(a => a.col === 'badges' && (a.type === 'restitution' || a.type === 'late') && a.sev === 'red').length),
  kpi: () => ({ v: DB.all('badges').filter(b => b.statut === 'Attribué' || b.statut === 'Restitution attendue').length, l: 'équipements attribués' }),
  tabs: [
    { id: 'dossiers', label: 'Dossiers en cours', icon: 'list', col: 'badges', opts: { key: 'bdg-o', filter: r => !isDone('badges', r) } },
    { id: 'registre', label: 'Registre complet', icon: 'book', col: 'badges' },
    { id: 'restitutions', label: 'Restitutions attendues', icon: 'undo', col: 'badges', count: () => allAlerts().filter(a => a.col === 'badges' && a.type === 'restitution').length, opts: { key: 'bdg-r', noNew: true, sort: 'restitutionPrevue', dir: 1, filter: r => r.restitutionPrevue && !r.dateRestitution && !isArchived('badges', r) } },
    { id: 'incomplets', label: 'Dossiers incomplets', icon: 'alert', col: 'badges', count: () => DB.all('badges').filter(r => !isDone('badges', r) && (r.pieces || []).some(p => !p.done)).length, opts: { key: 'bdg-i', noNew: true, filter: r => !isDone('badges', r) && (r.pieces || []).some(p => !p.done) } },
    { id: 'historique', label: 'Historique', icon: 'clock', render: h => renderHistoryFor(h, ['badges']) },
  ],
});
