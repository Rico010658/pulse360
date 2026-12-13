/* ==========================================================================
   Module 11 : agenda professionnel centralisé (jour, semaine, mois, année),
   rappels, conflits, export ICS, impression.
   ========================================================================== */
DEFS.events = {
  label: 'Événement', plural: 'Événements & rendez-vous', page: 'agenda', titleKey: 'titre', category: 'Administratif', newLabel: 'Nouvel événement', agSrc: 'evt',
  title: r => r.titre || '(sans titre)',
  kindOf: r => r.fait ? 'done' : 'todo',
  fields: [
    { k: 'titre', l: 'Intitulé', req: true, w: 'full' },
    { k: 'type', l: 'Type', t: 'select', list: 'typesEvenements', req: true, def: 'Réunion' },
    { k: 'lieu', l: 'Lieu' },
    { k: 'date', l: 'Date', t: 'date', req: true, def: () => today() },
    { k: 'dateFin', l: 'Date de fin (si plusieurs jours)', t: 'date' },
    { k: 'heureDebut', l: 'Heure de début', t: 'time' },
    { k: 'heureFin', l: 'Heure de fin', t: 'time' },
    { k: 'recurrence', l: 'Récurrence', t: 'recurrence' },
    { k: 'finRecurrence', l: 'Fin de la récurrence', t: 'date' },
    { k: 'rappel', l: 'Rappel (jours avant)', t: 'number', min: 0, max: 365, hint: 'Le rappel apparaît dans le centre de notifications tant que le logiciel est ouvert.' },
    { k: 'participants', l: 'Participants' },
    { k: 'description', l: 'Description / ordre du jour', t: 'textarea' },
    { k: 'fait', l: 'Traité / réalisé', t: 'bool', cb: "Marquer comme traité (échéance administrative)" },
  ],
  cols: ['date', 'heureDebut', 'titre', 'type', 'lieu', 'recurrence', 'participants'],
  filters: ['type'], dateKey: 'date', sort: 'date', sortDir: 1,
  ranges: [['date', 'dateFin'], ['date', 'finRecurrence', 'La fin de récurrence doit suivre la première date']],
  validate(r) {
    const e = [], w = [];
    if (r.heureDebut && r.heureFin && (!r.dateFin || r.dateFin === r.date) && r.heureFin <= r.heureDebut) e.push("L'heure de fin doit être postérieure à l'heure de début.");
    if (r.heureDebut && !r.recurrence) {
      const s = timeToMin(r.heureDebut), en = timeToMin(r.heureFin) ?? s + 60;
      const same = agendaItems(r.date, r.date).filter(i => i.kind === 'meeting' && i.time && !(i.col === 'events' && i.id === r.id) && !i.done);
      for (const i of same) { const a = timeToMin(i.time), b = timeToMin(i.endTime) ?? a + 60; if (s < b && a < en) w.push(`Conflit de planning : « ${i.title} » de ${i.time}${i.endTime ? ' à ' + i.endTime : ''} le même jour.`); }
    }
    return { errors: e, warnings: w };
  },
  dates(r) {
    const adm = r.type === 'Échéance administrative';
    return [{ date: r.date, endDate: r.dateFin || '', time: r.heureDebut, endTime: r.heureFin, rec: r.recurrence || '', until: r.finRecurrence || '', label: (r.type ? r.type + ' : ' : '') + r.titre, alert: adm && !r.recurrence, kind: r.heureDebut ? 'meeting' : '', done: !!r.fait }];
  },
  alerts(r, t) {
    const out = []; const n = +r.rappel; if (!n || r.fait) return out;
    const occ = occurrences(r.date, r.recurrence, t, addDays(t, n), r.finRecurrence)[0];
    if (occ) out.push({ type: 'reminder', sev: 'blue', title: 'Rappel : ' + r.titre, date: occ, detail: `${r.type || 'Événement'} le ${fmtD(occ)}${r.heureDebut ? ' à ' + r.heureDebut : ''}${r.lieu ? ' — ' + r.lieu : ''}` });
    return out;
  },
  actions: [{ label: 'Créer une tâche liée', icon: 'checksq', run: r => taskFromRecord('events', r, { titre: 'Préparer : ' + r.titre, echeance: r.date }) }],
};

/* ---------- Page Agenda ---------- */
registerPage({ id: 'agenda', label: 'Agenda', icon: 'calendar', group: 'Pilotage', order: 4, render: renderAgenda, kpi: () => { const t = today(); const n = agendaItems(t, addDays(t, 7)).filter(i => !i.done && !i.virtual).length; return { v: n, l: 'éléments sur 7 jours' }; } });
function agendaRange() {
  const v = UI.cal.view, d = UI.cal.date;
  if (v === 'day') return [d, d];
  if (v === 'week') { const s = startOfWeek(d); return [s, addDays(s, 6)]; }
  if (v === 'year') return [d.slice(0, 4) + '-01-01', d.slice(0, 4) + '-12-31'];
  const m0 = startOfMonth(d); return [startOfWeek(m0), addDays(startOfWeek(endOfMonth(d)), 6)];
}
function agendaTitle() {
  const v = UI.cal.view, d = pd(UI.cal.date);
  if (v === 'day') return fmtLong(UI.cal.date);
  if (v === 'week') { const s = startOfWeek(UI.cal.date); return `Semaine ${weekNum(s)} — du ${fmtD(s)} au ${fmtD(addDays(s, 6))}`; }
  if (v === 'year') return 'Année ' + d.getFullYear();
  return MOIS[d.getMonth()] + ' ' + d.getFullYear();
}
function evHTML(i, { long = false } = {}) {
  const cls = `ev src-${i.src} ${i.late ? 'late' : ''} ${i.virtual ? 'virtual' : ''} ${i.done ? 'done' : ''}`;
  const span = i.endDate ? ` (${fmtD(i.date)} → ${fmtD(i.endDate)})` : '';
  const tm = i.time ? i.time + (i.endTime ? '-' + i.endTime : '') + ' ' : '';
  return `<div class="${cls}" data-col="${esc(i.col)}" data-id="${esc(i.id)}" title="${esc(tm + i.title + span + (i.virtual ? ' — occurrence prévue' : '') + ' — ' + AG_SRC[i.src])}">${esc(tm)}${esc(i.title)}${long && span ? `<span class="muted small">${esc(span)}</span>` : ''}${long ? ` <span class="muted small">· ${esc(AG_SRC[i.src] || '')}${i.late ? ' · EN RETARD' : ''}${i.virtual ? ' · prévision' : ''}</span>` : ''}</div>`;
}
function renderAgenda(c) {
  UI.cal.date = UI.cal.date || today();
  const p = PAGES.find(x => x.id === 'agenda');
  const [from, to] = agendaRange();
  const srcOn = s => UI.cal.src[s] !== false;
  const items = agendaItems(from, to).filter(i => srcOn(i.src));
  const confl = allConflicts().filter(x => x.date >= from && x.date <= to);
  c.innerHTML = pageHeader(p, 'Toutes les échéances des modules y figurent automatiquement, sans double saisie.', `
      <button class="btn" data-ics>${ic('download', 'sm')} Export ICS</button><button class="btn" data-print>${ic('printer', 'sm')} Imprimer</button><button class="btn primary" data-new>${ic('plus', 'sm')} Nouvel événement</button>`) + `
    <div class="cal-h no-print">
      <div class="seg">${[['day', 'Jour'], ['week', 'Semaine'], ['month', 'Mois'], ['year', 'Année']].map(([k, l]) => `<button data-view="${k}" class="${UI.cal.view === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      <button class="btn" data-nav="-1" title="Période précédente">${ic('left', 'sm')}</button><button class="btn" data-nav="0">Aujourd'hui</button><button class="btn" data-nav="1" title="Période suivante">${ic('right', 'sm')}</button>
      <h2>${esc(agendaTitle())}</h2>
    </div>
    <div class="legend no-print" style="margin-bottom:10px">${Object.entries(AG_SRC).map(([k, l]) => `<label class="chk ev src-${k}" style="border-left-width:3px;padding:2px 8px"><input type="checkbox" data-src="${k}" ${srcOn(k) ? 'checked' : ''}> ${esc(l)}</label>`).join('')}<span class="badge k-red">En retard</span><span class="muted small">Italique : occurrence récurrente prévue</span></div>
    ${confl.length ? `<div class="conf">${ic('alert', 'sm')} <b>${plural(confl.length, 'conflit')} de planning sur la période :</b><br>${confl.slice(0, 8).map(x => `• ${esc(x.title)} — ${esc(x.detail)}`).join('<br>')}</div>` : ''}
    <div id="calBody"></div>`;
  const body = $('#calBody', c);
  if (UI.cal.view === 'month') renderMonth(body, items);
  else if (UI.cal.view === 'week') renderWeek(body, items, from);
  else if (UI.cal.view === 'day') renderDay(body, items);
  else renderYear(body, items);
  $$('[data-view]', c).forEach(b => b.onclick = () => { UI.cal.view = b.dataset.view; render(); });
  $$('[data-nav]', c).forEach(b => b.onclick = () => {
    const n = +b.dataset.nav, v = UI.cal.view;
    UI.cal.date = n === 0 ? today() : v === 'day' ? addDays(UI.cal.date, n) : v === 'week' ? addDays(UI.cal.date, 7 * n) : v === 'year' ? addMonths(UI.cal.date, 12 * n) : addMonths(startOfMonth(UI.cal.date), n);
    render();
  });
  $$('[data-src]', c).forEach(b => b.onchange = () => { UI.cal.src[b.dataset.src] = b.checked; render(); });
  $('[data-new]', c).onclick = () => openForm('events', null, { date: UI.cal.view === 'day' ? UI.cal.date : today() });
  $('[data-ics]', c).onclick = () => icsDialog(from, to);
  $('[data-print]', c).onclick = () => printAgenda(from, to, items);
  body.addEventListener('click', e => {
    const ev = e.target.closest('.ev[data-id]'); if (ev) { openRec(ev.dataset.col, ev.dataset.id); return; }
    const add = e.target.closest('[data-add]'); if (add) { openForm('events', null, { date: add.dataset.add }); return; }
    const dn = e.target.closest('[data-day]'); if (dn) { UI.cal.date = dn.dataset.day; UI.cal.view = 'day'; render(); }
  });
}
function renderMonth(body, items) {
  const m0 = startOfMonth(UI.cal.date); const [from, to] = agendaRange();
  body.innerHTML = `<div class="month">${['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'].map(x => `<div class="dh">${x}</div>`).join('')}
    ${rangeDays(from, to).map(d => { const its = itemsOn(items, d); return `<div class="dc ${d.slice(0, 7) !== m0.slice(0, 7) ? 'out' : ''} ${isWeekend(d) ? 'we' : ''} ${d === today() ? 'td' : ''}"><span class="dn" data-day="${d}" title="Voir la journée">${+d.slice(8)}</span><button class="add" data-add="${d}" title="Ajouter un événement ce jour">${ic('plus', 'sm')}</button>${its.slice(0, 4).map(i => evHTML(i)).join('')}${its.length > 4 ? `<div class="muted small" data-day="${d}" style="cursor:pointer">+ ${its.length - 4} autre(s)…</div>` : ''}</div>`; }).join('')}</div>`;
}
function renderWeek(body, items, from) {
  body.innerHTML = `<div class="week">${rangeDays(from, addDays(from, 6)).map(d => { const its = itemsOn(items, d); return `<div class="wd ${d === today() ? 'td' : ''}"><h4><span data-day="${d}" style="cursor:pointer">${JOURS[pd(d).getDay()].slice(0, 3)}. ${fmtD(d).slice(0, 5)}</span><button class="icon-btn" data-add="${d}" title="Ajouter">${ic('plus', 'sm')}</button></h4><div class="wl">${its.map(i => evHTML(i)).join('') || '<span class="muted small">—</span>'}</div></div>`; }).join('')}</div>`;
}
function renderDay(body, items) {
  const d = UI.cal.date; const its = itemsOn(items, d);
  const allDay = its.filter(i => !i.time), timed = its.filter(i => i.time);
  body.innerHTML = `<div class="grid g2 dayv"><div class="card"><div class="card-h">${ic('clock', 'sm')} Horaires<span class="r"><button class="btn sm" data-add="${d}">${ic('plus', 'sm')} Ajouter</button></span></div><div class="card-b">${timed.map(i => evHTML(i, { long: true })).join('') || '<div class="empty">Aucun rendez-vous horodaté.</div>'}</div></div>
    <div class="card"><div class="card-h">${ic('flag', 'sm')} Échéances et éléments de la journée</div><div class="card-b">${allDay.map(i => evHTML(i, { long: true })).join('') || '<div class="empty">Aucune échéance ce jour.</div>'}</div></div></div>`;
}
function renderYear(body, items) {
  const y = +UI.cal.date.slice(0, 4); const cnt = {}, late = {};
  for (const i of items) { cnt[i.date] = (cnt[i.date] || 0) + 1; if (i.late) late[i.date] = 1; }
  body.innerHTML = `<div class="year">${MOIS.map((m, mi) => { const m0 = `${y}-${pad(mi + 1)}-01`; const lead = (pd(m0).getDay() + 6) % 7; const days = rangeDays(m0, endOfMonth(m0));
    return `<div class="ym"><h4 data-month="${m0}">${m} ${y}</h4><div class="yg">${['L', 'M', 'M', 'J', 'V', 'S', 'D'].map(x => `<div class="yd muted">${x}</div>`).join('')}${'<div></div>'.repeat(lead)}${days.map(d => { const n = cnt[d] || 0; return `<div class="yd ${n >= 5 ? 'h3' : n >= 2 ? 'h2' : n ? 'h1' : ''} ${d === today() ? 'td' : ''} ${late[d] ? 'late' : ''}" data-day="${d}" title="${fmtD(d)} : ${n} élément(s)">${+d.slice(8)}</div>`; }).join('')}</div></div>`; }).join('')}</div>
    <p class="muted small">Intensité de la couleur = nombre d'éléments ; souligné rouge = échéance en retard. Cliquez sur un jour pour l'ouvrir, sur un mois pour la vue mensuelle.</p>`;
  $$('[data-month]', body).forEach(h => h.onclick = () => { UI.cal.date = h.dataset.month; UI.cal.view = 'month'; render(); });
}
function printAgenda(from, to, items) {
  const days = rangeDays(from, to).filter(d => itemsOn(items, d).length);
  printHTML('Agenda — ' + agendaTitle(), `<h2 style="margin:0 0 8px">Agenda : ${esc(agendaTitle())}</h2><table><thead><tr><th style="width:24%">Date</th><th style="width:12%">Heure</th><th>Élément</th><th style="width:20%">Origine</th></tr></thead><tbody>${days.map(d => itemsOn(items, d).map(i => `<tr><td>${esc(fmtLong(d))}</td><td>${esc(i.time ? i.time + (i.endTime ? '-' + i.endTime : '') : '')}</td><td>${esc(i.title)}${i.late ? ' (EN RETARD)' : ''}${i.virtual ? ' (prévision)' : ''}</td><td>${esc(AG_SRC[i.src] || '')}</td></tr>`).join('')).join('') || '<tr><td colspan="4">Aucun élément.</td></tr>'}</tbody></table>`);
}

/* ---------- Export ICS (iCalendar, fuseau Europe/Paris en heure locale flottante) ---------- */
function icsEscape(s) { return String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n'); }
function icsFold(line) { const out = []; let s = line; while (s.length > 74) { out.push(s.slice(0, 74)); s = ' ' + s.slice(74); } out.push(s); return out.join('\r\n'); }
function buildICS(items) {
  const stampNow = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', "PRODID:-//PILOTCOM//Assistant de pilotage//FR", 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', "X-WR-CALNAME:PILOT'COM", 'X-WR-TIMEZONE:Europe/Paris'];
  items.forEach((i, n) => {
    const d = i.date.replace(/-/g, '');
    L.push('BEGIN:VEVENT', `UID:${i.col}-${i.id}-${d}-${n}@pilotcom.local`, `DTSTAMP:${stampNow}`);
    if (i.time) {
      const t = i.time.replace(':', '') + '00'; L.push(`DTSTART:${d}T${t}`);
      const ed = (i.endDate || i.date).replace(/-/g, ''); const et = (i.endTime || pad(Math.min(23, +i.time.slice(0, 2) + 1)) + i.time.slice(2)).replace(':', '') + '00';
      L.push(`DTEND:${ed}T${et}`);
    } else { L.push(`DTSTART;VALUE=DATE:${d}`, `DTEND;VALUE=DATE:${addDays(i.endDate || i.date, 1).replace(/-/g, '')}`); }
    L.push(icsFold('SUMMARY:' + icsEscape(i.title)), icsFold('DESCRIPTION:' + icsEscape((AG_SRC[i.src] || '') + (i.late ? ' — EN RETARD' : '') + " — exporté de PILOT'COM")), 'CATEGORIES:' + icsEscape(AG_SRC[i.src] || ''), 'END:VEVENT');
  });
  L.push('END:VCALENDAR'); return L.join('\r\n') + '\r\n';
}
async function icsDialog(from, to) {
  const v = await formDlg('Exporter le calendrier (ICS)', [
    { k: 'from', l: 'Du', t: 'date', req: true }, { k: 'to', l: 'Au', t: 'date', req: true },
    ...Object.entries(AG_SRC).map(([k, l]) => ({ k: 's_' + k, l, t: 'bool', cb: 'Inclure', def: true })),
  ], { from, to }, { ok: 'Exporter', intro: 'Fichier .ics importable dans Outlook, Thunderbird ou tout agenda. Heures exprimées en heure locale (Europe/Paris).' });
  if (!v) return; if (v.to < v.from) { toast('Période invalide.', 'err'); return; }
  const items = agendaItems(v.from, v.to).filter(i => v['s_' + i.src]);
  download(`PILOTCOM-agenda-${v.from}_${v.to}.ics`, buildICS(items), 'text/calendar;charset=utf-8');
  toast(plural(items.length, 'élément') + ' exporté(s) au format ICS.');
}
