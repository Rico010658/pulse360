/* ==========================================================================
   Module 03 : composants d'interface — fenêtres, notifications éphémères,
   formulaires génériques, tableaux triables/filtrables, impression, téléchargements.
   ========================================================================== */
const PAGES = [];
const PAGE_GROUPS = ['Pilotage', 'Missions', 'Service', 'Système'];
function registerPage(p) { PAGES.push(p); PAGES.sort((a, b) => (a.order ?? 100) - (b.order ?? 100)); }
const UI = { page: null, tab: null, tbl: {}, cal: { view: 'month', date: null, src: {} }, taskView: 'liste' };

/* ---------- Notifications éphémères ---------- */
function toast(msg, type = 'ok', ms = 3200) {
  let box = $('#toasts'); if (!box) { box = document.createElement('div'); box.id = 'toasts'; document.body.appendChild(box); }
  const t = document.createElement('div'); t.className = 'toast ' + type; t.setAttribute('role', 'status');
  t.innerHTML = ic(type === 'err' ? 'alert' : type === 'warn' ? 'alert' : type === 'info' ? 'info' : 'check') + '<span></span>';
  t.querySelector('span').textContent = msg; box.appendChild(t);
  setTimeout(() => t.remove(), ms);
}

/* ---------- Fenêtres modales ---------- */
const MODALS = [];
function modal({ title, size = '', html = '', onClose, closeGuard }) {
  const ov = document.createElement('div'); ov.className = 'ov';
  ov.innerHTML = `<div class="modal ${size}" role="dialog" aria-modal="true"><header><h3></h3><button class="icon-btn" data-x title="Fermer (Échap)">${ic('x')}</button></header><div class="mbody"></div><footer class="mfoot"></footer></div>`;
  ov.querySelector('h3').textContent = title;
  const m = { el: ov, body: ov.querySelector('.mbody'), foot: ov.querySelector('.mfoot'), closeGuard };
  m.body.innerHTML = html;
  m.close = (force) => {
    if (!force && m.closeGuard && !m.closeGuard()) return;
    ov.remove(); const i = MODALS.indexOf(m); if (i >= 0) MODALS.splice(i, 1); if (onClose) onClose();
  };
  ov.querySelector('[data-x]').onclick = () => m.close();
  document.body.appendChild(ov); MODALS.push(m);
  setTimeout(() => { if (ov.contains(document.activeElement) && document.activeElement !== ov) return; const f = m.body.querySelector('input:not([type=checkbox]):not([type=hidden]),select,textarea'); if (f) f.focus(); }, 30);
  return m;
}
function confirmDlg(msg, { ok = 'Confirmer', danger = false, title = 'Confirmation' } = {}) {
  return new Promise(res => {
    let done = false;
    const m = modal({ title, html: `<p style="margin:0;white-space:pre-wrap"></p>`, onClose: () => { if (!done) res(false); } });
    m.body.querySelector('p').textContent = msg;
    m.foot.innerHTML = `<span class="sp"></span><button class="btn" data-c>Annuler</button><button class="btn ${danger ? 'danger' : 'primary'}" data-ok>${esc(ok)}</button>`;
    m.foot.querySelector('[data-c]').onclick = () => m.close();
    m.foot.querySelector('[data-ok]').onclick = () => { done = true; res(true); m.close(true); };
    setTimeout(() => m.foot.querySelector('[data-ok]').focus(), 40);
  });
}
/** Petite fenêtre de saisie générique ; renvoie les valeurs ou null. */
function formDlg(title, fields, values = {}, { ok = 'Valider', intro = '', col = null } = {}) {
  return new Promise(res => {
    let done = false;
    const m = modal({ title, size: fields.length > 4 ? 'wide' : '', onClose: () => { if (!done) res(null); } });
    m.body.innerHTML = (intro ? `<div class="notice">${ic('info')}<div>${intro}</div></div>` : '') + `<div class="form">${fields.map(f => fieldHTML(f, values[f.k] ?? (f.def !== undefined ? f.def : ''), col)).join('')}</div>`;
    bindFields(m.body);
    m.foot.innerHTML = `<span class="sp"></span><button class="btn" data-c>Annuler</button><button class="btn primary" data-ok>${esc(ok)}</button>`;
    m.foot.querySelector('[data-c]').onclick = () => m.close();
    m.foot.querySelector('[data-ok]').onclick = () => {
      const v = readFields(m.body, fields); let bad = false;
      $$('.fld', m.body).forEach(e => { e.classList.remove('err'); e.querySelector('.emsg')?.remove(); });
      for (const f of fields) if (f.req && (v[f.k] === '' || v[f.k] == null)) { markErr(m.body, f.k, 'Champ obligatoire'); bad = true; }
      if (bad) return; done = true; res(v); m.close(true);
    };
    m.body.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); m.foot.querySelector('[data-ok]').click(); } });
  });
}
function markErr(root, k, msg) { const el = root.querySelector(`[data-k="${CSS.escape(k)}"]`); const fld = el && el.closest('.fld'); if (fld) { fld.classList.add('err'); const s = document.createElement('div'); s.className = 'emsg'; s.textContent = msg; fld.appendChild(s); } }

/* ---------- Menu contextuel ---------- */
function popMenu(anchor, items) {
  $$('.menu').forEach(m => m.remove());
  const m = document.createElement('div'); m.className = 'menu';
  items.forEach(it => {
    if (it === '-') { m.appendChild(document.createElement('hr')); return; }
    const b = document.createElement('button'); b.className = it.danger ? 'danger' : ''; b.innerHTML = ic(it.icon || 'right', 'sm') + '<span></span>';
    b.querySelector('span').textContent = it.label; b.onclick = (e) => { e.stopPropagation(); m.remove(); it.run(); }; m.appendChild(b);
  });
  document.body.appendChild(m);
  const r = anchor.getBoundingClientRect(); const mw = m.offsetWidth, mh = m.offsetHeight;
  m.style.left = Math.max(8, Math.min(r.right - mw, innerWidth - mw - 8)) + 'px';
  m.style.top = (r.bottom + mh + 8 > innerHeight ? Math.max(8, r.top - mh - 4) : r.bottom + 4) + 'px';
  setTimeout(() => document.addEventListener('click', function h() { m.remove(); document.removeEventListener('click', h); }), 0);
}

/* ---------- Champs de formulaire ---------- */
function optionsFor(f, col, cur) {
  let opts = [];
  if (f.t === 'status') opts = statusList(col).map(s => [s.l, s.l]);
  else if (f.t === 'ref') opts = DB.all(f.ref).filter(r => !f.refFilter || f.refFilter(r) || r.id === cur).map(r => [r.id, DEFS[f.ref].title(r)]).sort((a, b) => a[1].localeCompare(b[1], 'fr'));
  else if (f.t === 'recurrence') return REC;
  else if (f.t === 'module') opts = PAGES.filter(p => p.group === 'Missions' || ['taches', 'coordination', 'agenda'].includes(p.id)).map(p => [p.id, p.label]);
  else if (f.list) opts = (S.settings.lists[f.list] || []).map(x => [x, x]);
  else if (f.opts) opts = f.opts.map(x => Array.isArray(x) ? x : [x, x]);
  if (cur && !opts.some(o => o[0] === cur)) opts.push([cur, f.t === 'ref' ? '(fiche supprimée)' : cur]);
  return opts;
}
function fieldHTML(f, val, col) {
  const id = 'f_' + Math.random().toString(36).slice(2, 8);
  const req = f.req ? ' <b class="req" title="Obligatoire">*</b>' : '';
  const k = `data-k="${esc(f.k)}" id="${id}"`;
  let inp; let full = f.w === 'full';
  switch (f.t) {
    case 'textarea': inp = `<textarea ${k} rows="${f.rows || 3}" maxlength="20000" placeholder="${esc(f.ph || '')}">${esc(val)}</textarea>`; full = true; break;
    case 'date': inp = `<input type="date" ${k} value="${esc(val)}">`; break;
    case 'time': inp = `<input type="time" ${k} value="${esc(val)}">`; break;
    case 'number': inp = `<input type="number" ${k} value="${esc(val)}" ${f.min != null ? `min="${f.min}"` : ''} ${f.max != null ? `max="${f.max}"` : ''} step="${f.step || 'any'}">`; break;
    case 'percent': inp = `<div class="pct"><input type="range" ${k} min="0" max="100" step="5" value="${Number(val) || 0}"><output>${Number(val) || 0} %</output></div>`; break;
    case 'bool': inp = `<label class="chk"><input type="checkbox" ${k} ${val ? 'checked' : ''}> ${esc(f.cb || 'Oui')}</label>`; break;
    case 'password': inp = `<input type="password" ${k} value="${esc(val)}" autocomplete="new-password">`; break;
    case 'checklist': {
      full = true; const items = Array.isArray(val) ? val : [];
      const tpl = (S.settings.checklists || []).length ? `<select data-cltpl><option value="">Insérer une liste type…</option>${S.settings.checklists.map((c, i) => `<option value="${i}">${esc(c.name)}</option>`).join('')}</select>` : '';
      inp = `<div class="cl" data-k="${esc(f.k)}" data-type="checklist" id="${id}"><div class="cl-items">${items.map(clItemHTML).join('')}</div>
        <div class="cl-add"><input type="text" placeholder="Ajouter un élément puis Entrée…" data-cladd><button type="button" class="btn sm" data-clbtn>${ic('plus', 'sm')} Ajouter</button>${tpl}</div></div>`; break;
    }
    case 'comments': {
      full = true; const items = Array.isArray(val) ? val : [];
      inp = `<div class="cl" data-k="${esc(f.k)}" data-type="comments" id="${id}"><div class="cm-items listed">${items.map(cmItemHTML).join('') || '<div class="muted small" data-cmempty>Aucun commentaire.</div>'}</div>
        <div class="cl-add"><input type="text" placeholder="Nouveau commentaire puis Entrée…" data-cmadd><button type="button" class="btn sm" data-cmbtn>${ic('plus', 'sm')} Commenter</button></div></div>`; break;
    }
    case 'select': case 'status': case 'ref': case 'recurrence': case 'module': {
      const opts = optionsFor(f, col, val);
      inp = `<select ${k}>${f.t === 'recurrence' ? '' : `<option value="">${f.req ? '— choisir —' : '—'}</option>`}${opts.map(([v, l]) => `<option value="${esc(v)}" ${v === val ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`; break;
    }
    case 'info': inp = `<div class="muted small">${esc(val)}</div>`; break;
    default: inp = `<input type="text" ${k} value="${esc(val)}" maxlength="${f.max || 500}" placeholder="${esc(f.ph || '')}" ${f.ro ? 'readonly' : ''} ${f.list2 ? `list="dl_${esc(f.k)}"` : ''}>${f.list2 ? `<datalist id="dl_${esc(f.k)}">${(S.settings.lists[f.list2] || []).map(x => `<option value="${esc(x)}">`).join('')}</datalist>` : ''}`;
  }
  if (f.t === 'section') return `<div class="fsec">${esc(f.l)}</div>`;
  return `<div class="fld ${full ? 'full' : ''}"><label for="${id}">${esc(f.l)}${req}</label>${inp}${f.hint ? `<small>${esc(f.hint)}</small>` : ''}</div>`;
}
const clItemHTML = it => `<div class="cl-i ${it.done ? 'done' : ''}"><input type="checkbox" ${it.done ? 'checked' : ''}><input type="text" value="${esc(it.t)}" maxlength="300"><button type="button" class="icon-btn" data-cldel title="Retirer">${ic('x', 'sm')}</button></div>`;
const cmItemHTML = c => `<div class="cm" data-ts="${esc(c.ts)}"><div class="cm-h">${esc(fmtDT(c.ts))}</div><div class="cm-t"></div></div>`.replace('<div class="cm-t"></div>', `<div class="cm-t">${esc(c.t)}</div>`);
function bindFields(root) {
  root.addEventListener('input', e => { if (e.target.type === 'range') { const o = e.target.parentElement.querySelector('output'); if (o) o.textContent = e.target.value + ' %'; } });
  root.addEventListener('change', e => {
    if (e.target.matches('.cl-i input[type=checkbox]')) e.target.parentElement.classList.toggle('done', e.target.checked);
    if (e.target.matches('[data-cltpl]') && e.target.value !== '') {
      const c = S.settings.checklists[+e.target.value]; const box = e.target.closest('.cl').querySelector('.cl-items');
      c.items.forEach(t => box.insertAdjacentHTML('beforeend', clItemHTML({ t, done: false }))); e.target.value = '';
    }
  });
  const addCl = (cl) => { const i = cl.querySelector('[data-cladd]'); const v = i.value.trim(); if (!v) return; cl.querySelector('.cl-items').insertAdjacentHTML('beforeend', clItemHTML({ t: v, done: false })); i.value = ''; i.focus(); };
  const addCm = (cl) => { const i = cl.querySelector('[data-cmadd]'); const v = i.value.trim(); if (!v) return; cl.querySelector('[data-cmempty]')?.remove(); cl.querySelector('.cm-items').insertAdjacentHTML('beforeend', cmItemHTML({ ts: nowStamp(), t: v })); i.value = ''; };
  root.addEventListener('click', e => {
    const t = e.target.closest('[data-cldel],[data-clbtn],[data-cmbtn]'); if (!t) return;
    if (t.matches('[data-cldel]')) t.parentElement.remove();
    else if (t.matches('[data-clbtn]')) addCl(t.closest('.cl'));
    else addCm(t.closest('.cl'));
  });
  root.addEventListener('keydown', e => {
    if (e.key !== 'Enter') return;
    if (e.target.matches('[data-cladd]')) { e.preventDefault(); e.stopPropagation(); addCl(e.target.closest('.cl')); }
    if (e.target.matches('[data-cmadd]')) { e.preventDefault(); e.stopPropagation(); addCm(e.target.closest('.cl')); }
  }, true);
}
function readFields(root, fields) {
  const out = {};
  for (const f of fields) {
    if (f.t === 'section' || f.t === 'info') continue;
    const el = root.querySelector(`[data-k="${CSS.escape(f.k)}"]`); if (!el) continue;
    if (f.t === 'checklist') out[f.k] = $$('.cl-i', el).map(r => ({ t: r.querySelector('input[type=text]').value.trim(), done: r.querySelector('input[type=checkbox]').checked })).filter(i => i.t);
    else if (f.t === 'comments') out[f.k] = $$('.cm', el).map(c => ({ ts: c.dataset.ts, t: c.querySelector('.cm-t').textContent }));
    else if (f.t === 'bool') out[f.k] = el.checked;
    else if (f.t === 'number' || f.t === 'percent') out[f.k] = el.value === '' ? '' : Number(el.value);
    else out[f.k] = el.value.trim();
  }
  return out;
}

/* ---------- Fiche (création / modification) ---------- */
function openRec(col, id) { if (!DEFS[col]) return; openForm(col, id); }
function openForm(col, id, preset = {}, opts = {}) {
  const def = DEFS[col]; const orig = id ? DB.get(col, id) : null;
  if (id && !orig) { toast('Cette fiche n’existe plus (voir la corbeille).', 'warn'); return; }
  const rec = orig ? clone(orig) : Object.assign(defaultsFor(col), preset);
  const fields = allFields(col).filter(f => !f.hidden);
  const m = modal({ title: orig ? def.label + ' — ' + short(def.title(orig), 70) : 'Nouvelle fiche — ' + def.label, size: 'wide' });
  let html = '';
  if (def.formNotice) html += `<div class="notice warn">${ic('alert')}<div>${esc(def.formNotice)}</div></div>`;
  if (rec.linkCol && DEFS[rec.linkCol]) html += `<div class="link-src">${ic('refresh', 'sm')}<span>Générée automatiquement depuis <b>${esc(DEFS[rec.linkCol].label)}</b> : ${esc(DB.title(rec.linkCol, rec.linkId) || '(fiche source supprimée)')}</span><button class="btn sm" data-src style="margin-left:auto">Ouvrir la fiche source</button></div>`;
  html += `<div data-msgs></div><div class="form">${fields.map(f => fieldHTML(f, rec[f.k] ?? '', col)).join('')}</div>`;
  if (orig) {
    const h = S.history.filter(x => x.col === col && x.id === id).slice(0, 60);
    html += `<details class="hist"><summary>${ic('clock', 'sm')} Historique de la fiche (${h.length}) — créée le ${esc(fmtDT(orig.createdAt))}, modifiée le ${esc(fmtDT(orig.updatedAt))}</summary><div class="hlist">${h.map(histLine).join('') || '<div class="muted">Aucun historique.</div>'}</div></details>`;
  }
  m.body.innerHTML = html; bindFields(m.body);
  const srcBtn = m.body.querySelector('[data-src]'); if (srcBtn) srcBtn.onclick = () => { m.close(true); openRec(rec.linkCol, rec.linkId); };
  const snapshot = JSON.stringify(readFields(m.body, fields));
  m.closeGuard = () => JSON.stringify(readFields(m.body, fields)) === snapshot || window.confirm('Fermer sans enregistrer les modifications ?');
  const acts = orig ? rowActions(col, orig) : [];
  m.foot.innerHTML = `${orig ? `<button class="btn danger" data-del>${ic('trash', 'sm')} Supprimer</button><button class="btn" data-more>${ic('more', 'sm')} Actions</button>` : ''}<span class="sp"></span><span class="muted small">* champs obligatoires</span><button class="btn" data-c>Annuler</button><button class="btn primary" data-save>${ic('save', 'sm')} Enregistrer</button>`;
  m.foot.querySelector('[data-c]').onclick = () => m.close();
  if (orig) {
    m.foot.querySelector('[data-del]').onclick = async () => { if (await confirmDlg(`Supprimer « ${def.title(orig)} » ?\nLa fiche sera placée dans la corbeille et pourra être restaurée.`, { ok: 'Supprimer', danger: true })) { DB.remove(col, id); m.close(true); toast('Fiche placée dans la corbeille.'); rerender(); } };
    m.foot.querySelector('[data-more]').onclick = (e) => popMenu(e.currentTarget, acts.map(a => ({ ...a, run: () => { m.close(true); a.run(); } })));
  }
  const save = async () => {
    const vals = readFields(m.body, fields);
    const r = Object.assign(clone(rec), vals);
    $$('.fld', m.body).forEach(e => { e.classList.remove('err'); e.querySelector('.emsg')?.remove(); });
    const msgs = m.body.querySelector('[data-msgs]'); msgs.innerHTML = '';
    const v = validateRecord(col, r, !orig);
    Object.entries(v.fieldErr).forEach(([k, msg]) => markErr(m.body, k, msg));
    if (!v.ok) {
      msgs.innerHTML = `<div class="errbox">${ic('alert', 'sm')} ${v.errors.length ? v.errors.map(esc).join('<br>') : 'Veuillez corriger les champs signalés.'}</div>`;
      m.body.scrollTop = 0; return;
    }
    if (v.warnings.length && !(await confirmDlg('Points d’attention :\n• ' + v.warnings.join('\n• ') + '\n\nEnregistrer malgré tout ?', { ok: 'Enregistrer' }))) return;
    const saved = orig ? DB.update(col, r) : DB.insert(col, r);
    m.close(true); toast(orig ? 'Modifications enregistrées.' : 'Fiche créée.');
    if (opts.onSaved) opts.onSaved(saved);
    rerender();
  };
  m.foot.querySelector('[data-save]').onclick = save;
  m.body.addEventListener('keydown', e => { if (e.key === 'Enter' && e.ctrlKey) { e.preventDefault(); save(); } });
  return m;
}
function histLine(h) {
  return `<div class="hl"><b>${esc(h.action)}</b> — ${esc(fmtDT(h.ts))}${h.changes && h.changes.length ? '<div class="ch">' + h.changes.map(c => `${esc(c.f)} : « ${esc(c.a) || '∅'} » → « ${esc(c.b) || '∅'} »`).join('<br>') + '</div>' : ''}</div>`;
}
/** Actions disponibles sur une fiche (communes + spécifiques au module). */
function rowActions(col, r) {
  const def = DEFS[col];
  const own = (def.actions || []).filter(a => !a.show || a.show(r)).map(a => ({ label: a.label, icon: a.icon, primary: a.primary, run: () => a.run(DB.get(col, r.id) || r) }));
  return own.concat([
    { label: 'Modifier', icon: 'edit', run: () => openForm(col, r.id) },
    { label: 'Dupliquer', icon: 'copy', run: () => duplicateRec(col, r) },
    '-',
    { label: 'Supprimer', icon: 'trash', danger: true, run: async () => { if (await confirmDlg(`Supprimer « ${def.title(r)} » ?\nLa fiche sera placée dans la corbeille.`, { ok: 'Supprimer', danger: true })) { DB.remove(col, r.id); toast('Fiche placée dans la corbeille.'); rerender(); } } },
  ]);
}
function duplicateRec(col, r) {
  const c = clone(r); delete c.id; delete c.createdAt; delete c.updatedAt; delete c.link; delete c.linkCol; delete c.linkId; delete c.closedAt; delete c.recSpawned;
  if (DEFS[col].onDuplicate) DEFS[col].onDuplicate(c);
  const tk = DEFS[col].titleKey; if (tk && c[tk]) c[tk] = c[tk] + ' (copie)';
  openForm(col, null, c);
}

/* ---------- Rendu des cellules ---------- */
function dueClass(date, done) { if (!date || done) return ''; const d = dDiff(date, today()); if (d < 0) return 'due-late'; if (d <= S.settings.alerts.soon) return 'due-soon'; return ''; }
function cellHTML(col, f, r) {
  const v = r[f.k]; const def = DEFS[col];
  if (f.cell) return f.cell(r);
  if (v == null || v === '') return '<span class="muted">—</span>';
  switch (f.t) {
    case 'status': return statusBadge(col, v);
    case 'date': { const dc = (def.due || []).includes(f.k) ? dueClass(v, isDone(col, r)) : ''; return `<span class="${dc}">${esc(fmtD(v))}${dc === 'due-late' ? ' · retard' : ''}</span>`; }
    case 'percent': return `<div class="pbar ${v >= 100 ? 'done' : ''}" title="${v} %"><i style="width:${Math.min(100, +v || 0)}%"></i></div>`;
    case 'checklist': { const n = (v || []).length, d = (v || []).filter(i => i.done).length; return n ? `${d}/${n}` : '<span class="muted">—</span>'; }
    case 'comments': return (v || []).length ? String(v.length) : '<span class="muted">—</span>';
    case 'select': if (f.list === 'priorites') return `<span class="prio prio-${esc(v)}">${esc(v)}</span>`; return esc(v);
    default: return esc(displayValue(col, f, v));
  }
}

/* ---------- Tableau générique triable / filtrable ---------- */
function tableView(host, col, o = {}) {
  const def = DEFS[col]; const key = o.key || col;
  const st = UI.tbl[key] = UI.tbl[key] || { q: '', from: '', to: '', sort: o.sort || def.sort || def.dateKey || null, dir: o.dir ?? (def.sortDir ?? -1), arch: false, f: {}, limit: 150 };
  const fields = allFields(col);
  const cols = (o.cols || def.cols).map(k => k.startsWith ? fields.find(f => f.k === k) || (def.virtual || {})[k] : k).filter(Boolean);
  const filters = (o.filters || def.filters || []).map(k => fields.find(f => f.k === k)).filter(Boolean);
  host.innerHTML = `<div class="toolbar no-print"><div class="tb-l">
    <div class="search-in">${ic('search', 'sm')}<input type="search" data-r="q" placeholder="Rechercher dans la liste…" value="${esc(st.q)}"></div>
    ${filters.map(f => `<select data-rf="${esc(f.k)}" title="${esc(f.l)}"><option value="">${esc(f.l)} : tous</option>${optionsFor(f, col, '').map(([v, l]) => `<option value="${esc(v)}" ${st.f[f.k] === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`).join('')}
    ${def.dateKey ? `<span class="per" title="Filtrer par période (${esc(fieldLabel(col, def.dateKey))})">${ic('calendar', 'sm')}<input type="date" data-r="from" value="${esc(st.from)}"> au <input type="date" data-r="to" value="${esc(st.to)}"></span>` : ''}
    ${def.statuses ? `<label class="chk"><input type="checkbox" data-r="arch" ${st.arch ? 'checked' : ''}> Afficher les archivés</label>` : ''}
    </div><div class="tb-r">
    ${o.noNew ? '' : `<button class="btn primary" data-r="new">${ic('plus', 'sm')} ${esc(def.newLabel || 'Nouveau')}</button>`}
    ${(o.extraBtns || []).map((b, i) => `<button class="btn" data-xb="${i}">${ic(b.icon || 'right', 'sm')} ${esc(b.label)}</button>`).join('')}
    <button class="btn" data-r="csv" title="Exporter la liste filtrée au format CSV (Excel, LibreOffice)">${ic('download', 'sm')} CSV</button>
    <button class="btn" data-r="imp" title="Importer des fiches depuis un fichier CSV">${ic('upload', 'sm')} Importer</button>
    <button class="btn" data-r="print" title="Imprimer / PDF">${ic('printer', 'sm')}</button>
    </div></div><div class="tbl-info"></div><div class="tbl-wrap"></div>`;
  const rows = () => {
    let list = DB.all(col).slice();
    if (o.filter) list = list.filter(o.filter);
    if (def.statuses && !st.arch) list = list.filter(r => !isArchived(col, r));
    for (const [k, v] of Object.entries(st.f)) if (v) list = list.filter(r => String(r[k] ?? '') === v);
    if (def.dateKey && (st.from || st.to)) list = list.filter(r => { const d = r[def.dateKey]; if (!d) return false; return (!st.from || d >= st.from) && (!st.to || d <= st.to); });
    if (st.q) { const terms = norm(st.q).split(/\s+/).filter(Boolean); list = list.filter(r => { const h = norm(fields.map(f => displayValue(col, f, r[f.k])).join(' ')); return terms.every(t => h.includes(t)); }); }
    if (st.sort) {
      const f = fields.find(x => x.k === st.sort) || { k: st.sort, t: 'text' };
      list.sort((a, b) => {
        let x = a[f.k], y = b[f.k];
        if (f.t === 'number' || f.t === 'percent') { x = x === '' || x == null ? -Infinity : +x; y = y === '' || y == null ? -Infinity : +y; return (x - y) * st.dir; }
        if (f.list === 'priorites') { const L = S.settings.lists.priorites; x = L.indexOf(x); y = L.indexOf(y); return (y - x) * st.dir; }
        x = f.t === 'ref' ? DB.title(f.ref, x) : String(x ?? ''); y = f.t === 'ref' ? DB.title(f.ref, y) : String(y ?? '');
        if (!x && y) return 1; if (x && !y) return -1;
        return x.localeCompare(y, 'fr', { numeric: true }) * st.dir;
      });
    }
    return list;
  };
  const draw = () => {
    const list = rows(); const shown = list.slice(0, st.limit);
    host.querySelector('.tbl-info').textContent = `${plural(list.length, 'élément')}${list.length !== DB.all(col).length ? ' (filtrés sur ' + DB.all(col).length + ')' : ''}`;
    const wrap = host.querySelector('.tbl-wrap');
    if (!list.length) { wrap.innerHTML = `<div class="empty">${DB.all(col).length ? 'Aucun résultat pour ces filtres.' : 'Aucune fiche pour le moment. Utilisez le bouton « ' + esc(def.newLabel || 'Nouveau') + ' ».'}</div>`; return; }
    wrap.innerHTML = `<table class="t"><thead><tr>${cols.map(f => `<th data-s="${esc(f.k)}" class="${st.sort === f.k ? 'sorted' : ''} ${f.nosort ? 'nosort' : ''}">${esc(f.l)}<span class="ar">${st.sort === f.k ? (st.dir > 0 ? '▲' : '▼') : '↕'}</span></th>`).join('')}<th class="nosort acts"></th></tr></thead><tbody>
      ${shown.map(r => {
        const done = isDone(col, r); const dd = (def.due || []).map(k => r[k]).filter(Boolean).sort()[0];
        const cls = isArchived(col, r) ? 'r-arch' : dueClass(dd, done) === 'due-late' ? 'r-late' : dueClass(dd, done) === 'due-soon' ? 'r-soon' : '';
        const prim = (def.actions || []).filter(a => a.primary && (!a.show || a.show(r)));
        return `<tr data-id="${esc(r.id)}" class="${cls}">${cols.map(f => `<td class="${f.t === 'textarea' || f.trunc ? 'trunc' : ''}">${cellHTML(col, f, r)}</td>`).join('')}<td class="acts">${prim.map((a, i) => `<button class="icon-btn" data-pa="${i}" title="${esc(a.label)}">${ic(a.icon, 'sm')}</button>`).join('')}<button class="icon-btn" data-menu title="Actions">${ic('more', 'sm')}</button></td></tr>`;
      }).join('')}</tbody></table>${list.length > st.limit ? `<button class="btn more" data-r="more">Afficher plus (${list.length - st.limit} restants)</button>` : ''}`;
  };
  host.addEventListener('input', debounce(e => { if (e.target.dataset.r === 'q') { st.q = e.target.value; draw(); } }, 180));
  host.addEventListener('change', e => {
    const r = e.target.dataset.r;
    if (r === 'from' || r === 'to') { st[r] = e.target.value; draw(); }
    else if (r === 'arch') { st.arch = e.target.checked; draw(); }
    else if (e.target.dataset.rf) { st.f[e.target.dataset.rf] = e.target.value; draw(); }
  });
  host.addEventListener('click', e => {
    const b = e.target.closest('[data-r],[data-s],[data-menu],[data-pa],[data-xb]');
    const tr = e.target.closest('tbody tr[data-id]');
    if (b && b.dataset.s !== undefined) { if (b.classList.contains('nosort')) return; const k = b.dataset.s; if (st.sort === k) st.dir *= -1; else { st.sort = k; st.dir = 1; } draw(); return; }
    if (b && b.dataset.xb !== undefined) { o.extraBtns[+b.dataset.xb].run(); return; }
    if (b && b.dataset.menu !== undefined) { e.stopPropagation(); const r = DB.get(col, tr.dataset.id); popMenu(b, rowActions(col, r)); return; }
    if (b && b.dataset.pa !== undefined) { e.stopPropagation(); const r = DB.get(col, tr.dataset.id); const prim = (def.actions || []).filter(a => a.primary && (!a.show || a.show(r))); prim[+b.dataset.pa].run(r); return; }
    if (b && b.dataset.r) {
      const r = b.dataset.r;
      if (r === 'new') openForm(col, null, o.preset ? o.preset() : {});
      else if (r === 'csv') { exportCSV(col, rows()); }
      else if (r === 'imp') importCSVDialog(col);
      else if (r === 'print') printTable(o.title || def.plural, col, rows(), cols);
      else if (r === 'more') { st.limit += 300; draw(); }
      return;
    }
    if (tr && e.target.tagName !== 'INPUT') openForm(col, tr.dataset.id);
  });
  draw();
  return { draw };
}

/* ---------- Impression ---------- */
function printHTML(title, inner, { draft = false } = {}) {
  const pa = $('#printArea');
  pa.innerHTML = `<div class="ph"><span><b>${esc(APP.name)}</b> — ${esc(title)}</span><span>Édité le ${esc(fmtDT(nowStamp()))}</span></div>${draft ? '<div class="pdraft">PROJET — document généré non signé, soumis à relecture et validation hiérarchique</div>' : ''}${inner}`;
  document.body.classList.add('print-mode');
  const done = () => { document.body.classList.remove('print-mode'); pa.innerHTML = ''; window.removeEventListener('afterprint', done); };
  window.addEventListener('afterprint', done);
  setTimeout(() => { window.print(); setTimeout(() => { if (document.body.classList.contains('print-mode')) done(); }, 1500); }, 50);
}
function printTable(title, col, rows, cols) {
  const inner = `<h2 style="margin:0 0 8px">${esc(title)}</h2><p style="font-size:9pt">${rows.length} élément(s)</p><table><thead><tr>${cols.map(f => `<th>${esc(f.l)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${cols.map(f => `<td>${esc(f.cell ? f.text ? f.text(r) : '' : displayValue(col, f, r[f.k]))}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  printHTML(title, inner);
}

/* ---------- Téléchargement de fichiers (local, sans réseau) ---------- */
function download(name, content, mime = 'text/plain;charset=utf-8') {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 500);
}
function stampName() { const d = new Date(); return iso(d).replace(/-/g, '') + '-' + pad(d.getHours()) + pad(d.getMinutes()); }
function copyText(text) {
  const fallback = () => { const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (e) { } ta.remove(); return ok; };
  if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text).then(() => true, () => fallback());
  return Promise.resolve(fallback());
}
