/* ==========================================================================
   Module 05 : moteur transversal — agrégation des échéances (agenda unique),
   alertes, conflits de planning, notifications. Aucune double saisie :
   chaque module déclare ses dates ; ce moteur les redistribue partout.
   ========================================================================== */
const AG_SRC = {
  evt: 'Événements & réunions', task: 'Tâches', ech: 'Échéances administratives', veh: 'Pool automobile',
  perm: 'Permanences', gv: 'Espaces verts', heb: 'Hébergements',
};
const ALERT_TYPES = {
  late: 'Retard', soon: 'Échéance proche', noreply: 'Sans réponse / relance', restitution: 'Restitution attendue', conflict: 'Conflit de planning',
  validation: 'Validation attendue', reminder: 'Rappel', stock: 'Seuil de stock', incomplete: 'Dossier incomplet', incoherence: 'Incohérence', backup: 'Sauvegarde',
};
const SEV_ORDER = { red: 0, orange: 1, violet: 2, yellow: 3, blue: 4, green: 5, grey: 6 };
const CONFLICT_RULES = [];   // détecteurs déclarés par les modules : () => [{title, detail, date, col, id, items}]

/** Dates déclarées par une fiche (échéances, événements, périodes). */
function recDates(col, r) {
  const def = DEFS[col]; if (!def.dates) return [];
  try { return (def.dates(r) || []).filter(x => x && isISO(x.date)); } catch (e) { console.error(e); return []; }
}

/* ---------- Agenda unifié ---------- */
function agendaItems(from, to) {
  const items = []; const t = today();
  for (const col of COLS()) {
    const def = DEFS[col];
    for (const r of DB.all(col)) {
      if (def.statuses && isArchived(col, r)) continue;
      const done = def.statuses ? isDone(col, r) : false;
      for (const d of recDates(col, r)) {
        const base = { col, id: r.id, title: d.label, time: d.time || '', endTime: d.endTime || '', src: d.src || def.agSrc || 'ech', done: d.done ?? done, alert: !!d.alert, kind: d.kind || '' };
        if (d.rec) {
          const span = d.endDate ? dDiff(d.endDate, d.date) : 0;
          for (const occ of occurrences(d.date, d.rec, addDays(from, -span), to, d.until)) {
            if (d.skip && d.skip(occ)) continue;
            items.push({ ...base, date: occ, endDate: span ? addDays(occ, span) : '', virtual: !!d.virtual || occ !== d.date, late: false });
          }
        } else {
          const end = d.endDate && d.endDate > d.date ? d.endDate : '';
          if ((end ? d.date <= to && end >= from : d.date >= from && d.date <= to)) items.push({ ...base, date: d.date, endDate: end, virtual: !!d.virtual, late: base.alert && !base.done && d.date < t });
        }
      }
    }
  }
  return items.sort((a, b) => a.date.localeCompare(b.date) || (a.time || '99').localeCompare(b.time || '99'));
}
/** Éléments de l'agenda présents un jour donné (prend en compte les périodes). */
function itemsOn(items, day) { return items.filter(i => i.date === day || (i.endDate && i.date <= day && i.endDate >= day)); }

/* ---------- Alertes ---------- */
function allAlerts() { return cached('alerts', computeAlerts); }
function computeAlerts() {
  const t = today(); const soon = +S.settings.alerts.soon || 7; const out = [];
  for (const col of COLS()) {
    const def = DEFS[col];
    for (const r of DB.all(col)) {
      if (def.statuses && isArchived(col, r)) continue;
      const done = def.statuses ? isDone(col, r) : false;
      for (const d of recDates(col, r)) {
        if (!d.alert || (d.done ?? done)) continue;
        const dd = dDiff(d.date, t);
        const type = d.atype || (dd < 0 ? 'late' : 'soon');
        if (dd < 0) out.push({ type, sev: 'red', title: d.label, date: d.date, col, id: r.id, detail: `Échéance dépassée de ${plural(-dd, 'jour')} (${fmtD(d.date)})` });
        else if (dd <= (d.soon ?? soon)) out.push({ type, sev: 'orange', title: d.label, date: d.date, col, id: r.id, detail: dd === 0 ? "Échéance aujourd'hui" : `Échéance dans ${plural(dd, 'jour')} (${fmtD(d.date)})` });
      }
      if (def.alerts) { try { for (const a of def.alerts(r, t) || []) out.push({ col, id: r.id, ...a }); } catch (e) { console.error(e); } }
      if (def.statuses && recKind(col, r) === 'validation') out.push({ type: 'validation', sev: 'violet', title: 'Validation attendue : ' + def.title(r), col, id: r.id, date: (r.updatedAt || '').slice(0, 10), detail: def.label + ' — statut « ' + r[def.statusKey || 'statut'] + ' »' });
      if (!done) {
        const miss = allFields(col).filter(f => f.rec && (r[f.k] == null || r[f.k] === '' || (Array.isArray(r[f.k]) && !r[f.k].length))).map(f => f.l);
        if (def.incomplete) miss.push(...(def.incomplete(r) || []));
        if (miss.length) out.push({ type: 'incomplete', sev: 'orange', title: 'Dossier incomplet : ' + def.title(r), col, id: r.id, detail: 'À compléter : ' + miss.join(', ') });
      }
      { // incohérences : vérifiées aussi sur les dossiers clos
        const inc = [];
        for (const [a, b, msg] of def.ranges || []) if (r[a] && r[b] && r[b] < r[a]) inc.push(msg || 'dates incohérentes');
        if (def.checks) try { inc.push(...(def.checks(r) || [])); } catch (e) { }
        if (inc.length) out.push({ type: 'incoherence', sev: 'yellow', title: 'Incohérence : ' + def.title(r), col, id: r.id, detail: inc.join(' ; ') });
      }
    }
  }
  for (const c of allConflicts()) out.push({ type: 'conflict', sev: 'red', ...c });
  const days = +S.settings.alerts.backupDays || 7;
  const last = S.meta.lastExport ? S.meta.lastExport.slice(0, 10) : null;
  if (Object.values(S.data).some(a => a.length) && (!last || dDiff(t, last) >= days)) out.push({ type: 'backup', sev: 'orange', title: last ? `Dernière sauvegarde exportée il y a ${dDiff(t, last)} jours` : 'Aucune sauvegarde exportée à ce jour', detail: 'Le stockage du navigateur peut être effacé (nettoyage, profil, mise à jour). Exportez régulièrement une sauvegarde.', date: t, col: null, id: null, page: 'donnees' });
  out.forEach(a => { a.uid = [a.type, a.col, a.id, a.date, a.title].join('|'); });
  return out.sort((a, b) => (SEV_ORDER[a.sev] - SEV_ORDER[b.sev]) || String(a.date || '').localeCompare(String(b.date || '')));
}

/* ---------- Conflits de planning ---------- */
function allConflicts() {
  return cached('conflicts', () => {
    const out = []; const minDate = addDays(today(), -7);
    for (const rule of CONFLICT_RULES) { try { out.push(...rule()); } catch (e) { console.error(e); } }
    return out.filter(c => !c.date || c.date >= minDate);
  });
}
/** Détection générique de chevauchements dans une liste d'intervalles. */
function pairOverlaps(list, keyFn, intervalFn) {
  const res = []; const groups = {};
  for (const r of list) { const k = keyFn(r); if (!k) continue; (groups[k] = groups[k] || []).push(r); }
  for (const arr of Object.values(groups)) {
    const iv = arr.map(r => ({ r, i: intervalFn(r) })).filter(x => x.i[0] != null && x.i[1] != null).sort((a, b) => a.i[0] - b.i[0]);
    for (let i = 0; i < iv.length; i++) for (let j = i + 1; j < iv.length && iv[j].i[0] < iv[i].i[1]; j++) res.push([iv[i].r, iv[j].r]);
  }
  return res;
}
// Conflits entre événements horodatés (rendez-vous, réunions) — fenêtre de 6 mois.
CONFLICT_RULES.push(() => {
  const from = addDays(today(), -7), to = addDays(today(), 180);
  const timed = agendaItems(from, to).filter(i => i.kind === 'meeting' && i.time && !i.done);
  const pairs = pairOverlaps(timed, i => i.date, i => [timeToMin(i.time), timeToMin(i.endTime) ?? timeToMin(i.time) + 60]);
  return pairs.map(([a, b]) => ({ title: `Conflit d'agenda le ${fmtD(a.date)}`, detail: `« ${a.title} » (${a.time}${a.endTime ? '-' + a.endTime : ''}) chevauche « ${b.title} » (${b.time}${b.endTime ? '-' + b.endTime : ''})`, date: a.date, col: a.col, id: a.id, items: [[a.col, a.id], [b.col, b.id]] }));
});

/* ---------- Notifications ---------- */
function notifList() { return allAlerts().filter(a => !['incoherence', 'incomplete'].includes(a.type)); }
function isSnoozed(a) { const s = S.notif.snooze[a.uid]; return s && s > today(); }
function unreadNotifs() { return notifList().filter(a => !S.notif.read[a.uid] && !isSnoozed(a)); }
function markRead(uids, v = true) { for (const u of uids) { if (v) S.notif.read[u] = today(); else delete S.notif.read[u]; } cleanupNotif(); touchLight(); }
function snooze(uid, days) { S.notif.snooze[uid] = addDays(today(), days); cleanupNotif(); touchLight(); }
function cleanupNotif() { const live = new Set(allAlerts().map(a => a.uid)); for (const k of Object.keys(S.notif.read)) if (!live.has(k)) delete S.notif.read[k]; for (const k of Object.keys(S.notif.snooze)) if (!live.has(k) || S.notif.snooze[k] <= today()) delete S.notif.snooze[k]; }
/** Mise à jour sans invalider les calculs (états de lecture uniquement). */
function touchLight() { persistSoon(); refreshChromeSoon(); }
function openAlert(a) { if (a.col && a.id) openRec(a.col, a.id); else if (a.page) go(a.page); }
function alertLi(a, { showType = true } = {}) {
  const read = S.notif.read[a.uid];
  return `<div class="li ${read ? 'read' : ''}" data-uid="${esc(a.uid)}"><i class="bar ${a.sev}"></i><div class="lt"><div><b>${esc(a.title)}</b></div><div class="s">${showType ? `<span class="badge k-${a.sev}">${esc(ALERT_TYPES[a.type])}</span> ` : ''}${esc(a.detail || '')}${a.col && DEFS[a.col] ? ' · ' + esc(DEFS[a.col].plural) : ''}</div></div></div>`;
}
function bindAlertList(host, list) {
  host.addEventListener('click', e => { const li = e.target.closest('.li[data-uid]'); if (!li || e.target.closest('button')) return; const a = list.find(x => x.uid === li.dataset.uid); if (a) { markRead([a.uid]); openAlert(a); } });
}
