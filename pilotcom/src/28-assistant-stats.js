/* ==========================================================================
   Module 28 : assistant intelligent local (moteur de règles, sans IA distante)
   et tableau de pilotage statistique (graphiques SVG interactifs).
   ========================================================================== */
const ACTION_HINT = {
  late: 'Traiter en priorité, ou reporter en motivant le report', conflict: 'Arbitrer le conflit de planning', restitution: 'Organiser la restitution / relancer le détenteur',
  validation: 'Solliciter la validation hiérarchique', noreply: 'Relancer le destinataire', soon: 'Préparer le dossier avant l’échéance', stock: 'Lancer un réapprovisionnement',
  reminder: 'Effectuer le rappel prévu', incomplete: 'Compléter le dossier', incoherence: 'Corriger les données incohérentes', backup: 'Exporter une sauvegarde complète',
};
function nextActions(limit = 15) {
  const t = today();
  return allAlerts().map(a => {
    let s = { late: 100, conflict: 92, restitution: 85, validation: 62, noreply: 58, soon: 50, stock: 48, reminder: 42, incomplete: 30, incoherence: 26, backup: 40 }[a.type] || 20;
    if (a.sev === 'red') s += 10;
    if (a.date) { const d = dDiff(t, a.date); if (a.type === 'late' || a.type === 'noreply' || a.type === 'validation') s += Math.min(30, Math.max(0, d)); if (a.type === 'soon') s -= Math.min(20, Math.max(0, -d)); }
    if (a.col === 'tasks') { const r = DB.get('tasks', a.id); if (r) s += (PRIO_W[r.priorite] || 0) * 4; }
    return { a, s };
  }).sort((x, y) => y.s - x.s).slice(0, limit);
}
function weeklySynthesisText() {
  const t = today(), from = startOfWeek(t), to = addDays(from, 6);
  const s = activityStats(from, t); const A = allAlerts();
  const next = agendaItems(addDays(t, 1), addDays(t, 7)).filter(i => i.alert && !i.done && !i.virtual);
  return [`SYNTHÈSE HEBDOMADAIRE — semaine ${weekNum(t)} (du ${fmtD(from)} au ${fmtD(to)}), arrêtée le ${fmtD(t)}`, '',
    `Activité de la semaine`, docBlock('bilan', from, t), '',
    `Situation à date`, `- ${A.filter(a => a.type === 'late').length} élément(s) en retard, ${A.filter(a => a.type === 'soon').length} échéance(s) proche(s), ${A.filter(a => a.type === 'conflict').length} conflit(s) de planning`,
    `- ${recordsByKind('validation').length} dossier(s) en attente de validation, ${recordsByKind('waiting').length} en attente de réponse`, '',
    `Échéances des 7 prochains jours`, next.length ? next.map(i => `- ${fmtD(i.date)} : ${i.title}`).join('\n') : '- Néant', '',
    `Priorités proposées par l’assistant`, nextActions(8).map(({ a }) => `- ${a.title} → ${ACTION_HINT[a.type] || ''}`).join('\n') || '- Néant'].join('\n');
}
registerPage({
  id: 'assistant', label: 'Assistant', icon: 'spark', group: 'Pilotage', order: 3, locked: true,
  render(c) {
    const A = allAlerts(); const NA = nextActions();
    const sec = (title, icon, list, empty) => `<div class="card"><div class="card-h">${ic(icon)} ${esc(title)} <span class="badge ${list.length ? 'k-orange' : 'k-green'}" style="margin-left:6px">${list.length}</span></div><div class="card-b" data-alerts>${list.length ? list.slice(0, 25).map(a => alertLi(a, { showType: false })).join('') + (list.length > 25 ? `<div class="muted small">… ${list.length - 25} autre(s)</div>` : '') : `<div class="empty">${esc(empty)}</div>`}</div></div>`;
    c.innerHTML = pageHeader(this, 'Analyse automatique des données enregistrées localement — moteur de règles, sans connexion ni IA externe', `<button class="btn" data-week>${ic('file', 'sm')} Synthèse hebdomadaire</button><button class="btn" data-pt>${ic('handover', 'sm')} Point de situation</button>`) +
      `<div class="grid g2"><div class="card" style="grid-column:1/-1"><div class="card-h">${ic('spark')} Synthèse du jour</div><div class="card-b synth">${dailySynthesis().html}</div></div>
      <div class="card" style="grid-column:1/-1"><div class="card-h">${ic('arrow')} Prochaines actions proposées <span class="r muted small">classées par urgence, retard et priorité</span></div><div class="card-b">${NA.length ? `<table class="t static"><thead><tr><th class="nosort">#</th><th class="nosort">Élément</th><th class="nosort">Constat</th><th class="nosort">Action proposée</th></tr></thead><tbody>${NA.map(({ a }, i) => `<tr data-uid="${esc(a.uid)}" style="cursor:pointer"><td>${i + 1}</td><td><span class="badge k-${a.sev}">${esc(ALERT_TYPES[a.type])}</span> ${esc(a.title)}</td><td class="muted small">${esc(a.detail || '')}</td><td>${esc(ACTION_HINT[a.type] || '')}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">Aucune action en attente : tout est à jour.</div>'}</div></div>
      ${sec('Conflits de planning', 'calendar', A.filter(a => a.type === 'conflict'), 'Aucun conflit détecté.')}
      ${sec('Demandes sans réponse', 'send', A.filter(a => a.type === 'noreply'), 'Aucune demande sans réponse.')}
      ${sec('Matériels, logements, badges et véhicules à restituer', 'undo', A.filter(a => a.type === 'restitution'), 'Aucune restitution attendue.')}
      ${sec('Échéances proches', 'clock', A.filter(a => a.type === 'soon'), 'Aucune échéance proche.')}
      ${sec('Dossiers incomplets', 'clipboard', A.filter(a => a.type === 'incomplete'), 'Aucun dossier incomplet.')}
      ${sec('Incohérences détectées', 'alert', A.filter(a => a.type === 'incoherence'), 'Aucune incohérence.')}</div>
      <p class="muted small">L'assistant applique des règles explicites (retards, délais de relance, chevauchements, champs manquants, cohérence des dates et des statuts). Ses propositions sont des aides à la décision et ne remplacent pas l'appréciation de l'utilisateur.</p>`;
    c.onclick = e => {
      const tr = e.target.closest('[data-uid]'); if (tr) { const a = A.find(x => x.uid === tr.dataset.uid); if (a) { markRead([a.uid]); openAlert(a); } return; }
      if (e.target.closest('[data-week]')) openDocGenerator({ text: weeklySynthesisText(), title: 'Synthèse hebdomadaire', auto: false });
      if (e.target.closest('[data-pt]')) openDocGenerator({ tplKey: 'point', from: today(), to: addDays(today(), 14) });
    };
  },
});

/* ---------- Graphiques SVG (marques fines, survol, libellés directs) ---------- */
function initTooltips() {
  const tip = $('#tip');
  document.addEventListener('mouseover', e => { const t = e.target.closest && e.target.closest('[data-tip]'); if (!t) { tip.style.display = 'none'; return; } tip.textContent = t.dataset.tip; tip.style.display = 'block'; });
  document.addEventListener('mousemove', e => { if (tip.style.display === 'block') { tip.style.left = Math.min(e.clientX + 14, innerWidth - tip.offsetWidth - 8) + 'px'; tip.style.top = (e.clientY + 14) + 'px'; } });
}
const svgEsc = esc;
/** Barres horizontales à une série : extrémité arrondie, valeur en libellé direct. */
function hbarChart(data, { color = 'var(--s1)', unit = '', w = 560 } = {}) {
  if (!data.length) return '<div class="empty">Aucune donnée sur la période.</div>';
  const lab = 170, rowH = 28, bh = 14, max = Math.max(1, ...data.map(d => d.value)), plot = w - lab - 50, h = data.length * rowH + 8;
  const bars = data.map((d, i) => {
    const y = 4 + i * rowH, bw = Math.max(d.value ? 3 : 0, d.value / max * plot), x = lab, r = Math.min(4, bw / 2), yb = y + (rowH - bh) / 2;
    const path = bw ? `M${x},${yb} H${x + bw - r} Q${x + bw},${yb} ${x + bw},${yb + r} V${yb + bh - r} Q${x + bw},${yb + bh} ${x + bw - r},${yb + bh} H${x} Z` : '';
    return `<g class="bar-r" ${d.go ? `data-go="${svgEsc(d.go)}"` : ''} data-tip="${svgEsc(d.label + ' : ' + fmtNum(d.value) + unit)}"><rect x="0" y="${y}" width="${w}" height="${rowH}" fill="transparent"/><text x="${lab - 8}" y="${y + rowH / 2 + 4}" text-anchor="end">${svgEsc(short(d.label, 26))}</text>${path ? `<path d="${path}" fill="${d.color || color}"/>` : ''}<text x="${x + bw + 6}" y="${y + rowH / 2 + 4}" style="fill:var(--tx)">${fmtNum(d.value)}${unit}</text></g>`;
  }).join('');
  return `<div class="chart"><svg viewBox="0 0 ${w} ${h}" role="img"><line class="gl" x1="${lab}" x2="${lab}" y1="0" y2="${h}"/>${bars}</svg></div>`;
}
/** Courbes (≤ 2 séries) : traits de 2 px, libellés en bout de ligne, colonne de survol par mois. */
function lineChart(labels, series, { w = 640, h = 230 } = {}) {
  const pl = 34, pr = 92, pt = 12, pb = 26, pw = w - pl - pr, ph = h - pt - pb;
  const max = Math.max(1, ...series.flatMap(s => s.values)); const nice = Math.ceil(max / 4) * 4 || 4;
  const X = i => pl + (labels.length < 2 ? pw / 2 : i * pw / (labels.length - 1)), Y = v => pt + ph - v / nice * ph;
  const grid = [0, .25, .5, .75, 1].map(f => `<line class="gl" x1="${pl}" x2="${pl + pw}" y1="${Y(nice * f)}" y2="${Y(nice * f)}"/><text x="${pl - 6}" y="${Y(nice * f) + 4}" text-anchor="end">${fmtNum(nice * f)}</text>`).join('');
  const xl = labels.map((l, i) => i % Math.ceil(labels.length / 12) === 0 ? `<text x="${X(i)}" y="${h - 8}" text-anchor="middle">${svgEsc(l)}</text>` : '').join('');
  const ends = series.map(s => ({ s, y: Y(s.values[s.values.length - 1]) })).sort((a, b) => a.y - b.y); for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 14) ends[i].y = ends[i - 1].y + 14;
  const lines = series.map(s => `<polyline fill="none" stroke="${s.color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" points="${s.values.map((v, i) => X(i) + ',' + Y(v)).join(' ')}"/>${s.values.map((v, i) => `<circle cx="${X(i)}" cy="${Y(v)}" r="2.5" fill="${s.color}"/>`).join('')}`).join('') + ends.map(e => `<text x="${pl + pw + 8}" y="${e.y + 4}" style="fill:var(--tx)">${svgEsc(e.s.name)}</text>`).join('');
  const colW = labels.length < 2 ? pw : pw / (labels.length - 1);
  const hover = labels.map((l, i) => `<rect class="hcol" x="${X(i) - colW / 2}" y="${pt}" width="${colW}" height="${ph}" fill="transparent" data-tip="${svgEsc(l + ' — ' + series.map(s => s.name + ' : ' + s.values[i]).join(' · '))}"/>`).join('');
  return `<div class="chart"><svg viewBox="0 0 ${w} ${h}" role="img">${grid}${xl}${lines}${hover}</svg></div>`;
}

/* ---------- Tableau de pilotage ---------- */
function statsPeriod() {
  const t = today(); const p = UI.stp = UI.stp || { k: '30', from: '', to: '' };
  if (p.k === 'custom' && p.from && p.to) return [p.from, p.to];
  if (p.k === 'month') return [startOfMonth(t), t];
  if (p.k === 'year') return [t.slice(0, 4) + '-01-01', t];
  return [addDays(t, -(+p.k - 1)), t];
}
registerPage({
  id: 'stats', label: 'Statistiques & bilans', icon: 'chart', group: 'Service', order: 32,
  render(c) {
    const [from, to] = statsPeriod(); const s = activityStats(from, to); const t = today();
    const dueIn = DB.all('tasks').filter(x => x.echeance && x.echeance >= from && x.echeance <= to && !isArchived('tasks', x) || (x.closedAt && x.closedAt >= from && x.closedAt <= to));
    const rate = dueIn.length ? Math.round(dueIn.filter(x => isDone('tasks', x)).length / dueIn.length * 100) : null;
    const months = []; for (let i = 11; i >= 0; i--) months.push(addMonths(startOfMonth(t), -i).slice(0, 7));
    const mLab = months.map(m => ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'][+m.slice(5) - 1] + ' ' + m.slice(2, 4));
    const crM = months.map(m => DB.all('tasks').filter(x => (x.createdAt || '').slice(0, 7) === m).length), clM = months.map(m => DB.all('tasks').filter(x => (x.closedAt || '').slice(0, 7) === m).length);
    const courM = months.map(m => DB.all('courriers').filter(x => (x.date || '').slice(0, 7) === m).length);
    const mods = PAGES.filter(p => p.group === 'Missions' || ['taches', 'coordination', 'agenda'].includes(p.id));
    const modRows = mods.map(p => { const cols = COLS().filter(col => DEFS[col].page === p.id); const all = cols.flatMap(col => DB.all(col).map(r => [col, r]));
      return { p, created: all.filter(([, r]) => (r.createdAt || '').slice(0, 10) >= from && (r.createdAt || '').slice(0, 10) <= to).length, closed: all.filter(([col, r]) => DEFS[col].statuses && isDone(col, r) && (r.updatedAt || '').slice(0, 10) >= from && (r.updatedAt || '').slice(0, 10) <= to).length, open: all.filter(([col, r]) => DEFS[col].statuses && !isDone(col, r)).length, alerts: allAlerts().filter(a => cols.includes(a.col) && a.sev === 'red').length }; });
    const resp = {}; DB.all('tasks').filter(x => !isDone('tasks', x)).forEach(x => { const k = x.responsable || '(non attribuée)'; resp[k] = (resp[k] || 0) + 1; });
    const stCnt = statusList('tasks').map(st => ({ label: st.l, value: DB.all('tasks').filter(x => x.statut === st.l).length, color: `var(--${{ todo: 'todo', progress: 'blue', validation: 'violet', waiting: 'yellow', done: 'green', archived: 'grey', cancel: 'grey' }[st.k]})` }));
    const kpi = (l, v, sub = '') => `<div class="card kpi" style="cursor:default"><div class="l">${esc(l)}</div><div class="v">${esc(v)}</div><div class="l">${esc(sub)}</div></div>`;
    c.innerHTML = pageHeader(this, `Période du ${fmtD(from)} au ${fmtD(to)}`, `<button class="btn" data-b="w">${ic('file', 'sm')} Bilan hebdomadaire</button><button class="btn" data-b="m">${ic('file', 'sm')} Bilan mensuel</button><button class="btn primary" data-b="p">${ic('file', 'sm')} Bilan de la période</button>`) +
      `<div class="toolbar no-print"><div class="tb-l"><div class="seg">${[['7', '7 jours'], ['30', '30 jours'], ['month', 'Mois en cours'], ['90', '90 jours'], ['year', 'Année'], ['custom', 'Personnalisée']].map(([k, l]) => `<button data-k="${k}" class="${UI.stp.k === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      ${UI.stp.k === 'custom' ? `<span class="per"><input type="date" data-f="from" value="${esc(UI.stp.from || from)}"> au <input type="date" data-f="to" value="${esc(UI.stp.to || to)}"></span>` : ''}</div><div class="tb-r"><button class="btn" data-print>${ic('printer', 'sm')} Imprimer</button></div></div>
      <div class="grid g4" style="margin-bottom:14px">${kpi('Tâches traitées', s.closed.length, 'clôturées sur la période')}${kpi('Tâches en attente', s.open, s.late + ' en retard à date')}${kpi('Taux de réalisation', rate == null ? '—' : rate + ' %', 'tâches échues sur la période')}${kpi('Courriers suivis', s.cour.length, s.arr + ' arrivée(s) · ' + s.dep + ' départ(s)')}
      ${kpi('Dossiers clôturés', s.closedRecs, 'tous modules')}${kpi('Délai moyen — courriers', s.delayCour == null ? '—' : fmtNum(s.delayCour, 1) + ' j', 'réception → traitement')}${kpi('Délai moyen — tâches', s.delayTask == null ? '—' : fmtNum(s.delayTask, 1) + ' j', 'création → clôture')}${kpi('Fiches créées', Object.values(s.per).reduce((a, b) => a + b, 0), 'tous modules')}</div>
      <div class="grid g2">
        <div class="card"><div class="card-h">${ic('grid')} Activité par module <span class="r muted small">fiches créées · cliquez pour ouvrir</span></div><div class="card-b">${hbarChart(modRows.filter(r => r.created).sort((a, b) => b.created - a.created).map(r => ({ label: r.p.label, value: r.created, go: r.p.id })))}</div></div>
        <div class="card"><div class="card-h">${ic('chart')} Évolution mensuelle des tâches <span class="r legend small"><span><i style="display:inline-block;width:14px;height:2px;background:var(--s1);vertical-align:middle"></i> Créées</span><span><i style="display:inline-block;width:14px;height:2px;background:var(--s2);vertical-align:middle"></i> Clôturées</span></span></div><div class="card-b">${lineChart(mLab, [{ name: 'Créées', color: 'var(--s1)', values: crM }, { name: 'Clôturées', color: 'var(--s2)', values: clM }])}</div></div>
        <div class="card"><div class="card-h">${ic('users')} Répartition des charges <span class="r muted small">tâches ouvertes par responsable</span></div><div class="card-b">${hbarChart(Object.entries(resp).sort((a, b) => b[1] - a[1]).map(([l, v]) => ({ label: l, value: v })))}</div></div>
        <div class="card"><div class="card-h">${ic('checksq')} Tâches par statut <span class="r muted small">code couleur général</span></div><div class="card-b">${hbarChart(stCnt)}</div></div>
        <div class="card"><div class="card-h">${ic('mail')} Courriers enregistrés par mois</div><div class="card-b">${lineChart(mLab, [{ name: 'Courriers', color: 'var(--s1)', values: courM }])}</div></div>
        <div class="card"><div class="card-h">${ic('list')} Tableau par module <span class="r"><input type="search" data-tq placeholder="Filtrer…" style="min-height:28px;padding:3px 8px"></span></div><div class="card-b" style="padding:0"><table class="t" id="statT"><thead><tr>${[['label', 'Module'], ['created', 'Créées'], ['closed', 'Clôturées'], ['open', 'Ouvertes'], ['alerts', 'Alertes rouges']].map(([k, l]) => `<th data-sk="${k}">${l}<span class="ar">↕</span></th>`).join('')}</tr></thead><tbody></tbody></table></div></div>
      </div>
      <details class="hist no-print"><summary>Données des graphiques (vue tableau)</summary><div class="hlist" style="max-height:none"><table class="t static"><thead><tr><th class="nosort">Mois</th>${mLab.map(m => `<th class="nosort">${esc(m)}</th>`).join('')}</tr></thead><tbody><tr><td>Tâches créées</td>${crM.map(v => `<td>${v}</td>`).join('')}</tr><tr><td>Tâches clôturées</td>${clM.map(v => `<td>${v}</td>`).join('')}</tr><tr><td>Courriers</td>${courM.map(v => `<td>${v}</td>`).join('')}</tr></tbody></table></div></details>`;
    let sk = 'created', sd = -1, tq = '';
    const drawT = () => { const rows = modRows.filter(r => norm(r.p.label).includes(norm(tq))).sort((a, b) => sk === 'label' ? a.p.label.localeCompare(b.p.label) * sd : (a[sk] - b[sk]) * sd); $('#statT tbody', c).innerHTML = rows.map(r => `<tr data-go="${r.p.id}"><td>${ic(r.p.icon, 'sm')} ${esc(r.p.label)}</td><td>${r.created}</td><td>${r.closed}</td><td>${r.open}</td><td>${r.alerts ? `<span class="badge k-red">${r.alerts}</span>` : '0'}</td></tr>`).join(''); };
    drawT();
    $$('[data-sk]', c).forEach(th => th.onclick = () => { if (sk === th.dataset.sk) sd *= -1; else { sk = th.dataset.sk; sd = -1; } drawT(); });
    $('[data-tq]', c).oninput = e => { tq = e.target.value; drawT(); };
    $$('[data-k]', c).forEach(b => b.onclick = () => { UI.stp.k = b.dataset.k; if (b.dataset.k === 'custom') { UI.stp.from = UI.stp.from || from; UI.stp.to = UI.stp.to || to; } render(); });
    c.onchange = e => { if (e.target.dataset.f) { UI.stp[e.target.dataset.f] = e.target.value; if (UI.stp.to >= UI.stp.from) render(); } };
    c.onclick = e => {
      const g = e.target.closest('[data-go]'); if (g) { go(g.dataset.go); return; }
      const b = e.target.closest('[data-b]'); if (b) { const k = b.dataset.b; const ws = startOfWeek(t); openDocGenerator(k === 'w' ? { tplKey: 'bilan', from: ws, to: addDays(ws, 6) } : k === 'm' ? { tplKey: 'bilan', from: startOfMonth(t), to: endOfMonth(t) } : { tplKey: 'bilan', from, to }); return; }
      if (e.target.closest('[data-print]')) window.print();
    };
  },
});
