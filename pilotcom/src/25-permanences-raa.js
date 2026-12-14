/* ==========================================================================
   Module 25 : préparation et suivi administratif des permanences (bureau
   d'accueil) et registre complémentaire des actes administratifs (RAA).
   ========================================================================== */
DEFS.perm_personnel = {
  label: 'Personnel de permanence', plural: 'Personnels de permanence', page: 'permanences', titleKey: 'libelle', category: 'Permanences', newLabel: 'Ajouter un personnel', agSrc: 'perm',
  formNotice: 'Identifiant interne et informations strictement utiles à la répartition des permanences.',
  title: r => (r.identifiant ? r.identifiant + ' — ' : '') + (r.libelle || ''),
  kindOf: r => r.actif === false ? 'archived' : 'progress',
  fields: [{ k: 'identifiant', l: 'Identifiant interne', req: true }, { k: 'libelle', l: "Nom d'usage / libellé", req: true }, { k: 'service', l: 'Service', t: 'select', list: 'services' }, { k: 'actif', l: 'Participe aux permanences', t: 'bool', def: true }, { k: 'observations', l: 'Observations', t: 'textarea', rows: 2 }],
  cols: ['identifiant', 'libelle', 'service', 'actif'], sort: 'identifiant', sortDir: 1, uniq: ['identifiant'],
  validate: r => ({ errors: DB.all('perm_personnel').some(o => o.id !== r.id && o.identifiant === r.identifiant) ? ['Identifiant déjà utilisé.'] : [] }),
};
DEFS.perm_indispos = {
  label: 'Indisponibilité', plural: 'Indisponibilités', page: 'permanences', category: 'Permanences', newLabel: 'Nouvelle indisponibilité', agSrc: 'perm',
  title: r => (DB.title('perm_personnel', r.personnel) || '?') + ' — du ' + fmtD(r.debut) + ' au ' + fmtD(r.fin),
  fields: [{ k: 'personnel', l: 'Personnel', t: 'ref', ref: 'perm_personnel', req: true }, { k: 'debut', l: 'Du', t: 'date', req: true }, { k: 'fin', l: 'Au', t: 'date', req: true }, { k: 'motif', l: 'Type', t: 'select', list: 'typesAbsence', hint: 'Aucun motif personnel ou médical.' }],
  cols: ['personnel', 'debut', 'fin', 'motif'], filters: ['personnel'], dateKey: 'debut', sort: 'debut', ranges: [['debut', 'fin']],
  dates: r => [{ date: r.debut, endDate: r.fin, label: 'Indisponible : ' + (DB.title('perm_personnel', r.personnel) || '?') }],
};
const permOverlap = (a, b) => a.date === b.date && (a.poste || '') === (b.poste || '') && (a.creneau === b.creneau || a.creneau === 'Journée' || b.creneau === 'Journée');
const permActive = p => statusKind('permanences', p.statut) !== 'cancel';
function indispoOf(pid, date) { return DB.all('perm_indispos').find(i => i.personnel === pid && i.debut <= date && i.fin >= date); }
DEFS.permanences = {
  label: 'Permanence', plural: 'Permanences', page: 'permanences', category: 'Permanences', newLabel: 'Nouvelle permanence', agSrc: 'perm',
  title: r => (r.poste || 'Permanence') + ' — ' + fmtD(r.date) + ' (' + (r.creneau || '') + ') : ' + (DB.title('perm_personnel', r.agent) || 'non pourvue'),
  statuses: [['Proposition', 'validation'], ['Modifiée — à revalider', 'validation'], ['Validée', 'done'], ['Annulée', 'cancel']],
  fields: [
    { k: 'date', l: 'Date', t: 'date', req: true, def: () => today() }, { k: 'creneau', l: 'Créneau', t: 'select', list: 'creneaux', req: true, def: 'Journée' },
    { k: 'poste', l: 'Poste', t: 'select', list: 'postesPermanence', req: true, def: "Bureau d'accueil" },
    { k: 'agent', l: 'Personnel désigné', t: 'ref', ref: 'perm_personnel', refFilter: p => p.actif !== false, req: true },
    { k: 'statut', l: 'Statut', t: 'status', req: true, hint: 'Toute proposition reste soumise à la validation du responsable.' },
    { k: 'titulaireInitial', l: 'Titulaire initial (en cas de remplacement)', t: 'ref', ref: 'perm_personnel' },
    { k: 'validePar', l: 'Validée par', t: 'select', list: 'responsables' }, { k: 'dateValidation', l: 'Date de validation', t: 'date' },
    { k: 'observations', l: 'Observations', t: 'textarea', rows: 2 },
  ],
  cols: ['date', 'creneau', 'poste', 'agent', 'titulaireInitial', 'statut', 'validePar'], filters: ['statut', 'agent', 'creneau', 'poste'], dateKey: 'date', sort: 'date', sortDir: 1,
  validate(r) {
    const e = [];
    if (!permActive(r)) return { errors: e };
    const others = DB.all('permanences').filter(p => p.id !== r.id && permActive(p));
    const slot = others.find(p => permOverlap(p, r)); if (slot) e.push(`Chevauchement : ${r.poste} est déjà tenu le ${fmtD(r.date)} (${slot.creneau}) par ${DB.title('perm_personnel', slot.agent)}.`);
    const same = others.find(p => p.agent === r.agent && p.date === r.date); if (same) e.push(`${DB.title('perm_personnel', r.agent)} assure déjà une permanence le ${fmtD(r.date)} (${same.creneau}).`);
    const ind = indispoOf(r.agent, r.date); if (ind) e.push(`${DB.title('perm_personnel', r.agent)} est indisponible du ${fmtD(ind.debut)} au ${fmtD(ind.fin)}.`);
    if (r.statut === 'Validée' && (!r.validePar || !r.dateValidation)) e.push('Une permanence validée doit indiquer le responsable et la date de validation.');
    return { errors: e };
  },
  beforeSave(r, old) { if (old && old.statut === 'Validée' && r.statut === 'Validée' && old.agent !== r.agent) { r.statut = 'Modifiée — à revalider'; r.validePar = ''; r.dateValidation = ''; } },
  dates: r => [{ date: r.date, label: (r.poste || 'Permanence') + ' ' + (r.creneau || '') + ' : ' + (DB.title('perm_personnel', r.agent) || '?') + (r.statut !== 'Validée' ? ' (' + r.statut.toLowerCase() + ')' : '') }],
  actions: [
    { label: 'Valider', icon: 'check', primary: true, show: r => recKind('permanences', r) === 'validation', run: async r => { const v = await formDlg('Validation par le responsable', [{ k: 'validePar', l: 'Validée par', t: 'select', list: 'responsables', req: true }], { validePar: 'Chef de section' }); if (!v) return; const c = Object.assign(clone(r), { statut: 'Validée', validePar: v.validePar, dateValidation: today() }); const chk = validateRecord('permanences', c); if (!chk.ok) { toast(chk.errors.join(' '), 'err', 6000); return; } DB.update('permanences', c, { action: 'Validation' }); toast('Permanence validée.'); rerender(); } },
    { label: 'Remplacement', icon: 'delegate', show: r => permActive(r), run: r => replacePerm(r) },
  ],
};
async function replacePerm(r) {
  const v = await formDlg('Remplacement', [{ k: 'agent', l: 'Remplaçant', t: 'ref', ref: 'perm_personnel', refFilter: p => p.actif !== false && p.id !== r.agent, req: true }, { k: 'motif', l: 'Motif (administratif)', t: 'text' }], {});
  if (!v) return;
  const c = Object.assign(clone(r), { agent: v.agent, titulaireInitial: r.titulaireInitial || r.agent, statut: 'Modifiée — à revalider', validePar: '', dateValidation: '', observations: [r.observations, `Remplacement le ${fmtD(today())} : ${DB.title('perm_personnel', r.agent)} → ${DB.title('perm_personnel', v.agent)}${v.motif ? ' (' + v.motif + ')' : ''}`].filter(Boolean).join('\n') });
  const chk = validateRecord('permanences', c); if (!chk.ok) { toast(chk.errors.join(' '), 'err', 7000); return; }
  DB.update('permanences', c, { action: 'Remplacement' }); toast('Remplacement enregistré — à revalider par le responsable.', 'info'); rerender();
}
CONFLICT_RULES.push(() => {
  const act = DB.all('permanences').filter(permActive); const out = [];
  for (let i = 0; i < act.length; i++) for (let j = i + 1; j < act.length; j++) {
    const a = act[i], b = act[j];
    if (permOverlap(a, b)) out.push({ title: `Chevauchement de permanences le ${fmtD(a.date)}`, detail: `${a.poste} : ${DB.title('perm_personnel', a.agent)} (${a.creneau}) et ${DB.title('perm_personnel', b.agent)} (${b.creneau})`, date: a.date, col: 'permanences', id: b.id });
    else if (a.agent && a.agent === b.agent && a.date === b.date) out.push({ title: `Double permanence le ${fmtD(a.date)}`, detail: `${DB.title('perm_personnel', a.agent)} est désigné(e) deux fois`, date: a.date, col: 'permanences', id: b.id });
  }
  for (const p of act) { const ind = indispoOf(p.agent, p.date); if (ind) out.push({ title: `Permanence d'un personnel indisponible le ${fmtD(p.date)}`, detail: `${DB.title('perm_personnel', p.agent)} est indisponible (${fmtD(ind.debut)} → ${fmtD(ind.fin)})`, date: p.date, col: 'permanences', id: p.id }); }
  return out;
});
DEFS.perm_echeances = {
  label: 'Échéance (permanences de sécurité)', plural: 'Échéances de préparation des permanences de sécurité', page: 'permanences', titleKey: 'objet', category: 'Permanences', newLabel: 'Nouvelle échéance', agSrc: 'ech',
  formNotice: "Suivi des seules échéances administratives de préparation. Ne saisissez ici aucun élément du planning opérationnel de sécurité (noms, créneaux, dispositifs) : celui-ci relève des outils homologués.",
  title: r => r.objet || 'Échéance',
  statuses: [['À préparer', 'todo'], ['En cours', 'progress'], ['Transmis pour validation', 'validation'], ['Transmis / clos', 'done']],
  fields: [{ k: 'objet', l: 'Objet (administratif)', req: true, w: 'full', ph: 'Ex. : transmission du tableau de janvier au CORG' }, { k: 'echeance', l: 'Échéance', t: 'date', req: true }, { k: 'responsable', l: 'Responsable', t: 'select', list: 'responsables' }, { k: 'statut', l: 'Statut', t: 'status', req: true }, { k: 'observations', l: 'Observations', t: 'textarea', rows: 2 }],
  cols: ['echeance', 'objet', 'responsable', 'statut'], filters: ['statut'], dateKey: 'echeance', sort: 'echeance', sortDir: 1, due: ['echeance'], noSecrets: true,
  dates: r => [{ date: r.echeance, label: 'Permanences de sécurité : ' + r.objet, alert: true }],
  autoTasks: r => isDone('perm_echeances', r) ? [] : [{ key: 'prep', titre: 'Préparer : ' + r.objet, echeance: r.echeance, responsable: r.responsable, categorie: 'Permanences' }],
};

/* ---------- Tableau de service mensuel ---------- */
function renderPermTableau(host) {
  UI.perm = UI.perm || today();
  const m0 = startOfMonth(UI.perm), days = rangeDays(m0, endOfMonth(m0));
  const postes = S.settings.lists.postesPermanence, cren = S.settings.lists.creneaux;
  const perms = DB.all('permanences').filter(p => permActive(p) && p.date >= m0 && p.date <= days[days.length - 1]);
  const d = pd(m0);
  const nbProp = perms.filter(p => recKind('permanences', p) === 'validation').length;
  host.innerHTML = `<div class="cal-h"><button class="btn" data-m="-1">${ic('left', 'sm')}</button><button class="btn" data-m="0">Ce mois</button><button class="btn" data-m="1">${ic('right', 'sm')}</button><h2>Tableau de service — ${MOIS[d.getMonth()]} ${d.getFullYear()}</h2>
    <span style="margin-left:auto;display:flex;gap:6px">${nbProp ? `<button class="btn" data-valall>${ic('check', 'sm')} Valider les ${nbProp} proposition(s)</button>` : ''}<button class="btn" data-print>${ic('printer', 'sm')} Imprimer</button></span></div>
    <div class="legend" style="margin-bottom:8px"><span class="badge k-violet">Proposition / à revalider</span><span class="badge k-green">Validée</span><span class="muted small">Cliquez sur une case vide pour désigner un personnel.</span></div>
    <div class="tbl-wrap"><table class="pg" id="permtab"><thead><tr><th style="width:150px">Date</th>${postes.map(p => cren.map(c => `<th>${esc(p)}<br><span class="muted small">${esc(c)}</span></th>`).join('')).join('')}</tr></thead><tbody>
    ${days.map(day => `<tr><th class="${isWeekend(day) ? 'we' : ''}">${esc(JOURS[pd(day).getDay()].slice(0, 3))}. ${fmtD(day)}</th>${postes.map(p => cren.map(c => { const list = perms.filter(x => x.date === day && x.poste === p && x.creneau === c); const blocked = !list.length && perms.some(x => x.date === day && x.poste === p && permOverlap(x, { date: day, poste: p, creneau: c })); return `<td class="slot ${isWeekend(day) ? 'we' : ''}" ${blocked ? '' : `data-new="${day}|${esc(p)}|${esc(c)}"`}>${list.map(x => `<span class="chip k-${recKind('permanences', x)}" data-id="${esc(x.id)}" title="${esc(x.statut)}">${esc(DB.get('perm_personnel', x.agent)?.identifiant || '?')}${x.titulaireInitial ? ' (rempl.)' : ''}</span>`).join('')}${blocked ? '<span class="muted small">couvert (journée)</span>' : ''}</td>`; }).join('')).join('')}</tr>`).join('')}</tbody></table></div>`;
  $$('[data-m]', host).forEach(b => b.onclick = () => { UI.perm = b.dataset.m === '0' ? today() : addMonths(m0, +b.dataset.m); renderPermTableau(host); });
  $('[data-print]', host).onclick = () => printHTML(`Tableau de service — ${MOIS[d.getMonth()]} ${d.getFullYear()}`, `<p>Statut : ${nbProp ? nbProp + ' désignation(s) non validée(s) — PROJET' : 'toutes les désignations du mois sont validées'}</p>` + $('#permtab', host).outerHTML.replace(/<span class="chip[^"]*" data-id="[^"]*" title="([^"]*)">([^<]*)<\/span>/g, '$2 [$1] '), { draft: !!nbProp });
  const va = $('[data-valall]', host); if (va) va.onclick = () => validateAllPerms(m0, days[days.length - 1]);
  host.onclick = e => { const ch = e.target.closest('[data-id]'); if (ch) { openRec('permanences', ch.dataset.id); return; } const td = e.target.closest('[data-new]'); if (td) { const [date, poste, creneau] = td.dataset.new.split('|'); openForm('permanences', null, { date, poste, creneau, statut: 'Proposition' }); } };
}
async function validateAllPerms(from, to) {
  const list = DB.all('permanences').filter(p => p.date >= from && p.date <= to && recKind('permanences', p) === 'validation');
  const v = await formDlg('Valider les propositions', [{ k: 'validePar', l: 'Validées par (responsable)', t: 'select', list: 'responsables', req: true }], { validePar: 'Chef de section' }, { intro: `${plural(list.length, 'désignation')} du ${fmtD(from)} au ${fmtD(to)} vont passer au statut « Validée ». Cette action correspond à une validation humaine effectuée par le responsable.` });
  if (!v) return; let ok = 0, ko = 0;
  for (const p of list) { const c = Object.assign(clone(p), { statut: 'Validée', validePar: v.validePar, dateValidation: today() }); if (validateRecord('permanences', c).ok) { DB.update('permanences', c, { action: 'Validation' }); ok++; } else ko++; }
  toast(`${ok} validée(s)${ko ? `, ${ko} non validée(s) en raison d'un conflit à résoudre` : ''}.`, ko ? 'warn' : 'ok', 5000); rerender();
}

/* ---------- Répartition équilibrée (aide à la décision, modifiable) ---------- */
function permCounts(from, to) {
  const pers = DB.all('perm_personnel').filter(p => p.actif !== false);
  const perms = DB.all('permanences').filter(p => permActive(p) && p.date >= from && p.date <= to);
  return pers.map(p => { const l = perms.filter(x => x.agent === p.id); return { p, total: l.length, we: l.filter(x => isWeekend(x.date)).length, valid: l.filter(x => x.statut === 'Validée').length, last: l.map(x => x.date).sort().pop() || '' }; }).sort((a, b) => b.total - a.total);
}
function proposePerms({ from, to, postes, creneaux, weekends }) {
  const pers = DB.all('perm_personnel').filter(p => p.actif !== false);
  const existing = DB.all('permanences').filter(permActive);
  const count = {}, last = {}; pers.forEach(p => { count[p.id] = existing.filter(x => x.agent === p.id && x.date >= from && x.date <= to).length; last[p.id] = existing.filter(x => x.agent === p.id && x.date < from).map(x => x.date).sort().pop() || ''; });
  const props = [];
  for (const day of rangeDays(from, to)) {
    if (!weekends && isWeekend(day)) continue;
    for (const poste of postes) for (const creneau of creneaux) {
      const slot = { date: day, poste, creneau };
      if (existing.concat(props).some(x => permOverlap(x, slot))) continue;
      const busy = new Set(existing.concat(props).filter(x => x.date === day).map(x => x.agent));
      const elig = pers.filter(p => !busy.has(p.id) && !indispoOf(p.id, day)).sort((a, b) => count[a.id] - count[b.id] || String(last[a.id]).localeCompare(String(last[b.id])) || a.identifiant.localeCompare(b.identifiant));
      const pick = elig[0];
      props.push({ ...slot, agent: pick ? pick.id : '', statut: 'Proposition', observations: 'Proposition générée par l’aide à la répartition — à valider.' });
      if (pick) { count[pick.id]++; last[pick.id] = day; }
    }
  }
  return props;
}
function renderPermRepartition(host) {
  UI.permr = UI.permr || { from: startOfMonth(addMonths(startOfMonth(today()), 1)), to: endOfMonth(addMonths(startOfMonth(today()), 1)) };
  const st = UI.permr; const counts = permCounts(st.from, st.to); const max = Math.max(1, ...counts.map(c => c.total));
  const avg = counts.length ? counts.reduce((s, c) => s + c.total, 0) / counts.length : 0;
  host.innerHTML = `<div class="notice">${ic('info')}<div>L'aide à la répartition propose des désignations équilibrées (moins de permanences d'abord, indisponibilités et doubles désignations exclues). <b>Les propositions restent modifiables et doivent être validées par le responsable.</b></div></div>
  <div class="toolbar"><div class="tb-l"><span class="per">Période du <input type="date" data-k="from" value="${st.from}"> au <input type="date" data-k="to" value="${st.to}"></span></div><div class="tb-r"><button class="btn primary" data-gen>${ic('spark', 'sm')} Proposer une répartition</button></div></div>
  <div class="grid g2"><div class="card"><div class="card-h">${ic('chart')} Nombre de permanences attribuées (période)<span class="r muted small">moyenne ${fmtNum(avg, 1)}</span></div><div class="card-b">
    ${counts.length ? `<table class="t static"><thead><tr><th class="nosort">Personnel</th><th class="nosort">Total</th><th class="nosort">Week-ends</th><th class="nosort">Validées</th><th class="nosort" style="width:35%">Répartition</th></tr></thead><tbody>${counts.map(c => `<tr><td>${esc(DEFS.perm_personnel.title(c.p))}</td><td><b>${c.total}</b>${c.total > avg + 1 ? ' <span class="badge k-orange">au-dessus</span>' : c.total < avg - 1 ? ' <span class="badge k-blue">en dessous</span>' : ''}</td><td>${c.we}</td><td>${c.valid}</td><td><div class="pbar"><i style="width:${c.total / max * 100}%"></i></div></td></tr>`).join('')}</tbody></table>` : '<div class="empty">Ajoutez les personnels (onglet « Personnels »).</div>'}
  </div></div><div class="card"><div class="card-h">${ic('users')} Indisponibilités sur la période</div><div class="card-b">${DB.all('perm_indispos').filter(i => i.debut <= st.to && i.fin >= st.from).map(i => `<div class="li" data-id="${esc(i.id)}"><i class="bar grey"></i><div class="lt"><div>${esc(DB.title('perm_personnel', i.personnel))}</div><div class="s">${esc(fmtD(i.debut))} → ${esc(fmtD(i.fin))} · ${esc(i.motif || '')}</div></div></div>`).join('') || '<div class="empty">Aucune.</div>'}</div></div></div>`;
  host.onchange = e => { if (e.target.dataset.k) { st[e.target.dataset.k] = e.target.value; if (st.to >= st.from) renderPermRepartition(host); } };
  host.onclick = e => { const li = e.target.closest('.li[data-id]'); if (li) openRec('perm_indispos', li.dataset.id); };
  $('[data-gen]', host).onclick = async () => {
    if (!DB.all('perm_personnel').some(p => p.actif !== false)) { toast('Aucun personnel actif.', 'warn'); return; }
    const v = await formDlg('Paramètres de la proposition', [
      { k: 'postes', l: 'Poste', t: 'select', list: 'postesPermanence', req: true, def: S.settings.lists.postesPermanence[0] },
      { k: 'creneau', l: 'Créneau(x)', t: 'select', opts: [['__tous', 'Tous les créneaux paramétrés']].concat(S.settings.lists.creneaux.map(c => [c, c])), req: true, def: 'Journée' },
      { k: 'weekends', l: 'Week-ends', t: 'bool', cb: 'Inclure les samedis et dimanches', def: false },
    ], {}, { intro: `Période du <b>${fmtD(st.from)}</b> au <b>${fmtD(st.to)}</b>. Les créneaux déjà pourvus sont conservés.` });
    if (!v) return;
    const props = proposePerms({ from: st.from, to: st.to, postes: [v.postes], creneaux: v.creneau === '__tous' ? S.settings.lists.creneaux.filter(c => c !== 'Journée') : [v.creneau], weekends: v.weekends });
    if (!props.length) { toast('Tous les créneaux de la période sont déjà pourvus.', 'info'); return; }
    const m = modal({ title: `Prévisualisation : ${props.length} désignation(s) proposée(s)`, size: 'wide' });
    const cnt = {}; props.forEach(p => { if (p.agent) cnt[p.agent] = (cnt[p.agent] || 0) + 1; });
    m.body.innerHTML = `<div class="notice">${ic('info')}<div>Les désignations seront enregistrées au statut <b>« Proposition »</b> ; chacune reste modifiable puis doit être validée.${props.some(p => !p.agent) ? ' <b>' + props.filter(p => !p.agent).length + ' créneau(x) sans personnel disponible ne seront pas enregistrés.</b>' : ''}</div></div>
      <p class="small">${Object.entries(cnt).map(([id, n]) => `${esc(DB.title('perm_personnel', id))} : <b>${n}</b>`).join(' · ')}</p>
      <div class="tbl-wrap" style="max-height:50vh"><table class="t static"><thead><tr><th class="nosort">Date</th><th class="nosort">Poste</th><th class="nosort">Créneau</th><th class="nosort">Proposé</th></tr></thead><tbody>${props.map(p => `<tr><td>${esc(JOURS[pd(p.date).getDay()].slice(0, 3))}. ${esc(fmtD(p.date))}</td><td>${esc(p.poste)}</td><td>${esc(p.creneau)}</td><td>${p.agent ? esc(DB.title('perm_personnel', p.agent)) : '<span class="badge k-red">Aucun personnel disponible</span>'}</td></tr>`).join('')}</tbody></table></div>`;
    m.foot.innerHTML = `<span class="sp"></span><button class="btn" data-c>Annuler</button><button class="btn primary" data-ok>${ic('save', 'sm')} Enregistrer les propositions</button>`;
    m.foot.querySelector('[data-c]').onclick = () => m.close();
    m.foot.querySelector('[data-ok]').onclick = () => { let n = 0; for (const p of props.filter(x => x.agent)) { DB.insert('permanences', p, { action: 'Proposition (aide à la répartition)' }); n++; } m.close(); toast(n + ' proposition(s) enregistrée(s) — à valider.'); UI.perm = st.from; go('permanences', 'tableau'); };
  };
}
registerPage({
  id: 'permanences', label: 'Permanences', icon: 'shield', group: 'Missions', order: 19, sub: "Bureau d'accueil",
  count: () => cached('cnt.perm', () => allConflicts().filter(c => c.col === 'permanences').length + DB.all('permanences').filter(p => recKind('permanences', p) === 'validation' && p.date >= today() && p.date <= addDays(today(), 14)).length),
  kpi: () => ({ v: DB.all('permanences').filter(p => recKind('permanences', p) === 'validation').length, l: 'désignations à valider' }),
  tabs: [
    { id: 'tableau', label: 'Tableau de service', icon: 'grid', render: renderPermTableau },
    { id: 'liste', label: 'Désignations', icon: 'list', col: 'permanences' },
    { id: 'repartition', label: 'Répartition équilibrée', icon: 'chart', render: renderPermRepartition },
    { id: 'indispos', label: 'Indisponibilités', col: 'perm_indispos' },
    { id: 'personnel', label: 'Personnels', icon: 'users', col: 'perm_personnel' },
    { id: 'securite', label: 'Permanences de sécurité (échéances)', icon: 'flag', col: 'perm_echeances', noticeType: 'warn', notice: "Suivi des seules échéances administratives de préparation des permanences de sécurité. Le planning opérationnel sensible ne doit pas être saisi dans cet outil non homologué." },
  ],
});

/* ---------- Registre des actes administratifs (RAA) ---------- */
DEFS.raa = {
  label: 'Acte administratif', plural: 'Registre des actes administratifs', page: 'raa', titleKey: 'objet', category: 'Administratif', newLabel: 'Enregistrer un acte', agSrc: 'ech',
  title: r => (r.reference ? r.reference + ' — ' : '') + (r.objet || ''),
  statuses: [['Enregistré', 'todo'], ['En cours de signature', 'validation'], ['Signé — à diffuser', 'progress'], ['Diffusé', 'done'], ['Archivé', 'archived']],
  fields: [
    { k: 'reference', l: "Référence de l'acte", req: true }, { k: 'dateActe', l: "Date de l'acte", t: 'date', req: true },
    { k: 'nature', l: 'Nature', t: 'select', list: 'typesActes', req: true }, { k: 'service', l: 'Service émetteur', t: 'select', list: 'services', req: true },
    { k: 'objet', l: 'Objet', req: true, w: 'full' }, { k: 'statut', l: 'Statut du traitement', t: 'status', req: true },
    { k: 'dateDiffusion', l: 'Date de diffusion', t: 'date' }, { k: 'refArchivage', l: "Référence d'archivage" },
    { k: 'observations', l: 'Observations', t: 'textarea', rows: 2 },
  ],
  cols: ['reference', 'dateActe', 'nature', 'objet', 'service', 'dateDiffusion', 'statut', 'refArchivage'], filters: ['nature', 'service', 'statut'], dateKey: 'dateActe', sort: 'dateActe', uniq: ['reference'],
  ranges: [['dateActe', 'dateDiffusion', "La diffusion ne peut précéder la date de l'acte"]],
  validate: r => ({ errors: DB.all('raa').some(o => o.id !== r.id && o.reference === r.reference) ? ['Référence déjà enregistrée dans le registre.'] : [] }),
  beforeSave(r) { if (r.dateDiffusion && ['todo', 'progress'].includes(statusKind('raa', r.statut))) r.statut = 'Diffusé'; },
  checks(r) { const o = []; if (statusKind('raa', r.statut) === 'done' && !r.dateDiffusion) o.push('Acte diffusé sans date de diffusion'); if (statusKind('raa', r.statut) === 'archived' && !r.refArchivage) o.push("Acte archivé sans référence d'archivage"); return o; },
  alerts(r) { if (r.statut === 'Signé — à diffuser' && dDiff(today(), (r.updatedAt || '').slice(0, 10)) >= 3) return [{ type: 'soon', sev: 'orange', title: 'Acte à diffuser : ' + r.reference, date: today(), detail: 'Signé depuis le ' + fmtD((r.updatedAt || '').slice(0, 10)) }]; return []; },
};
registerPage({
  id: 'raa', label: 'Registre des actes (RAA)', icon: 'book', group: 'Missions', order: 20,
  notice: "Registre complémentaire de suivi interne : il ne remplace pas le registre institutionnel officiel des actes administratifs.", noticeType: 'warn',
  kpi: () => ({ v: DB.all('raa').filter(r => (r.dateActe || '').slice(0, 4) === today().slice(0, 4)).length, l: 'actes enregistrés cette année' }),
  tabs: [
    { id: 'registre', label: 'Registre', icon: 'book', col: 'raa', notice: 'Recherche multicritère : combinez la recherche libre, les filtres (nature, service, statut) et la période. Export CSV et impression portent sur la sélection affichée.' },
    { id: 'adiffuser', label: 'À diffuser', icon: 'send', col: 'raa', opts: { key: 'raa-d', noNew: true, filter: r => ['todo', 'validation', 'progress'].includes(recKind('raa', r)) } },
    { id: 'historique', label: 'Historique des modifications', icon: 'clock', render: h => renderHistoryFor(h, ['raa']) },
  ],
});
