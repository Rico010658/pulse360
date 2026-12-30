/* ==========================================================================
   Module 29 : données — sauvegardes JSON (chiffrement facultatif), import /
   export CSV, sauvegarde automatique dans un fichier, corbeille, historique,
   verrouillage d'écran, mode démonstration et réinitialisation.
   Aucune donnée ne quitte le poste : tout passe par des fichiers locaux.
   ========================================================================== */
const MAX_IMPORT = 50 * 1024 * 1024;

/* ---------- Sauvegarde JSON ---------- */
function backupPayload(cols, { settings = true, extras = true } = {}) {
  const full = !cols;
  const o = { app: 'PILOTCOM', schema: S.schema, version: APP.version, exportedAt: nowStamp(), partial: !full, createdAt: S.createdAt, rev: S.rev, data: {} };
  for (const col of cols || COLS().concat(LEGACY_COLS.filter(c => (S.data[c] || []).length))) if (DEFS[col] || LEGACY_COLS.includes(col)) o.data[col] = DB.all(col);
  if (settings) o.settings = S.settings;
  if (full && extras) { o.trash = S.trash; o.history = S.history; o.notif = S.notif; o.meta = S.meta; }
  return o;
}
function markExported() { S.meta.lastExport = nowStamp(); CACHE = { rev: -1 }; touch(); }
function quickBackup() {
  download('PILOTCOM-sauvegarde-' + stampName() + '.json', JSON.stringify(backupPayload()), 'application/json');
  markExported();
  toast('Sauvegarde complète exportée (fichier JSON non chiffré). Rangez-la sur un support autorisé.', 'ok', 5000);
}
const COL_GROUPS = () => {
  const g = {}; for (const col of COLS()) { const p = PAGES.find(x => x.id === DEFS[col].page); const k = p ? p.label : DEFS[col].page; (g[k] = g[k] || []).push(col); } return g;
};
async function exportDialog() {
  const m = modal({ title: 'Exporter une sauvegarde', size: 'wide' });
  const G = COL_GROUPS();
  m.body.innerHTML = `<div class="form">
    <div class="fld full"><label>Contenu</label><div class="seg"><button data-sc="full" class="on">Sauvegarde complète</button><button data-sc="part">Sélection de modules</button></div></div>
    <div class="fld full hide" data-part><label>Modules à exporter</label><div class="grid g3">${Object.entries(G).map(([l, cols]) => `<label class="chk"><input type="checkbox" data-g="${esc(cols.join(','))}" checked> ${esc(l)}</label>`).join('')}</div><small>Un export partiel s'importe uniquement en mode « fusion ». Il ne contient ni la corbeille ni l'historique.</small></div>
    <div class="fld full"><label class="chk"><input type="checkbox" data-enc ${CryptoBox.available() ? '' : 'disabled'}> Chiffrer le fichier (AES-GCM 256 bits, clé dérivée du mot de passe par PBKDF2)</label>${CryptoBox.available() ? '' : '<small>Web Crypto est indisponible dans ce navigateur : le chiffrement ne peut pas être proposé.</small>'}</div>
    <div class="fld hide" data-pw1><label>Mot de passe (12 caractères minimum conseillés)</label><input type="password" data-k="pw" autocomplete="new-password"></div>
    <div class="fld hide" data-pw2><label>Confirmation</label><input type="password" data-k="pw2" autocomplete="new-password"></div>
    <div class="fld full hide" data-pwn><div class="notice warn">${ic('alert')}<div>Le mot de passe n'est enregistré nulle part : s'il est perdu, la sauvegarde chiffrée est <b>irrécupérable</b>.</div></div></div></div>`;
  let scope = 'full';
  m.body.addEventListener('click', e => { const b = e.target.closest('[data-sc]'); if (!b) return; scope = b.dataset.sc; $$('[data-sc]', m.body).forEach(x => x.classList.toggle('on', x === b)); $('[data-part]', m.body).classList.toggle('hide', scope !== 'part'); });
  $('[data-enc]', m.body).onchange = e => ['[data-pw1]', '[data-pw2]', '[data-pwn]'].forEach(s => $(s, m.body).classList.toggle('hide', !e.target.checked));
  m.foot.innerHTML = `<span class="sp"></span><button class="btn" data-c>Annuler</button><button class="btn primary" data-ok>${ic('download', 'sm')} Exporter</button>`;
  m.foot.querySelector('[data-c]').onclick = () => m.close();
  m.foot.querySelector('[data-ok]').onclick = async () => {
    const enc = $('[data-enc]', m.body).checked; const pw = $('[data-k=pw]', m.body).value, pw2 = $('[data-k=pw2]', m.body).value;
    if (enc && pw.length < 8) { toast('Mot de passe trop court (8 caractères minimum).', 'err'); return; }
    if (enc && pw !== pw2) { toast('Les deux mots de passe ne correspondent pas.', 'err'); return; }
    const cols = scope === 'part' ? $$('[data-g]', m.body).filter(x => x.checked).flatMap(x => x.dataset.g.split(',')) : null;
    if (cols && !cols.length) { toast('Sélectionnez au moins un module.', 'err'); return; }
    let content = JSON.stringify(backupPayload(cols));
    const btn = m.foot.querySelector('[data-ok]'); btn.disabled = true; btn.textContent = 'Préparation…';
    try { if (enc) content = await CryptoBox.encrypt(content, pw); }
    catch (e) { toast('Chiffrement impossible : ' + e.message, 'err'); btn.disabled = false; return; }
    download(`PILOTCOM-${cols ? 'export-partiel' : 'sauvegarde'}${enc ? '-chiffree' : ''}-${stampName()}.json`, content, 'application/json');
    if (!cols) markExported();
    m.close(true); toast(enc ? 'Sauvegarde chiffrée exportée.' : 'Sauvegarde exportée (non chiffrée).', 'ok', 4500);
  };
}
function readFileText(file) { return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); r.readAsText(file, 'utf-8'); }); }
function readFileBuffer(file) { return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); r.readAsArrayBuffer(file); }); }
function pickFile(accept) {
  return new Promise(res => { const i = document.createElement('input'); i.type = 'file'; i.accept = accept; i.style.display = 'none'; document.body.appendChild(i); i.onchange = () => { res(i.files[0] || null); i.remove(); }; i.click(); });
}
async function askPassword(title, intro) {
  const v = await formDlg(title, [{ k: 'pw', l: 'Mot de passe', t: 'password', req: true }], {}, { ok: 'Déchiffrer', intro });
  return v ? v.pw : null;
}
/** Lecture et contrôle d'un fichier de sauvegarde (chiffré ou non). */
async function parseBackupFile(file) {
  if (!file) return null;
  if (file.size > MAX_IMPORT) throw new Error('Fichier trop volumineux (50 Mo maximum).');
  let raw; try { raw = JSON.parse(await readFileText(file)); } catch (e) { throw new Error("Le fichier n'est pas un JSON lisible."); }
  if (raw && raw.format === 'PILOTCOM-ENC') {
    for (let attempt = 0; attempt < 3; attempt++) {
      const pw = await askPassword('Sauvegarde chiffrée', 'Ce fichier est chiffré. Saisissez le mot de passe choisi lors de l’export.');
      if (pw == null) return null;
      try { raw = JSON.parse(await CryptoBox.decrypt(raw, pw)); break; } catch (e) { toast(e.message, 'err'); if (attempt === 2) return null; }
    }
  }
  const st = sanitizeState(raw);
  return { st, partial: !!raw.partial, exportedAt: raw.exportedAt || '', version: raw.version || '', hasSettings: !!raw.settings };
}
async function importBackupDialog(file) {
  let p;
  try { p = await parseBackupFile(file || await pickFile('.json,application/json')); } catch (e) { toast(e.message, 'err', 6000); return; }
  if (!p) return;
  const cnt = col => (p.st.data[col] || []).length;
  const rows = COLS().filter(c => cnt(c) || DB.all(c).length).map(c => `<tr><td>${esc(DEFS[c].plural)}</td><td>${DB.all(c).length}</td><td>${cnt(c)}</td></tr>`).join('');
  const m = modal({ title: 'Importer une sauvegarde', size: 'wide' });
  m.body.innerHTML = `<p>Sauvegarde ${p.partial ? '<b>partielle</b>' : 'complète'}${p.exportedAt ? ' exportée le ' + esc(fmtDT(p.exportedAt)) : ''}${p.version ? ' (version ' + esc(p.version) + ')' : ''}. Le contenu a été contrôlé et assaini (clés interdites, types, tailles).</p>
    <table class="t static"><thead><tr><th class="nosort">Collection</th><th class="nosort">Actuellement</th><th class="nosort">Dans le fichier</th></tr></thead><tbody>${rows || '<tr><td colspan="3">Aucune donnée.</td></tr>'}</tbody></table>
    <div class="form" style="margin-top:12px"><div class="fld full"><label>Mode d'import</label>
      <label class="chk"><input type="radio" name="im" value="merge" checked> <b>Fusionner</b> : ajoute les fiches absentes ; pour une fiche présente des deux côtés, conserve la version la plus récente. Les paramètres actuels sont conservés.</label>
      <label class="chk" ${p.partial ? 'style="opacity:.5"' : ''}><input type="radio" name="im" value="replace" ${p.partial ? 'disabled' : ''}> <b>Remplacer</b> toutes les données et paramètres actuels par ceux du fichier.</label></div>
      <div class="fld full"><label class="chk"><input type="checkbox" data-pre checked> Exporter d'abord une sauvegarde de la base actuelle (recommandé)</label></div></div>`;
  m.foot.innerHTML = `<span class="sp"></span><button class="btn" data-c>Annuler</button><button class="btn primary" data-ok>Importer</button>`;
  m.foot.querySelector('[data-c]').onclick = () => m.close();
  m.foot.querySelector('[data-ok]').onclick = async () => {
    const mode = $('input[name=im]:checked', m.body).value;
    if (mode === 'replace' && !(await confirmDlg('Toutes les données actuelles seront remplacées. Continuer ?', { ok: 'Remplacer', danger: true }))) return;
    if ($('[data-pre]', m.body).checked) quickBackup();
    const n = mode === 'replace' ? replaceState(p.st) : mergeState(p.st);
    m.close(true); toast(mode === 'replace' ? 'Sauvegarde restaurée.' : `Fusion terminée : ${n.added} fiche(s) ajoutée(s), ${n.updated} mise(s) à jour.`, 'ok', 5000);
  };
}
function afterStateChange() { CACHE = { rev: -1 }; initSettingsDefaults(); if (typeof runMigrations === 'function') runMigrations(); applyPrefs(); touch(); persistNow(); render(); }
function replaceState(st) { S = st; afterStateChange(); return {}; }
function mergeState(st) {
  let added = 0, updated = 0;
  for (const col of Object.keys(st.data)) {
    const cur = DB.all(col);
    for (const r of st.data[col]) {
      const i = cur.findIndex(x => x.id === r.id);
      if (i < 0) { cur.push(r); added++; }
      else if ((r.updatedAt || '') > (cur[i].updatedAt || '')) { cur[i] = r; updated++; }
    }
  }
  const tids = new Set(S.trash.map(t => t.tid)); S.trash = S.trash.concat(st.trash.filter(t => !tids.has(t.tid))).slice(0, 2000);
  S.history = S.history.concat(st.history).sort((a, b) => String(b.ts).localeCompare(String(a.ts))).slice(0, 5000);
  S.history.unshift({ ts: nowStamp(), action: 'Import (fusion)', col: 'tasks', id: '', label: `${added} ajout(s), ${updated} mise(s) à jour`, changes: [] });
  afterStateChange(); return { added, updated };
}

/* ---------- CSV ---------- */
const csvFields = col => allFields(col).filter(f => !['section', 'info', 'password', 'comments'].includes(f.t) && !f.hidden);
function csvCell(v, isNum) {
  let s = v == null ? '' : String(v);
  if (isNum) s = s.replace('.', ',');
  else if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;                 // neutralise les formules (injection CSV)
  return /[;"\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}
function exportCSV(col, rows) {
  const F = csvFields(col);
  const lines = [F.map(f => csvCell(f.l)).join(';')].concat(rows.map(r => F.map(f => csvCell(displayValue(col, f, r[f.k]), f.t === 'number')).join(';')));
  download(`PILOTCOM-${col}-${stampName()}.csv`, '﻿' + lines.join('\r\n'), 'text/csv;charset=utf-8');
  toast(`${rows.length} ligne(s) exportée(s) au format CSV (séparateur « ; », compatible Excel).`);
}
function parseCSV(text) {
  text = text.replace(/^﻿/, '');
  const first = text.split(/\r?\n/)[0] || '';
  const sep = [';', '\t', ','].map(s => [s, first.split(s).length]).sort((a, b) => b[1] - a[1])[0][0];
  const out = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"' && cell === '') q = true;
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); cell = ''; if (row.some(x => x.trim() !== '')) out.push(row); row = []; }
    else cell += c;
    if (out.length > 20000) break;
  }
  row.push(cell); if (row.some(x => x.trim() !== '')) out.push(row);
  return { sep, header: out[0] || [], rows: out.slice(1) };
}
function decodeCSV(buf) { try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch (e) { return new TextDecoder('windows-1252').decode(buf); } }
function csvDate(s) {
  s = s.trim(); if (!s) return '';
  let m = s.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})/); if (m) { const y = m[3].length === 2 ? '20' + m[3] : m[3]; return `${y}-${pad(+m[2])}-${pad(+m[1])}`; }
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[1]}-${m[2]}-${m[3]}` : s;
}
function csvValue(col, f, raw) {
  const s = String(raw ?? '').replace(/^'(?=[=+\-@])/, '').trim();
  switch (f.t) {
    case 'date': return csvDate(s);
    case 'time': { const m = s.match(/^(\d{1,2})[:hH](\d{2})/); return m ? pad(+m[1]) + ':' + m[2] : s; }
    case 'number': case 'percent': { if (!s) return ''; const n = Number(s.replace(/\s/g, '').replace('%', '').replace(',', '.')); return Number.isFinite(n) ? n : s; }
    case 'bool': return /^(oui|o|x|1|vrai|true|yes)$/i.test(s);
    case 'checklist': return s ? s.split(/\s*\|\s*/).filter(Boolean).map(x => { const d = /^\[[xX]\]/.test(x); return { t: x.replace(/^\[[ xX]?\]\s*/, ''), done: d }; }) : [];
    case 'ref': { if (!s) return ''; const r = DB.all(f.ref).find(o => norm(DEFS[f.ref].title(o)) === norm(s)) || DB.all(f.ref).find(o => norm(DEFS[f.ref].title(o)).startsWith(norm(s))); return r ? r.id : { bad: s }; }
    case 'recurrence': { const r = REC.find(x => norm(x[1]) === norm(s) || x[0] === s); return r ? r[0] : ''; }
    case 'module': { const p = PAGES.find(x => norm(x.label) === norm(s) || x.id === s); return p ? p.id : ''; }
    case 'select': case 'status': { if (!s) return ''; const o = optionsFor(f, col, '').find(x => norm(x[1]) === norm(s) || norm(x[0]) === norm(s)); return o ? o[0] : { bad: s }; }
    default: return s;
  }
}
async function importCSVDialog(col) {
  const def = DEFS[col]; const file = await pickFile('.csv,.txt,text/csv'); if (!file) return;
  if (file.size > MAX_IMPORT) { toast('Fichier trop volumineux.', 'err'); return; }
  const P = parseCSV(decodeCSV(await readFileBuffer(file)));
  if (!P.rows.length) { toast('Aucune ligne de données trouvée dans le fichier.', 'err'); return; }
  const F = csvFields(col);
  const map = P.header.map(h => { const n = norm(h); const f = F.find(x => norm(x.l) === n || norm(x.k) === n) || F.find(x => n && norm(x.l).startsWith(n)); return f ? f.k : ''; });
  const st = { dup: 'skip' };
  const m = modal({ title: `Importer des ${def.plural.toLowerCase()} (CSV)`, size: 'wide' });
  const build = () => P.rows.map((cells, i) => {
    const rec = defaultsFor(col); const bad = [];
    map.forEach((k, j) => { if (!k) return; const f = F.find(x => x.k === k); const v = csvValue(col, f, cells[j]); if (v && typeof v === 'object' && v.bad) bad.push(`${f.l} : « ${v.bad} » inconnu`); else if (!(v === '' && rec[k] !== undefined && f.t === 'status')) rec[k] = v; });
    if (def.beforeSave && col === 'vehicules') def.beforeSave(rec, null);
    const keys = (def.uniq || []).filter(k => rec[k]);
    const existing = keys.length ? DB.all(col).find(o => keys.some(k => norm(o[k]) === norm(rec[k]))) : null;
    const inFile = keys.length ? P.rows.slice(0, i).some((c2, j2) => keys.some(k => { const jj = map.indexOf(k); return jj >= 0 && norm(c2[jj]) === norm(cells[jj]); })) : false;
    if (existing && st.dup === 'update') { rec.id = existing.id; }
    const v = validateRecord(col, existing && st.dup === 'update' ? Object.assign(clone(existing), rec) : rec, !(existing && st.dup === 'update'));
    const errs = bad.concat(Object.entries(v.fieldErr).map(([k, e]) => fieldLabel(col, k) + ' : ' + e), existing && st.dup === 'update' ? [] : v.errors.filter(e => !existing || st.dup !== 'skip'));
    return { i, rec, existing, inFile, errs, state: inFile ? 'doublon (fichier)' : existing ? (st.dup === 'skip' ? 'doublon (ignoré)' : 'mise à jour') : errs.length ? 'erreur' : 'à créer' };
  });
  const draw = () => {
    const R = build(); const ok = R.filter(r => !r.inFile && !r.errs.length && (!r.existing || st.dup === 'update'));
    const vis = F.filter(f => map.includes(f.k)).slice(0, 6);
    m.body.innerHTML = `<p class="muted small">${P.rows.length} ligne(s) lue(s) · séparateur détecté « ${P.sep === '\t' ? 'tabulation' : esc(P.sep)} ». Vérifiez la correspondance des colonnes puis l'aperçu.</p>
      <div class="grid g3">${P.header.map((h, j) => `<div class="fld"><label>${esc(short(h, 40) || '(sans titre)')}</label><select data-map="${j}"><option value="">— ignorer —</option>${F.map(f => `<option value="${esc(f.k)}" ${map[j] === f.k ? 'selected' : ''}>${esc(f.l)}${f.req ? ' *' : ''}</option>`).join('')}</select></div>`).join('')}</div>
      ${(def.uniq || []).length ? `<div class="fld" style="margin:10px 0"><label>Fiches déjà existantes (même ${esc(def.uniq.map(k => fieldLabel(col, k)).join(' / '))})</label><select data-dup><option value="skip" ${st.dup === 'skip' ? 'selected' : ''}>Ignorer les doublons</option><option value="update" ${st.dup === 'update' ? 'selected' : ''}>Mettre à jour la fiche existante</option></select></div>` : ''}
      <div class="notice ${R.some(r => r.errs.length) ? 'warn' : ''}">${ic('info')}<div><b>${ok.length}</b> ligne(s) importable(s) · ${R.filter(r => r.errs.length && !r.inFile).length} en erreur · ${R.filter(r => r.existing || r.inFile).length} doublon(s). Les lignes en erreur ne seront pas importées.</div></div>
      <div style="max-height:320px;overflow:auto"><table class="t static"><thead><tr><th class="nosort">Ligne</th><th class="nosort">État</th>${vis.map(f => `<th class="nosort">${esc(f.l)}</th>`).join('')}<th class="nosort">Contrôles</th></tr></thead><tbody>${R.slice(0, 200).map(r => `<tr class="${r.errs.length && !r.inFile ? 'r-late' : r.existing || r.inFile ? 'r-arch' : ''}"><td>${r.i + 2}</td><td>${esc(r.state)}</td>${vis.map(f => `<td>${esc(short(displayValue(col, f, r.rec[f.k]), 40))}</td>`).join('')}<td class="small">${esc(r.errs.join(' · '))}</td></tr>`).join('')}</tbody></table></div>`;
    m.foot.innerHTML = `<span class="sp"></span><button class="btn" data-c>Annuler</button><button class="btn primary" data-ok ${ok.length ? '' : 'disabled'}>Importer ${ok.length} ligne(s)</button>`;
    m.foot.querySelector('[data-c]').onclick = () => m.close();
    m.foot.querySelector('[data-ok]').onclick = () => {
      let c = 0, u = 0;
      for (const r of ok) { if (r.existing) { DB.update(col, Object.assign(clone(r.existing), r.rec), { action: 'Import CSV (mise à jour)' }); u++; } else { DB.insert(col, r.rec, { action: 'Import CSV' }); c++; } }
      m.close(true); toast(`Import terminé : ${c} création(s), ${u} mise(s) à jour.`); rerender();
    };
  };
  m.body.addEventListener('change', e => { if (e.target.dataset.map != null) { map[+e.target.dataset.map] = e.target.value; draw(); } else if (e.target.dataset.dup != null) { st.dup = e.target.value; draw(); } });
  draw();
}

/* ---------- Verrouillage d'écran (masquage, PAS un chiffrement) ---------- */
let lockIdle = Date.now();
async function lockHash(pw, salt) { return CryptoBox.hash(salt + '|' + pw); }
function showLock() {
  if (!S.settings.lock || $('#lockScr')) return;
  persistNow();
  document.body.classList.add('locked');
  const d = document.createElement('div'); d.id = 'lockScr';
  d.innerHTML = `<div class="lock-box"><div class="brand-logo" style="margin:0 auto 10px">PC</div><h2>PILOT'COM verrouillé</h2>
    <p class="muted small">Écran de verrouillage : il masque l'affichage en votre absence. <b>Il ne chiffre pas les données stockées</b> dans le navigateur.</p>
    <input type="password" id="lockPw" placeholder="Mot de passe de déverrouillage" autocomplete="current-password"><div class="emsg" id="lockErr"></div>
    <button class="btn primary" id="lockGo" style="width:100%;justify-content:center">${ic('lock', 'sm')} Déverrouiller</button>
    <button class="btn sm" id="lockForgot" style="margin-top:10px">Mot de passe oublié ?</button></div>`;
  document.body.appendChild(d);
  const tryU = async () => {
    const pw = $('#lockPw').value;
    if (await lockHash(pw, S.settings.lock.salt) === S.settings.lock.hash) { d.remove(); document.body.classList.remove('locked'); lockIdle = Date.now(); }
    else { $('#lockErr').textContent = 'Mot de passe incorrect.'; $('#lockPw').select(); }
  };
  $('#lockGo').onclick = tryU; $('#lockPw').onkeydown = e => { if (e.key === 'Enter') tryU(); };
  $('#lockForgot').onclick = () => { $('#lockErr').innerHTML = "Le mot de passe n'est pas récupérable. Seule une réinitialisation complète de PILOT'COM (effacement des données de ce navigateur) permet de repartir, puis la restauration d'une sauvegarde exportée. <button class='btn sm danger' id='lockReset'>Réinitialiser l'application</button>"; $('#lockReset').onclick = async () => { if (prompt('Tapez EFFACER pour supprimer toutes les données locales de PILOT’COM :') === 'EFFACER') resetAll(true); }; };
  setTimeout(() => $('#lockPw') && $('#lockPw').focus(), 30);
}
function initLock() {
  ['mousemove', 'keydown', 'mousedown', 'wheel', 'touchstart'].forEach(ev => document.addEventListener(ev, () => { lockIdle = Date.now(); }, { passive: true }));
  setInterval(() => { const m = +S.settings.lockMinutes; if (S.settings.lock && m > 0 && !$('#lockScr') && Date.now() - lockIdle > m * 60000) showLock(); }, 15000);
  if (S.settings.lock) showLock();
}

/* ---------- Démonstration (données entièrement fictives) et réinitialisation ---------- */
function totalRecords() { return COLS().reduce((s, c) => s + DB.all(c).length, 0); }
function buildDemo() {
  const t = today(), d = n => addDays(t, n), L = S.settings.lists;
  const R = L.responsables, sv = L.services;
  const ins = (col, r, o) => DB.insert(col, Object.assign(defaultsFor(col), r), o || { action: 'Création (démonstration)' });
  // Tâches
  const tk = [
    ['Préparer le comité de direction mensuel', 'Management', 'Haute', 'En cours', 2, 40, R[1]], ['Mettre à jour le tableau des effectifs de la section', 'Administratif', 'Normale', 'À faire', 9, 0, R[2]],
    ['Répondre à la note du bureau logistique', 'Courrier', 'Urgente', 'En cours', -2, 60, R[1]], ['Faire valider la note de service « accueil »', 'Administratif', 'Haute', 'En attente de validation', 4, 90, R[0]],
    ['Relancer le prestataire chauffage (bâtiment B)', 'Logistique', 'Normale', 'En attente de réponse', 6, 50, R[3]], ['Inventaire annuel des fournitures', 'Matériel', 'Basse', 'À faire', 21, 0, R[3]],
    ['Organiser la cérémonie de fin d’année', 'Management', 'Haute', 'À faire', 12, 10, R[1]], ['Archiver les dossiers 2025', 'Administratif', 'Basse', 'Terminée', -6, 100, R[2]],
    ['Bilan trimestriel espaces verts', 'Espaces verts', 'Normale', 'Terminée', -15, 100, R[4]], ['Point hebdomadaire avec le chef de section', 'Management', 'Normale', 'À faire', 1, 0, R[1]],
  ];
  tk.forEach(([titre, categorie, priorite, statut, e, avancement, responsable], i) => ins('tasks', { titre, categorie, priorite, statut, echeance: d(e), debut: d(e - 10), avancement, responsable, recurrence: i === 9 ? 'hebdomadaire' : '', checklist: i === 0 ? [{ t: "Arrêter l'ordre du jour", done: true }, { t: 'Réserver la salle', done: true }, { t: 'Diffuser la convocation', done: false }] : [], createdAt: d(-30 + i * 2) + 'T08:00:00.000Z', closedAt: statut === 'Terminée' ? d(e) : undefined }));
  // Agenda
  ins('events', { titre: 'Réunion de coordination EM', type: 'Réunion', date: d(1), heureDebut: '09:30', heureFin: '11:00', lieu: 'Salle de réunion 2', rappel: 1 });
  ins('events', { titre: 'Visite des installations (autorité)', type: 'Événement', date: d(3), heureDebut: '14:00', heureFin: '16:30', lieu: 'Quartier — site principal' });
  ins('events', { titre: 'Point budgétaire', type: 'Rendez-vous', date: d(1), heureDebut: '10:30', heureFin: '11:30', lieu: 'Bureau finances' });
  ins('events', { titre: 'Formation logiciel de gestion', type: 'Formation', date: d(8), dateFin: d(9), lieu: 'Salle informatique' });
  // Courrier
  [['Arrivée', -12, 'Demande d’hébergement de stagiaires', 'Centre de formation (fictif)', '', 'Traité'], ['Arrivée', -4, 'Note relative aux contrôles périodiques', 'État-major', '', 'À traiter'], ['Départ', -15, 'Demande de devis — réfection de la cour', '', 'Prestataire fictif', 'En attente de réponse'], ['Départ', -2, 'Compte rendu d’activité mensuel', '', 'État-major', 'Traité'], ['Arrivée', -1, 'Invitation cérémonie', 'Groupement départemental', '', 'Enregistré']]
    .forEach(([sens, j, objet, expediteur, destinataire, statut], i) => ins('courriers', { sens, date: d(j), objet, expediteur, destinataire, statut, service: sv[i % sv.length], reponseAttendue: statut === 'En attente de réponse', dateLimite: i === 1 ? d(3) : '', dateTraitement: statut === 'Traité' ? d(j + 2) : '' }));
  // Espaces verts
  // Un seul jardinier (identité fictive) ; d'autres agents peuvent être ajoutés dans l'onglet « Agents ».
  const ag = [ins('gv_agents', { grade: 'Adjoint technique', nom: 'EXEMPLE', prenom: 'Camille (fictif)', fonction: 'Agent des espaces verts', quotite: '100 %', heuresJour: 7, heureDebut: '08:00', competences: 'Tonte, taille, petit entretien mécanique', habilitations: 'Autorisation de conduite tondeuse autoportée (fictive)', actif: true, prochainEntretien: d(45) })];
  const eq = ins('gv_equipements', { reference: 'EQ-TD-01', designation: 'Tondeuse autoportée', type: 'Tondeuse', etat: 'Bon', affecteA: ag[0].id, prochaineVerif: d(30) });
  ins('gv_entretiens', { agent: ag[0].id, type: 'Entretien annuel', datePrevue: d(9), heure: '10:00', statut: 'Programmé' });
  ins('gv_absences', { agent: ag[0].id, type: 'Congé annuel', debut: d(15), fin: d(19) });
  [[-3, 'Ramassage des feuilles', 'Abords bâtiment A', 'Réalisée', 'ev-feuilles'], [-1, 'Élagage', 'Parc nord', 'Réalisée', 'ev-elagage'], [-1, 'Tour de surveillance des infrastructures', 'Ensemble du site', 'Réalisée', 'surv-tour'], [2, 'Entretien du matériel', 'Atelier / local matériel', 'Planifiée', 'mat-hiver']]
    .forEach(([j, nature, zone, statut, guide]) => ins('gv_interventions', { date: d(j), heure: '08:00', agent: ag[0].id, nature, zone, duree: guide === 'surv-tour' ? 0.5 : 3, statut, guide }));
  ins('gv_anomalies', { date: d(-2), zone: 'Parc nord', gravite: 'Élevée', statut: 'Ouverte', description: 'Branche menaçant de tomber au-dessus du cheminement piéton.', echeance: d(3) });
  ins('gv_fournitures', { designation: 'Sacs de végétaux', quantite: 50, unite: 'unité(s)', urgence: 'Normale', dateBesoin: d(10), statut: 'À commander' });
  ins('gv_modeles', { titre: 'Contrôle hebdomadaire du stock de sel et du matériel de déneigement', nature: 'Déneigement / salage', zone: 'Poste de garde / accès', agent: ag[0].id, recurrence: 'hebdomadaire', debut: d(7), fin: d(90), heure: '13:30', duree: 0.5, actif: true });
  // Hébergements
  const lg = [['LOG-A-01', 'T2', 'Bâtiment A', 'GAV'], ['LOG-A-02', 'T3', 'Bâtiment A', 'GAV'], ['LOG-C-11', 'Studio', 'Bâtiment C', 'CSTAGN'], ['LOG-C-12', 'Studio', 'Bâtiment C', 'Stagiaire'], ['LOG-C-13', 'Chambre', 'Bâtiment C', 'Stagiaire']]
    .map(([reference, type, batiment, categorie]) => ins('heb_logements', { reference, type, batiment, categorie, capacite: 1, etat: 'Disponible' }));
  ins('heb_attributions', { beneficiaire: 'GAV-2026-031', categorie: 'GAV', logement: lg[0].id, statut: 'Occupée', entree: d(-200), edlEntree: d(-200), clesRemises: true });
  ins('heb_attributions', { beneficiaire: 'CST-2026-014', categorie: 'CSTAGN', logement: lg[2].id, statut: 'Occupée', entree: d(-40), sortie: d(5), edlEntree: d(-40), clesRemises: true });
  ins('heb_attributions', { beneficiaire: 'STG-2027-002', categorie: 'Stagiaire', logement: lg[3].id, statut: 'En attente de validation', dateDemande: d(-3), entree: d(14), sortie: d(60) });
  ins('heb_anomalies', { logement: lg[1].id, date: d(-5), description: 'Fuite sous l’évier de la cuisine.', statut: 'Intervention demandée', echeance: d(4), origine: 'Visite de contrôle' });
  // Badges (aucun code d'accès)
  ins('badges', { reference: 'BDG-0142', type: 'Badge', titulaire: 'Titulaire T-1187', service: sv[1], operation: 'Première attribution', statut: 'Attribué', dateAttribution: d(-90), restitutionPrevue: d(4) });
  ins('badges', { reference: 'TLC-0031', type: 'Télécommande', titulaire: 'Titulaire T-1202', service: sv[3], operation: 'Première attribution', statut: 'En attente de validation', dateDemande: d(-2) });
  ins('badges', { reference: 'BDG-0098', type: 'Badge', titulaire: 'Titulaire T-1033', service: sv[0], operation: 'Perte déclarée', statut: 'Perte déclarée', dateDemande: d(-1) });
  // Pool automobile
  const vh = [['AA-101-AA', 'Berline (fictive)', 'Véhicule léger', 41200, 52, 42000, 120], ['AA-202-BB', 'Utilitaire (fictif)', 'Utilitaire', 88400, 6, 90000, 25], ['AA-303-CC', 'Minibus (fictif)', 'Minibus', 23100, 150, 30000, 300]]
    .map(([immat, modele, type, kmActuel, e, kmEntretien, ct]) => ins('vehicules', { immat, modele, type, energie: 'Gazole', places: type === 'Minibus' ? 9 : 5, statut: 'Disponible', kmActuel, dateEntretien: d(e), kmEntretien, dateCT: d(ct), dateAssurance: d(200) }));
  ins('reservations', { vehicule: vh[0].id, demandeur: 'Demandeur — État-major', service: sv[1], motif: 'Réunion à l’extérieur', debutDate: d(1), debutHeure: '08:00', finDate: d(1), finHeure: '18:00', statut: 'Confirmée' });
  ins('reservations', { vehicule: vh[2].id, demandeur: 'Demandeur — Bureau communication', service: sv[5], motif: 'Transport de stagiaires', debutDate: d(4), debutHeure: '07:30', finDate: d(5), finHeure: '19:00', statut: 'En attente de validation' });
  ins('reservations', { vehicule: vh[1].id, demandeur: 'Demandeur — Bureau logistique', service: sv[3], motif: 'Livraison de matériel', debutDate: d(-2), debutHeure: '08:00', finDate: d(-1), finHeure: '17:00', statut: 'En cours', kmDepart: 88400 });
  ins('veh_suivi', { vehicule: vh[1].id, type: 'Pneumatiques', date: d(-20), km: 87900, statut: 'Clos', prestataire: 'Garage (fictif)', description: 'Remplacement des pneumatiques avant.', dateFin: d(-19) });
  // Matériels
  const mt = [['MAT-INF-01', 'Ordinateur portable', 'Informatique', 6, 2], ['MAT-FOU-03', 'Ramettes de papier A4', 'Fournitures', 8, 20], ['MAT-TEL-02', 'Téléphone mobile de service', 'Téléphonie', 3, 1], ['MAT-AV-01', 'Vidéoprojecteur', 'Audiovisuel', 1, 0]]
    .map(([reference, designation, categorie, quantite, seuil]) => ins('materiels', { reference, designation, categorie, quantite, seuil, etat: 'Bon', localisation: 'Magasin de la section' }));
  ins('mat_mouvements', { materiel: mt[1].id, date: d(-6), type: 'Sortie / consommation', quantite: 4, service: sv[0] });
  DB.patch('materiels', mt[3].id, { service: sv[5], dateAttribution: d(-20), dateRestitution: d(3) }, { action: 'Attribution (démonstration)' });
  // Vaguemestre
  ins('colis', { dateReception: d(-4), heure: '10:15', type: 'Colis', refSuivi: 'SUIVI-FICTIF-001', destinataire: 'Destinataire D-0457', service: sv[3], statut: 'Destinataire avisé', dateAvis: d(-4) });
  ins('colis', { dateReception: t, heure: '09:00', type: 'Lettre recommandée', destinataire: 'Destinataire D-0112', service: sv[1], statut: 'Reçu' });
  ins('colis', { dateReception: d(-8), type: 'Pli suivi', destinataire: 'Destinataire D-0300', service: sv[0], statut: 'Remis', dateAvis: d(-8), dateRemise: d(-7), remisA: 'Destinataire D-0300' });
  // Inspections
  ins('inspections', { intitule: 'Contrôle sécurité incendie — bâtiment A', categorie: 'Sécurité incendie', lieu: 'Bâtiment A', responsable: R[3], statut: 'Planifié', datePrevue: d(5), periodicite: 'semestrielle', checklist: (S.settings.checklists[0] || { items: [] }).items.map(x => ({ t: x, done: false })) });
  ins('inspections', { intitule: 'Contrôle des logements — bâtiment C', categorie: 'Hébergements', lieu: 'Bâtiment C', responsable: R[1], statut: 'Réalisé — anomalies à traiter', datePrevue: d(-10), dateRealisee: d(-9), anomalies: 'Détecteur de fumée défaillant (LOG-C-12).', actions: 'Remplacer le détecteur', echeanceResolution: d(2) });
  // Permanences
  const pp = [1, 2, 3, 4, 5].map(n => ins('perm_personnel', { identifiant: 'P-0' + n, libelle: 'Personnel P-0' + n, service: sv[0], actif: true }));
  ins('perm_indispos', { personnel: pp[1].id, debut: d(3), fin: d(7), motif: 'Formation' });
  const ws = startOfWeek(t);
  proposePerms({ from: ws, to: addDays(ws, 13), postes: [L.postesPermanence[0]], creneaux: ['Journée'], weekends: false })
    .forEach((p, i) => ins('permanences', Object.assign(p, i < 5 ? { statut: 'Validée', validePar: R[0], dateValidation: ws, observations: '' } : {})));
  ins('perm_echeances', { objet: 'Transmission du tableau de service du mois prochain', echeance: d(10), responsable: R[1], statut: 'À préparer' });
  // RAA
  ins('raa', { reference: 'RAA-2026-041', dateActe: d(-20), nature: 'Note de service', service: sv[0], objet: "Organisation de l'accueil", statut: 'Diffusé', dateDiffusion: d(-18) });
  ins('raa', { reference: 'RAA-2026-042', dateActe: d(-3), nature: 'Délégation de signature', service: sv[0], objet: 'Délégation — gestion courante (fictive)', statut: 'En cours de signature' });
  // Coordination
  ins('consignes', { date: d(-3), type: 'Temporaire', objet: 'Accès parking réservé visite du ' + fmtD(d(3)), contenu: 'Libérer les places 1 à 6 la veille au soir.', emetteur: R[0], priorite: 'Haute', validite: d(3), statut: 'Active' });
  ins('consignes', { date: d(-30), type: 'Permanente', objet: 'Classement des courriers arrivés', contenu: 'Enregistrement le jour même, numérotation automatique.', emetteur: R[0], priorite: 'Normale', statut: 'Active' });
  ins('decisions', { date: d(-7), decideur: R[0], objet: 'Réorganiser le magasin de la section', responsable: R[3], echeance: d(25), statut: 'À mettre en œuvre' });
  ins('reunions', { titre: 'Réunion de section', type: 'Réunion de section', date: d(-2), heure: '14:00', heureFin: '15:00', lieu: 'Bureau du chef de section', statut: 'Tenue — CR à rédiger', ordreDuJour: 'Activité de la semaine\nPréparation de la visite', actionsCR: '' });
  ins('reunions', { titre: 'Point hebdomadaire', type: 'Point hebdomadaire', date: d(4), heure: '09:00', heureFin: '09:45', statut: 'Convoquée', preparation: [{ t: 'Mettre à jour le tableau de bord', done: false }] });
  ins('demandes', { date: d(-9), service: 'État-major', objet: 'Mise à disposition d’une salle (séminaire)', responsable: R[1], echeance: d(1), statut: 'En attente de réponse' });
  ins('demandes', { date: d(-1), service: 'Bureau communication', objet: 'Photos de la cérémonie', responsable: R[2], echeance: d(15), statut: 'Reçue' });
}
async function loadDemo(ask = true) {
  if (ask && totalRecords() && !(await confirmDlg('Le mode démonstration remplace les données actuelles par des données fictives. Exportez d’abord une sauvegarde si nécessaire. Continuer ?', { ok: 'Charger la démonstration', danger: true }))) return;
  S.data = {}; S.trash = []; S.history = []; S.notif = { read: {}, snooze: {} };
  buildDemo(); S.meta.demo = true;
  afterStateChange(); go('dashboard');
  toast('Données de démonstration chargées : elles sont entièrement fictives.', 'ok', 5000);
}
async function clearData() {
  if (!(await confirmDlg('Supprimer toutes les fiches (les paramètres sont conservés) ? La corbeille et l’historique sont également vidés.', { ok: 'Tout supprimer', danger: true }))) return;
  S.data = {}; S.trash = []; S.history = []; S.notif = { read: {}, snooze: {} }; S.meta.demo = false; afterStateChange(); toast('Base vidée : vous démarrez avec une base vierge.');
}
async function resetAll(force) {
  if (!force && !(await confirmDlg("Réinitialisation complète : toutes les données ET les paramètres de PILOT'COM stockés dans ce navigateur seront définitivement effacés. Continuer ?", { ok: 'Réinitialiser', danger: true }))) return;
  try { localStorage.removeItem(APP.key); localStorage.removeItem(APP.key + '.welcome'); } catch (e) { }
  try { await FileSave.stop(); } catch (e) { }
  S = defaultState(); initSettingsDefaults(); persistNow();
  document.body.classList.remove('locked'); $('#lockScr')?.remove(); MODALS.slice().forEach(m => m.close(true));
  buildShell(); location.hash = '#/dashboard'; render(); showWelcome();
}

/* ---------- Accueil au premier lancement ---------- */
function showWelcome() {
  const m = modal({ title: "Bienvenue dans PILOT'COM", size: 'wide', onClose: () => { try { localStorage.setItem(APP.key + '.welcome', '1'); } catch (e) { } } });
  m.body.innerHTML = `<p>Assistant de pilotage et de gestion de la section commandement. Le logiciel fonctionne <b>entièrement hors ligne</b> : aucune donnée n'est transmise, tout est enregistré dans ce navigateur, sur ce poste.</p>
    <div class="grid g3 welcome">
      <button class="card" data-w="empty">${ic('plus', 'lg')}<b>Démarrer avec une base vierge</b><span class="muted small">Saisissez vos propres données.</span></button>
      <button class="card" data-w="demo">${ic('spark', 'lg')}<b>Explorer la démonstration</b><span class="muted small">Données entièrement fictives, relatives à aujourd'hui.</span></button>
      <button class="card" data-w="import">${ic('upload', 'lg')}<b>Restaurer une sauvegarde</b><span class="muted small">Fichier JSON exporté depuis PILOT'COM.</span></button></div>
    <div class="notice warn" style="margin-top:12px">${ic('alert')}<div>Pensez à <b>exporter régulièrement une sauvegarde</b> (bouton ${ic('save', 'sm')} en haut à droite) : vider les données de navigation du navigateur efface la base locale.</div></div>`;
  m.body.addEventListener('click', e => { const b = e.target.closest('[data-w]'); if (!b) return; m.close(true); try { localStorage.setItem(APP.key + '.welcome', '1'); } catch (_) { } if (b.dataset.w === 'demo') loadDemo(false); else if (b.dataset.w === 'import') importBackupDialog(); else toast('Base vierge prête. Consultez l’aide (menu Système) pour la prise en main.'); });
}
function afterBoot() {
  let seen = false; try { seen = !!localStorage.getItem(APP.key + '.welcome'); } catch (e) { }
  if (BOOT.firstRun && !seen) setTimeout(showWelcome, 50);
  initLock();
  if (navigator.storage && navigator.storage.persisted) navigator.storage.persisted().then(p => { BOOT.persisted = p; }).catch(() => { });
}

/* ---------- Page « Données & sauvegardes » ---------- */
function fmtBytes(n) { return n > 1048576 ? fmtNum(n / 1048576, 1) + ' Mo' : fmtNum(n / 1024, 0) + ' Ko'; }
function renderBackupTab(host) {
  const last = S.meta.lastExport; const late = !last || dDiff(today(), last.slice(0, 10)) > S.settings.alerts.backupDays;
  const fsState = { on: 'active', permission: 'en attente d’autorisation', off: 'inactive' }[FileSave.state];
  host.innerHTML = `<div class="grid g2">
    <div class="card"><div class="card-h">${ic('save')} Sauvegarde manuelle</div><div class="card-b">
      <p>Dernier export complet : <b class="${late ? 'due-late' : ''}">${last ? esc(fmtDT(last)) : 'jamais'}</b>${late ? ' — une sauvegarde est recommandée.' : ''}</p>
      <div class="row-btns"><button class="btn primary" data-a="quick">${ic('download', 'sm')} Sauvegarde complète (1 clic)</button><button class="btn" data-a="export">${ic('lock', 'sm')} Export personnalisé / chiffré</button><button class="btn" data-a="import">${ic('upload', 'sm')} Importer / restaurer</button></div>
      <p class="muted small">Le fichier JSON contient toutes les fiches, les paramètres, la corbeille et l'historique. Le chiffrement facultatif utilise AES-GCM 256 bits (Web Crypto, local).</p></div></div>
    <div class="card"><div class="card-h">${ic('refresh')} Sauvegarde automatique dans un fichier</div><div class="card-b">${FileSave.supported ? `
      <p>État : <b>${fsState}</b>${FileSave.last ? ' · dernière écriture ' + esc(fmtDT(FileSave.last)) : ''}${FileSave.pw ? ' · <span class="badge k-green">chiffrée</span>' : ''}${FileSave.error ? `<br><span class="due-late">${esc(FileSave.error)}</span>` : ''}</p>
      <div class="row-btns">${FileSave.state === 'off' ? `<button class="btn primary" data-a="fs-on">Choisir le fichier de sauvegarde…</button>` : FileSave.state === 'permission' ? `<button class="btn primary" data-a="fs-auth">Autoriser l'écriture</button><button class="btn" data-a="fs-off">Arrêter</button>` : `<button class="btn" data-a="fs-pw">${FileSave.pw ? 'Retirer le chiffrement' : 'Chiffrer ce fichier'}</button><button class="btn" data-a="fs-off">Arrêter</button>`}</div>
      <p class="muted small">Chaque modification est recopiée dans le fichier choisi (dossier local ou réseau autorisé). Le navigateur redemande l'autorisation à chaque ouverture. Le mot de passe de chiffrement n'est conservé qu'en mémoire : il doit être ressaisi à chaque session.</p>`
      : `<p>Fonction indisponible dans ce navigateur (API d'accès aux fichiers absente, notamment sous Firefox). Elle est disponible sous Chrome et Edge.</p><p class="muted small">Sous Firefox, les données restent enregistrées automatiquement dans le stockage local du navigateur ; utilisez l'export manuel pour disposer d'une copie de sécurité. Un rappel apparaît après ${S.settings.alerts.backupDays} jours sans export.</p>`}</div></div>
    <div class="card"><div class="card-h">${ic('db')} Stockage du navigateur</div><div class="card-b" data-sto>
      <p>Base locale : <b>${fmtBytes(storageSize())}</b> · ${totalRecords()} fiche(s) · corbeille : ${S.trash.length} · historique : ${S.history.length} entrée(s)</p>
      <p>Enregistrement local : <b>${BOOT.storageOK && lastSaveOK ? 'opérationnel' : 'en échec'}</b>${S.meta.lastSave ? ' (dernier : ' + esc(fmtDT(S.meta.lastSave)) + ')' : ''}</p>
      <p data-est class="muted small"></p>
      ${navigator.storage && navigator.storage.persist ? `<button class="btn" data-a="persist">Demander un stockage persistant</button>` : ''}
      <p class="muted small">Limites : le stockage local est propre à ce navigateur et à ce profil Windows ; il est effacé si l'on supprime les données de navigation. La taille est limitée (environ 5 à 10 Mo selon le navigateur).</p></div></div>
    <div class="card"><div class="card-h">${ic('calendar')} Exports thématiques</div><div class="card-b">
      <div class="row-btns"><button class="btn" data-a="ics">${ic('calendar', 'sm')} Calendrier (ICS)</button><button class="btn" data-a="hist">${ic('list', 'sm')} Historique (CSV)</button></div>
      <p class="muted small">Chaque tableau de module propose aussi l'export CSV (Excel), l'import CSV avec aperçu et détection des doublons, et l'impression A4 (enregistrable en PDF via l'imprimante « Microsoft Print to PDF »).</p></div></div></div>`;
  if (navigator.storage && navigator.storage.estimate) navigator.storage.estimate().then(e => { const el = $('[data-est]', host); if (el && e.quota) el.textContent = `Espace utilisé par l'origine : ${fmtBytes(e.usage || 0)} sur un quota estimé de ${fmtBytes(e.quota)}${BOOT.persisted ? ' · stockage persistant accordé' : ''}.`; }).catch(() => { });
  host.onclick = async e => {
    const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
    try {
      if (a === 'quick') { quickBackup(); rerender(); }
      else if (a === 'export') exportDialog();
      else if (a === 'import') importBackupDialog();
      else if (a === 'fs-on') { await FileSave.choose(); toast('Sauvegarde automatique activée.'); rerender(); }
      else if (a === 'fs-auth') { await FileSave.reauth(); rerender(); }
      else if (a === 'fs-off') { await FileSave.stop(); toast('Sauvegarde automatique arrêtée.'); rerender(); }
      else if (a === 'fs-pw') {
        if (FileSave.pw) { FileSave.pw = null; await FileSave.write(JSON.stringify(S)); rerender(); return; }
        const v = await formDlg('Chiffrer le fichier automatique', [{ k: 'pw', l: 'Mot de passe (8 caractères min.)', t: 'password', req: true }, { k: 'pw2', l: 'Confirmation', t: 'password', req: true }], {}, { intro: 'Le mot de passe reste en mémoire pendant la session uniquement. En cas de perte, le fichier chiffré est irrécupérable.' });
        if (!v) return; if (v.pw.length < 8 || v.pw !== v.pw2) { toast('Mot de passe trop court ou confirmation différente.', 'err'); return; }
        FileSave.pw = v.pw; await FileSave.write(JSON.stringify(S)); toast('Le fichier automatique est désormais chiffré.'); rerender();
      }
      else if (a === 'persist') { const ok = await navigator.storage.persist(); BOOT.persisted = ok; toast(ok ? 'Stockage persistant accordé par le navigateur.' : 'Le navigateur a refusé le stockage persistant (décision du navigateur).', ok ? 'ok' : 'warn'); rerender(); }
      else if (a === 'ics') icsDialog(today(), addDays(today(), 90));
      else if (a === 'hist') exportHistoryCSV(S.history);
    } catch (err) { if (err && err.name !== 'AbortError') toast(err.message, 'err'); }
  };
}
function exportHistoryCSV(list) {
  const lines = ['Date et heure;Action;Module;Fiche;Modifications'].concat(list.map(h => [fmtDT(h.ts), h.action, DEFS[h.col] ? DEFS[h.col].plural : h.col, h.label, (h.changes || []).map(c => `${c.f} : ${c.a || '∅'} → ${c.b || '∅'}`).join(' | ')].map(v => csvCell(v)).join(';')));
  download('PILOTCOM-historique-' + stampName() + '.csv', '﻿' + lines.join('\r\n'), 'text/csv;charset=utf-8');
}
function renderTrash(host) {
  const st = UI.trash = UI.trash || { q: '' };
  const draw = () => {
    const L = S.trash.filter(t => !st.q || norm(DEFS[t.col].title(t.rec) + ' ' + DEFS[t.col].plural).includes(norm(st.q)));
    $('[data-list]', host).innerHTML = L.length ? `<table class="t static"><thead><tr><th class="nosort">Supprimée le</th><th class="nosort">Module</th><th class="nosort">Fiche</th><th class="nosort"></th></tr></thead><tbody>${L.slice(0, 300).map(t => `<tr data-tid="${esc(t.tid)}"><td>${esc(fmtDT(t.deletedAt))}</td><td>${esc(DEFS[t.col].label)}</td><td>${esc(DEFS[t.col].title(t.rec))}</td><td class="acts"><button class="btn sm" data-rs>${ic('undo', 'sm')} Restaurer</button><button class="icon-btn" data-del title="Supprimer définitivement">${ic('trash', 'sm')}</button></td></tr>`).join('')}</tbody></table>` : '<div class="empty">La corbeille est vide.</div>';
  };
  host.innerHTML = `<div class="toolbar"><div class="tb-l"><div class="search-in">${ic('search', 'sm')}<input type="search" data-q placeholder="Rechercher dans la corbeille…" value="${esc(st.q)}"></div></div><div class="tb-r"><button class="btn danger" data-empty ${S.trash.length ? '' : 'disabled'}>${ic('trash', 'sm')} Vider la corbeille</button></div></div><p class="muted small">Les fiches supprimées sont conservées ici (2 000 au maximum) jusqu'à suppression définitive.</p><div data-list></div>`;
  draw();
  $('[data-q]', host).oninput = e => { st.q = e.target.value; draw(); };
  host.onclick = async e => {
    const tr = e.target.closest('tr[data-tid]');
    if (e.target.closest('[data-rs]')) { DB.restore(tr.dataset.tid); toast('Fiche restaurée.'); rerender(); }
    else if (e.target.closest('[data-del]')) { if (await confirmDlg('Supprimer définitivement cette fiche ?', { ok: 'Supprimer', danger: true })) { S.trash = S.trash.filter(t => t.tid !== tr.dataset.tid); touch(); rerender(); } }
    else if (e.target.closest('[data-empty]')) { if (await confirmDlg(`Supprimer définitivement les ${S.trash.length} fiche(s) de la corbeille ?`, { ok: 'Vider', danger: true })) { S.trash = []; touch(); rerender(); } }
  };
}
function renderHistory(host) {
  const st = UI.hist = UI.hist || { q: '', col: '', limit: 200 };
  host.innerHTML = `<div class="toolbar"><div class="tb-l"><div class="search-in">${ic('search', 'sm')}<input type="search" data-q placeholder="Rechercher (fiche, action, valeur)…" value="${esc(st.q)}"></div>
    <select data-col><option value="">Tous les modules</option>${COLS().map(c => `<option value="${c}" ${st.col === c ? 'selected' : ''}>${esc(DEFS[c].plural)}</option>`).join('')}</select></div><div class="tb-r"><button class="btn" data-csv>${ic('download', 'sm')} Export CSV</button></div></div><div data-list></div>`;
  const list = () => S.history.filter(h => (!st.col || h.col === st.col) && (!st.q || norm(h.label + ' ' + h.action + ' ' + (h.changes || []).map(c => c.f + ' ' + c.a + ' ' + c.b).join(' ')).includes(norm(st.q))));
  const draw = () => { const L = list(); $('[data-list]', host).innerHTML = `<p class="muted small">${L.length} entrée(s) (5 000 conservées au maximum).</p><div class="hlist listed" style="max-height:none">${L.slice(0, st.limit).map(h => `<div class="row" ${DB.get(h.col, h.id) ? `data-open="${esc(h.col)}|${esc(h.id)}" style="cursor:pointer"` : ''}>${histLine(h)}</div>`).join('') || '<div class="empty">Aucune entrée.</div>'}</div>${L.length > st.limit ? '<button class="btn more" data-more>Afficher plus</button>' : ''}`; };
  draw();
  $('[data-q]', host).oninput = debounce(e => { st.q = e.target.value; draw(); }, 150);
  $('[data-col]', host).onchange = e => { st.col = e.target.value; draw(); };
  host.onclick = e => { if (e.target.closest('[data-csv]')) exportHistoryCSV(list()); else if (e.target.closest('[data-more]')) { st.limit += 300; draw(); } else { const o = e.target.closest('[data-open]'); if (o) { const [c, i] = o.dataset.open.split('|'); openRec(c, i); } } };
}
function renderDemoTab(host) {
  host.innerHTML = `<div class="grid g2">
    <div class="card"><div class="card-h">${ic('spark')} Mode démonstration</div><div class="card-b"><p>État : <b>${S.meta.demo ? 'données de démonstration chargées' : 'données réelles / saisies'}</b></p>
      <p class="muted small">La démonstration génère des données <b>entièrement fictives</b> (identifiants pseudonymisés, immatriculations et références inventées), datées par rapport à aujourd'hui, dans tous les modules.</p>
      <div class="row-btns"><button class="btn primary" data-a="demo">Charger la démonstration</button>${S.meta.demo ? `<button class="btn" data-a="clear">Quitter la démonstration (base vierge)</button>` : ''}</div></div></div>
    <div class="card"><div class="card-h">${ic('alert')} Réinitialisation</div><div class="card-b">
      <p><b>Vider les données</b> : supprime toutes les fiches, la corbeille et l'historique ; conserve les paramètres.</p>
      <p><b>Réinitialisation complète</b> : efface aussi les paramètres et revient à l'écran d'accueil.</p>
      <div class="row-btns"><button class="btn" data-a="clear">Vider les données</button><button class="btn danger" data-a="reset">Réinitialisation complète</button></div>
      <p class="muted small">Exportez une sauvegarde avant toute réinitialisation : l'opération est irréversible.</p></div></div></div>`;
  host.onclick = e => { const a = e.target.closest('[data-a]')?.dataset.a; if (a === 'demo') loadDemo(); else if (a === 'clear') clearData().then(() => rerender()); else if (a === 'reset') resetAll(); };
}
registerPage({
  id: 'donnees', label: 'Données & sauvegardes', icon: 'db', group: 'Système', order: 90, locked: true,
  sub: 'Sauvegarde, restauration, corbeille, historique, démonstration',
  tabs: [
    { id: 'sauvegarde', label: 'Sauvegarde & restauration', icon: 'save', render: renderBackupTab },
    { id: 'corbeille', label: 'Corbeille', icon: 'trash', render: renderTrash, count: () => S.trash.length },
    { id: 'historique', label: 'Historique des modifications', icon: 'clock', render: renderHistory },
    { id: 'demo', label: 'Démonstration & réinitialisation', icon: 'spark', render: renderDemoTab },
  ],
});
