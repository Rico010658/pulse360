/* ==========================================================================
   Module 04 : coque applicative — menu latéral, barre supérieure, navigation
   sans rechargement, recherche globale, thème, indicateur de sauvegarde.
   ========================================================================== */
function visiblePages() { return PAGES.filter(p => !S.settings.hiddenPages.includes(p.id) || p.locked); }
function pageCount(p) { try { return p.count ? p.count() : 0; } catch (e) { return 0; } }

function buildShell() {
  document.body.innerHTML = `<div id="app"><aside id="side" aria-label="Menu principal">
    <div class="brand"><div class="brand-logo">PC</div><div><div class="brand-t">PILOT'COM</div><div class="brand-s">Pilotage du commandement</div></div></div>
    <nav id="nav"></nav>
    <div class="side-foot" title="État de la sauvegarde locale"><i class="dot" id="saveDot"></i><span id="saveTxt">Sauvegarde locale</span></div>
  </aside>
  <div id="main"><header id="top">
    <button class="icon-btn" id="btnSide" title="Réduire / déployer le menu">${ic('menu')}</button>
    <div class="title" id="topTitle"></div>
    <div class="gsearch">${ic('search', 'sm')}<input type="search" id="gq" placeholder="Recherche globale (Ctrl+K) : tâche, courrier, véhicule, référence…" autocomplete="off" aria-label="Recherche globale"><div id="gres"></div></div>
    <div class="top-act">
      <button class="icon-btn" id="btnNew" title="Création rapide">${ic('plus')}</button>
      <button class="icon-btn bell" id="btnBell" title="Centre de notifications">${ic('bell')}<b id="bellCnt" class="hide">0</b></button>
      <button class="icon-btn" id="btnTheme" title="Mode clair / sombre">${ic('moon')}</button>
      <button class="icon-btn" id="btnSave" title="Exporter une sauvegarde complète maintenant">${ic('save')}</button>
      <button class="icon-btn" id="btnLock" title="Verrouiller l'écran">${ic('lock')}</button>
    </div>
  </header><main id="content" tabindex="-1"></main></div></div>
  <div id="printArea"></div><div id="toasts"></div><div id="tip"></div>`;
  $('#btnSide').onclick = () => { S.settings.sideCollapsed = !S.settings.sideCollapsed; applyPrefs(); persistSoon(); };
  $('#btnTheme').onclick = () => { S.settings.theme = S.settings.theme === 'dark' ? 'light' : 'dark'; applyPrefs(); persistSoon(); };
  $('#btnBell').onclick = () => go('notifications');
  $('#btnSave').onclick = () => quickBackup();
  $('#btnLock').onclick = () => { if (S.settings.lock) showLock(); else { toast("Aucun verrouillage configuré : définissez-le dans Paramètres › Verrouillage.", 'info'); go('parametres', 'securite'); } };
  $('#btnNew').onclick = (e) => popMenu(e.currentTarget, quickCreateItems());
  $('#nav').addEventListener('click', e => { const a = e.target.closest('[data-p]'); if (a) { e.preventDefault(); go(a.dataset.p); } });
  initGlobalSearch();
  applyPrefs();
}
function quickCreateItems() {
  const it = [
    { label: 'Nouvelle tâche', icon: 'checksq', col: 'tasks' }, { label: 'Nouvel événement / réunion', icon: 'calendar', col: 'events' },
    { label: 'Nouveau courrier', icon: 'mail', col: 'courriers' }, { label: 'Nouveau message organique', icon: 'msg', col: 'messages' },
    { label: 'Réservation de véhicule', icon: 'car', col: 'reservations' }, { label: 'Nouveau colis / pli', icon: 'send', col: 'colis' },
    { label: 'Nouvelle consigne', icon: 'flag', col: 'consignes' },
  ].filter(x => DEFS[x.col]);
  return it.map(x => ({ label: x.label, icon: x.icon, run: () => openForm(x.col) }));
}
function applyPrefs() {
  document.documentElement.setAttribute('data-theme', S.settings.theme === 'dark' ? 'dark' : 'light');
  document.body.classList.toggle('side-collapsed', !!S.settings.sideCollapsed);
  document.body.classList.toggle('compact', !!S.settings.compact);
  const bt = $('#btnTheme'); if (bt) bt.innerHTML = ic(S.settings.theme === 'dark' ? 'sun' : 'moon');
}
function renderNav() {
  const pages = visiblePages(); let html = '';
  for (const g of PAGE_GROUPS) {
    const ps = pages.filter(p => p.group === g); if (!ps.length) continue;
    html += `<div class="nav-g">${esc(g)}</div>` + ps.map(p => { const c = pageCount(p); return `<a href="#/${p.id}" class="nav-i ${UI.page === p.id ? 'on' : ''}" data-p="${p.id}" title="${esc(p.label)}">${ic(p.icon)}<span>${esc(p.label)}</span>${c ? `<i class="cnt">${c}</i>` : ''}</a>`; }).join('');
  }
  $('#nav').innerHTML = html;
}
function refreshChrome() {
  if (!$('#nav')) return;
  renderNav();
  const n = typeof unreadNotifs === 'function' ? unreadNotifs().length : 0;
  const b = $('#bellCnt'); b.textContent = n > 99 ? '99+' : n; b.classList.toggle('hide', !n);
  updateSaveIndicator();
}
const refreshChromeSoon = debounce(refreshChrome, 120);
function updateSaveIndicator() {
  const dot = $('#saveDot'), txt = $('#saveTxt'); if (!dot) return;
  dot.classList.toggle('err', !lastSaveOK || !BOOT.storageOK);
  let t = lastSaveOK && BOOT.storageOK ? 'Enregistré localement ' + (S.meta.lastSave ? fmtDT(S.meta.lastSave).slice(11) : '') : 'Échec de l’enregistrement local';
  if (FileSave.state === 'on') t += ' · fichier auto';
  txt.textContent = t;
}

/* ---------- Navigation ---------- */
function go(page, tab) { const h = '#/' + page + (tab ? '/' + tab : ''); if (location.hash === h) render(); else location.hash = h; }
function parseHash() { const p = location.hash.replace(/^#\/?/, '').split('/'); return { page: p[0] || 'dashboard', tab: p[1] || null }; }
function render() {
  const { page, tab } = parseHash();
  let p = PAGES.find(x => x.id === page);
  if (!p || (S.settings.hiddenPages.includes(p.id) && !p.locked)) p = PAGES[0];
  UI.page = p.id; UI.tab = tab;
  $('#topTitle').textContent = p.label;
  document.title = p.label + " — PILOT'COM";
  // Nouveau conteneur à chaque rendu : aucun gestionnaire d'événement résiduel de la page précédente.
  const old = $('#content'); const c = old.cloneNode(false); old.replaceWith(c);
  try {
    if (p.tabs) renderTabbed(c, p, tab); else p.render(c, tab);
  } catch (e) {
    console.error(e);
    c.innerHTML = `<div class="notice err">${ic('alert')}<div><b>Erreur d'affichage de ce module.</b><br>${esc(e.message)}<br>Vos données ne sont pas affectées. Exportez une sauvegarde puis signalez l'anomalie.</div></div>`;
  }
  refreshChrome();
}
/** Re-rendu de la vue courante en conservant la position de défilement. */
function rerender() { const y = $('#content') ? $('#content').scrollTop : 0; render(); $('#content').scrollTop = y; }
function pageHeader(p, sub = '', actions = '') {
  return `<div class="page-h"><h1>${ic(p.icon, 'lg')} ${esc(p.label)}</h1>${sub ? `<span class="sub">${esc(sub)}</span>` : ''}<div class="act no-print">${actions}</div></div>`;
}
function renderTabbed(c, p, tab) {
  const tabs = p.tabs.filter(t => !t.hidden);
  const t = tabs.find(x => x.id === tab) || tabs[0];
  c.innerHTML = pageHeader(p, p.sub || '') + (p.notice ? `<div class="notice ${p.noticeType || ''}">${ic(p.noticeType === 'warn' ? 'alert' : 'info')}<div>${esc(p.notice)}</div></div>` : '') +
    `<div class="tabs no-print" role="tablist">${tabs.map(x => { const n = x.count ? x.count() : 0; return `<button class="tab ${x === t ? 'on' : ''}" data-t="${x.id}" role="tab">${x.icon ? ic(x.icon, 'sm') : ''}${esc(x.label)}${n ? `<span class="cnt">${n}</span>` : ''}</button>`; }).join('')}</div><div id="tabBody"></div>`;
  $$('.tab', c).forEach(b => b.onclick = () => go(p.id, b.dataset.t));
  const body = $('#tabBody', c);
  if (t.notice) body.insertAdjacentHTML('beforeend', `<div class="notice ${t.noticeType || ''}">${ic(t.noticeType === 'warn' ? 'alert' : 'info')}<div>${esc(t.notice)}</div></div>`);
  const inner = document.createElement('div'); body.appendChild(inner);
  if (t.col) tableView(inner, t.col, t.opts || {}); else t.render(inner);
}

/* ---------- Recherche globale ---------- */
function searchIndex() {
  return cached('search', () => {
    const idx = [];
    for (const col of COLS()) { const fields = allFields(col); for (const r of DB.all(col)) idx.push({ col, id: r.id, h: norm(fields.map(f => displayValue(col, f, r[f.k])).join(' ')), r }); }
    return idx;
  });
}
function initGlobalSearch() {
  const q = $('#gq'), box = $('#gres'); let sel = 0, items = [];
  const run = () => {
    const v = norm(q.value.trim()); if (v.length < 2) { box.classList.remove('show'); return; }
    const terms = v.split(/\s+/);
    const pages = PAGES.filter(p => terms.every(t => norm(p.label).includes(t))).map(p => ({ page: p }));
    const recs = searchIndex().filter(x => terms.every(t => x.h.includes(t))).slice(0, 60);
    items = pages.concat(recs); sel = 0;
    if (!items.length) { box.innerHTML = '<div class="empty">Aucun résultat.</div>'; box.classList.add('show'); return; }
    let html = '', lastG = null;
    items.forEach((it, i) => {
      const g = it.page ? 'Modules' : DEFS[it.col].plural;
      if (g !== lastG) { html += `<div class="gr-g">${esc(g)}</div>`; lastG = g; }
      if (it.page) html += `<div class="gr-i" data-i="${i}">${ic(it.page.icon, 'sm')}<span>${esc(it.page.label)}</span></div>`;
      else { const d = DEFS[it.col]; const st = d.statuses ? statusBadge(it.col, it.r[d.statusKey || 'statut']) : ''; html += `<div class="gr-i" data-i="${i}">${ic(PAGES.find(p => p.id === d.page)?.icon || 'file', 'sm')}<span>${esc(short(d.title(it.r), 80))}</span><small>${st}</small></div>`; }
    });
    box.innerHTML = html; box.classList.add('show'); hi();
  };
  const hi = () => $$('.gr-i', box).forEach(e => e.classList.toggle('sel', +e.dataset.i === sel));
  const open = (i) => { const it = items[i]; if (!it) return; box.classList.remove('show'); q.value = ''; if (it.page) go(it.page.id); else openRec(it.col, it.id); };
  q.addEventListener('input', debounce(run, 150));
  q.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown') { sel = Math.min(items.length - 1, sel + 1); hi(); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { sel = Math.max(0, sel - 1); hi(); e.preventDefault(); }
    else if (e.key === 'Enter') { open(sel); e.preventDefault(); }
    else if (e.key === 'Escape') { box.classList.remove('show'); q.blur(); }
  });
  box.addEventListener('mousedown', e => { const it = e.target.closest('[data-i]'); if (it) { e.preventDefault(); open(+it.dataset.i); } });
  q.addEventListener('blur', () => setTimeout(() => box.classList.remove('show'), 150));
}

/* ---------- Raccourcis clavier ---------- */
function initKeys() {
  document.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); $('#gq').focus(); return; }
    if (e.key === 'Escape' && MODALS.length) { MODALS[MODALS.length - 1].close(); return; }
    if (e.altKey && !e.ctrlKey && e.key.toLowerCase() === 'n') { e.preventDefault(); openForm('tasks'); }
  });
}
