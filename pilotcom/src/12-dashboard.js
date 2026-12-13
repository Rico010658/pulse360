/* ==========================================================================
   Module 12 : tableau de bord général personnalisable et centre de notifications.
   ========================================================================== */
const DASH_WIDGETS = [
  { id: 'assistant', label: 'Assistant quotidien', icon: 'spark', wide: true },
  { id: 'kpis', label: 'Indicateurs par module', icon: 'grid', wide: true },
  { id: 'shortcuts', label: 'Raccourcis', icon: 'arrow', wide: true },
  { id: 'today', label: 'Tâches du jour', icon: 'checksq' },
  { id: 'late', label: 'En retard', icon: 'alert' },
  { id: 'upcoming', label: 'Échéances à venir (14 jours)', icon: 'calendar' },
  { id: 'meetings', label: 'Prochaines réunions', icon: 'users' },
  { id: 'pending', label: 'Dossiers en attente de réponse', icon: 'clock' },
  { id: 'validations', label: 'Validations hiérarchiques attendues', icon: 'shield' },
  { id: 'relances', label: 'Relances nécessaires', icon: 'send' },
  { id: 'activity', label: 'Activités récentes', icon: 'refresh' },
];
function liRec(col, r, sub = '', sev = '') {
  const def = DEFS[col];
  return `<div class="li" data-col="${esc(col)}" data-id="${esc(r.id)}"><i class="bar ${sev}"></i><div class="lt"><div>${esc(def.title(r))}</div><div class="s">${sub}</div></div>${def.statuses ? statusBadge(col, r[def.statusKey || 'statut']) : ''}</div>`;
}
function recordsByKind(kind) {
  const out = [];
  for (const col of COLS()) { const def = DEFS[col]; if (!def.statuses) continue; for (const r of DB.all(col)) if (recKind(col, r) === kind) out.push([col, r]); }
  return out.sort((a, b) => String(a[1].updatedAt).localeCompare(String(b[1].updatedAt)));
}
function widgetBody(id) {
  const t = today(); const A = allAlerts(); const lim = (arr, n = 8) => arr.slice(0, n);
  const alertList = (list) => list.length ? lim(list, 10).map(a => alertLi(a)).join('') + (list.length > 10 ? `<div class="muted small" style="padding-top:6px">… et ${list.length - 10} autre(s) — voir le centre de notifications.</div>` : '') : '<div class="empty">Rien à signaler.</div>';
  switch (id) {
    case 'assistant': { const s = dailySynthesis(); return `<div class="synth">${s.html}</div>`; }
    case 'today': {
      const list = DB.all('tasks').filter(x => !isDone('tasks', x) && (x.echeance === t || x.debut === t || (x.debut && x.debut <= t && x.echeance && x.echeance >= t))).sort((a, b) => (PRIO_W[b.priorite] || 0) - (PRIO_W[a.priorite] || 0));
      return list.length ? lim(list, 10).map(x => liRec('tasks', x, `${x.priorite ? `<span class="prio prio-${esc(x.priorite)}">${esc(x.priorite)}</span> ` : ''}Échéance ${esc(fmtD(x.echeance) || '—')}${x.responsable ? ' · ' + esc(x.responsable) : ''}`, x.echeance === t ? 'orange' : 'blue')).join('') : '<div class="empty">Aucune tâche prévue aujourd’hui.</div>';
    }
    case 'late': return alertList(A.filter(a => a.type === 'late' || (a.type === 'restitution' && a.sev === 'red')));
    case 'upcoming': {
      const its = agendaItems(t, addDays(t, 14)).filter(i => i.alert && !i.done && !i.virtual);
      return its.length ? lim(its, 10).map(i => `<div class="li" data-col="${esc(i.col)}" data-id="${esc(i.id)}"><i class="bar ${dDiff(i.date, t) <= S.settings.alerts.soon ? 'orange' : 'blue'}"></i><div class="lt"><div>${esc(i.title)}</div><div class="s">${esc(fmtLong(i.date))}${i.time ? ' à ' + esc(i.time) : ''} · ${esc(AG_SRC[i.src] || '')}</div></div></div>`).join('') : '<div class="empty">Aucune échéance dans les 14 prochains jours.</div>';
    }
    case 'meetings': {
      const its = agendaItems(t, addDays(t, 21)).filter(i => i.kind === 'meeting' && !i.done);
      return its.length ? lim(its).map(i => `<div class="li" data-col="${esc(i.col)}" data-id="${esc(i.id)}"><i class="bar blue"></i><div class="lt"><div>${esc(i.title)}</div><div class="s">${esc(fmtLong(i.date))}${i.time ? ' · ' + esc(i.time) + (i.endTime ? '-' + esc(i.endTime) : '') : ''}</div></div></div>`).join('') : '<div class="empty">Aucune réunion programmée.</div>';
    }
    case 'pending': { const l = recordsByKind('waiting'); return l.length ? lim(l, 10).map(([c, r]) => liRec(c, r, esc(DEFS[c].label) + ' · depuis le ' + esc(fmtD((r.updatedAt || '').slice(0, 10))), 'yellow')).join('') : '<div class="empty">Aucun dossier en attente de réponse.</div>'; }
    case 'validations': { const l = recordsByKind('validation'); return l.length ? lim(l, 10).map(([c, r]) => liRec(c, r, esc(DEFS[c].label), 'violet')).join('') : '<div class="empty">Aucune validation attendue.</div>'; }
    case 'relances': return alertList(A.filter(a => a.type === 'noreply' || a.type === 'reminder'));
    case 'activity': return S.history.length ? lim(S.history, 10).map(h => `<div class="li" ${DEFS[h.col] && DB.get(h.col, h.id) ? `data-col="${esc(h.col)}" data-id="${esc(h.id)}"` : ''}><i class="bar"></i><div class="lt"><div>${esc(h.label)}</div><div class="s">${esc(h.action)} · ${esc(DEFS[h.col] ? DEFS[h.col].label : '')} · ${esc(fmtDT(h.ts))}</div></div></div>`).join('') : '<div class="empty">Aucune activité enregistrée.</div>';
    case 'kpis': return `<div class="grid g4">${PAGES.filter(p => p.kpi && visiblePages().includes(p)).map(p => { const k = p.kpi(); const al = A.filter(a => a.col && DEFS[a.col] && DEFS[a.col].page === p.id && ['late', 'conflict', 'restitution', 'stock'].includes(a.type) && a.sev === 'red').length; const so = A.filter(a => a.col && DEFS[a.col] && DEFS[a.col].page === p.id && a.sev === 'orange').length;
      return `<div class="card kpi" data-go="${p.id}"><div class="l">${ic(p.icon, 'sm')} ${esc(p.label)}</div><div class="v">${esc(k.v)}</div><div class="l">${esc(k.l)}</div><div class="d">${al ? `<span class="badge k-red">${al} urgent(s)</span>` : ''}${so ? `<span class="badge k-orange">${so} à surveiller</span>` : ''}${!al && !so ? '<span class="badge k-green">À jour</span>' : ''}</div></div>`; }).join('')}</div>`;
    case 'shortcuts': return `<div style="display:flex;gap:8px;flex-wrap:wrap">${quickCreateItems().map((q, i) => `<button class="btn" data-qc="${i}">${ic('plus', 'sm')} ${esc(q.label)}</button>`).join('')}<button class="btn" data-go="coordination/passation">${ic('handover', 'sm')} Passation de consignes</button><button class="btn" data-go="redaction">${ic('file', 'sm')} Rédiger un document</button><button class="btn" data-backup>${ic('save', 'sm')} Sauvegarder</button></div>`;
  }
  return '';
}
registerPage({
  id: 'dashboard', label: 'Tableau de bord', icon: 'home', group: 'Pilotage', locked: true, order: 1,
  render(c) {
    const t = today();
    c.innerHTML = pageHeader(this, fmtLong(t).replace(/^./, x => x.toUpperCase()) + ' · semaine ' + weekNum(t), `<button class="btn" data-custom>${ic('sliders', 'sm')} Personnaliser</button>`) +
      (S.meta.demo ? `<div class="notice">${ic('info')}<div><b>Mode démonstration :</b> les données affichées sont entièrement fictives. Pour démarrer avec une base vierge : Données & sauvegardes › Réinitialiser.</div></div>` : '') +
      `<div class="grid g2" id="dash"></div>`;
    const dash = $('#dash', c);
    for (const w of S.settings.dash.filter(d => d.on)) {
      const W = DASH_WIDGETS.find(x => x.id === w.id); if (!W) continue;
      const card = document.createElement('div'); card.className = 'card'; if (W.wide) card.style.gridColumn = '1/-1';
      const n = { late: () => allAlerts().filter(a => a.type === 'late').length, validations: () => recordsByKind('validation').length, pending: () => recordsByKind('waiting').length }[W.id];
      card.innerHTML = `<div class="card-h">${ic(W.icon)} ${esc(W.label)}${n && n() ? `<span class="badge k-${W.id === 'late' ? 'red' : W.id === 'validations' ? 'violet' : 'yellow'}" style="margin-left:6px">${n()}</span>` : ''}${W.id === 'assistant' ? `<span class="r"><button class="btn sm" data-go="assistant">Analyse complète ${ic('arrow', 'sm')}</button></span>` : ''}</div><div class="card-b">${widgetBody(W.id)}</div>`;
      dash.appendChild(card);
    }
    if (!dash.children.length) dash.innerHTML = '<div class="empty">Toutes les rubriques sont masquées : cliquez sur « Personnaliser ».</div>';
    $('[data-custom]', c).onclick = customizeDash;
    c.addEventListener('click', e => {
      const li = e.target.closest('.li[data-uid]'); if (li) { const a = allAlerts().find(x => x.uid === li.dataset.uid); if (a) { markRead([a.uid]); openAlert(a); } return; }
      const r = e.target.closest('[data-col][data-id]'); if (r) { openRec(r.dataset.col, r.dataset.id); return; }
      const g = e.target.closest('[data-go]'); if (g) { const [p, tb] = g.dataset.go.split('/'); go(p, tb); return; }
      const q = e.target.closest('[data-qc]'); if (q) { quickCreateItems()[+q.dataset.qc].run(); return; }
      if (e.target.closest('[data-backup]')) quickBackup();
    });
  },
});
function customizeDash() {
  const m = modal({ title: 'Personnaliser le tableau de bord' });
  const draw = () => {
    m.body.innerHTML = `<p class="muted small">Cochez les rubriques à afficher et ajustez leur ordre.</p><div class="listed">${S.settings.dash.map((d, i) => { const W = DASH_WIDGETS.find(x => x.id === d.id); return `<div class="row"><label class="chk" style="flex:1"><input type="checkbox" data-on="${i}" ${d.on ? 'checked' : ''}> ${ic(W.icon, 'sm')} ${esc(W.label)}</label><button class="icon-btn" data-up="${i}" title="Monter">${ic('up', 'sm')}</button><button class="icon-btn" data-dn="${i}" title="Descendre">${ic('down', 'sm')}</button></div>`; }).join('')}</div>`;
  };
  draw();
  m.body.addEventListener('change', e => { if (e.target.dataset.on) { S.settings.dash[+e.target.dataset.on].on = e.target.checked; persistSoon(); } });
  m.body.addEventListener('click', e => {
    const u = e.target.closest('[data-up],[data-dn]'); if (!u) return; const D = S.settings.dash;
    const i = +(u.dataset.up ?? u.dataset.dn), j = u.dataset.up !== undefined ? i - 1 : i + 1; if (j < 0 || j >= D.length) return;
    [D[i], D[j]] = [D[j], D[i]]; persistSoon(); draw();
  });
  m.foot.innerHTML = `<button class="btn" data-reset>Rétablir l'ordre par défaut</button><span class="sp"></span><button class="btn primary" data-ok>Terminer</button>`;
  m.foot.querySelector('[data-ok]').onclick = () => { m.close(); render(); };
  m.foot.querySelector('[data-reset]').onclick = () => { S.settings.dash = DASH_WIDGETS.map(w => ({ id: w.id, on: true })); persistSoon(); draw(); };
}

/* ---------- Synthèse quotidienne (moteur de règles local) ---------- */
function dailySynthesis() {
  const t = today(); const A = allAlerts();
  const n = type => A.filter(a => a.type === type).length;
  const tasksToday = DB.all('tasks').filter(x => !isDone('tasks', x) && x.echeance === t).length;
  const meet = agendaItems(t, t).filter(i => i.kind === 'meeting' && !i.done);
  const late = A.filter(a => a.type === 'late'), soonL = A.filter(a => a.type === 'soon');
  const lines = [];
  lines.push(`<b>${esc(fmtLong(t).replace(/^./, x => x.toUpperCase()))}</b> — ${plural(tasksToday, 'tâche')} à échéance aujourd’hui, ${plural(meet.length, 'réunion')} ou rendez-vous${meet.length ? ' (' + meet.map(m => esc(m.time + ' ' + m.title)).join(' ; ') + ')' : ''}.`);
  const pts = [];
  if (late.length) pts.push(`<span class="badge k-red">${late.length} en retard</span> priorité : ${esc(late[0].title)}`);
  if (soonL.length) pts.push(`<span class="badge k-orange">${soonL.length} échéance(s) proche(s)</span> dans les ${S.settings.alerts.soon} jours`);
  if (n('conflict')) pts.push(`<span class="badge k-red">${n('conflict')} conflit(s) de planning</span> à arbitrer`);
  if (n('validation')) pts.push(`<span class="badge k-violet">${n('validation')} validation(s)</span> hiérarchique(s) attendue(s)`);
  if (n('noreply')) pts.push(`<span class="badge k-yellow">${n('noreply')} demande(s) sans réponse</span> — relances à envisager`);
  if (n('restitution')) pts.push(`<span class="badge k-orange">${n('restitution')} restitution(s)</span> attendue(s) (matériel, logement, badge, véhicule)`);
  if (n('stock')) pts.push(`<span class="badge k-orange">${n('stock')} seuil(s) de stock</span> atteint(s)`);
  if (n('backup')) pts.push(`<span class="badge k-orange">Sauvegarde</span> ${esc(A.find(a => a.type === 'backup').title)}`);
  if (!pts.length) pts.push('<span class="badge k-green">Aucune alerte</span> : tous les suivis sont à jour.');
  return { html: lines.join('') + '<ul>' + pts.map(p => `<li>${p}</li>`).join('') + '</ul>' };
}

/* ---------- Centre de notifications ---------- */
registerPage({
  id: 'notifications', label: 'Notifications', icon: 'bell', group: 'Pilotage', locked: true, order: 2,
  count: () => unreadNotifs().length,
  render(c) {
    UI.nf = UI.nf || { type: '', view: 'unread' };
    const all = notifList();
    const list = all.filter(a => (!UI.nf.type || a.type === UI.nf.type) && (UI.nf.view === 'all' ? true : UI.nf.view === 'snoozed' ? isSnoozed(a) : !S.notif.read[a.uid] && !isSnoozed(a)));
    const types = [...new Set(all.map(a => a.type))];
    c.innerHTML = pageHeader(this, `${unreadNotifs().length} non lue(s) sur ${all.length}`, `<button class="btn" data-allread>${ic('check', 'sm')} Tout marquer comme lu</button>`) +
      `<div class="notice">${ic('info')}<div>Les notifications sont recalculées à l'ouverture du logiciel et pendant son utilisation. <b>Aucune notification n'est émise lorsque PILOT'COM est fermé.</b></div></div>
      <div class="toolbar"><div class="tb-l"><div class="seg">${[['unread', 'Non lues'], ['all', 'Toutes'], ['snoozed', 'Reportées']].map(([k, l]) => `<button data-view="${k}" class="${UI.nf.view === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      <select data-type><option value="">Tous les types</option>${types.map(t => `<option value="${t}" ${UI.nf.type === t ? 'selected' : ''}>${esc(ALERT_TYPES[t])} (${all.filter(a => a.type === t).length})</option>`).join('')}</select></div></div>
      <div class="card"><div class="card-b" id="nlist">${list.length ? list.map(a => `<div class="li ${S.notif.read[a.uid] ? 'read' : ''}" data-uid="${esc(a.uid)}"><i class="bar ${a.sev}"></i><div class="lt"><div><b>${esc(a.title)}</b></div><div class="s"><span class="badge k-${a.sev}">${esc(ALERT_TYPES[a.type])}</span> ${esc(a.detail || '')}${a.col && DEFS[a.col] ? ' · ' + esc(DEFS[a.col].plural) : ''}${isSnoozed(a) ? ' · reportée au ' + esc(fmtD(S.notif.snooze[a.uid])) : ''}</div></div>
        <button class="btn sm" data-open>${ic('eye', 'sm')} Ouvrir</button><button class="btn sm" data-read>${S.notif.read[a.uid] ? 'Non lue' : 'Lue'}</button><button class="btn sm" data-snz>${ic('postpone', 'sm')} Reporter</button>${a.col === 'tasks' || !a.col ? '' : `<button class="btn sm" data-task title="Créer une tâche de suivi">${ic('checksq', 'sm')}</button>`}</div>`).join('') : '<div class="empty">Aucune notification dans cette vue.</div>'}</div></div>`;
    $$('[data-view]', c).forEach(b => b.onclick = () => { UI.nf.view = b.dataset.view; render(); });
    $('[data-type]', c).onchange = e => { UI.nf.type = e.target.value; render(); };
    $('[data-allread]', c).onclick = () => { markRead(list.map(a => a.uid)); render(); toast('Notifications marquées comme lues.'); };
    $('#nlist', c).addEventListener('click', e => {
      const li = e.target.closest('.li[data-uid]'); if (!li) return; const a = all.find(x => x.uid === li.dataset.uid); if (!a) return;
      if (e.target.closest('[data-read]')) { markRead([a.uid], !S.notif.read[a.uid]); render(); }
      else if (e.target.closest('[data-snz]')) popMenu(e.target.closest('[data-snz]'), [1, 3, 7, 14].map(d => ({ label: `Reporter de ${plural(d, 'jour')}`, icon: 'postpone', run: () => { snooze(a.uid, d); render(); toast('Notification reportée au ' + fmtD(addDays(today(), d)) + '.'); } })));
      else if (e.target.closest('[data-task]')) { taskFromRecord(a.col, DB.get(a.col, a.id), { titre: 'Suivi : ' + a.title, echeance: a.date && a.date >= today() ? a.date : today(), priorite: a.sev === 'red' ? 'Haute' : 'Normale' }); }
      else { markRead([a.uid]); openAlert(a); }
    });
  },
});
