/* ==========================================================================
   Module 30 : paramètres (personnalisation complète) et aide intégrée.
   ========================================================================== */
function saveSettings(msg = 'Paramètres enregistrés.') { CACHE = { rev: -1 }; touch(); applyPrefs(); toast(msg); }

/* ---------- Profil, alertes, numérotation ---------- */
const ALERT_FIELDS = [
  { k: 'soon', l: 'Échéance « proche » (jours avant)', t: 'number', min: 1, max: 60 }, { k: 'courrierRelance', l: 'Relance courrier sans réponse (jours)', t: 'number', min: 1, max: 120 },
  { k: 'demandeRelance', l: 'Relance demande de service sans réponse (jours)', t: 'number', min: 1, max: 120 }, { k: 'colisAttente', l: 'Colis non remis (jours)', t: 'number', min: 1, max: 30 },
  { k: 'restitution', l: 'Restitution à anticiper (jours avant)', t: 'number', min: 1, max: 60 }, { k: 'kmMarge', l: 'Marge kilométrique avant entretien (km)', t: 'number', min: 0, max: 10000 },
  { k: 'backupDays', l: 'Rappel de sauvegarde après (jours)', t: 'number', min: 1, max: 90 },
];
function renderProfileTab(host) {
  const P = S.settings.profile, A = S.settings.alerts;
  const pf = [{ k: 'grade', l: 'Grade' }, { k: 'nom', l: 'Nom affiché (Prénom NOM ou fonction courte)' }, { k: 'fonction', l: 'Fonction (documents)' }, { k: 'unite', l: 'Unité / service' }, { k: 'signataire', l: 'Bloc signataire par défaut' }, { k: 'ville', l: 'Ville (« Ville, le … »)' },
    { k: 'adresse', l: 'Adresse (pied de page ODT)' }, { k: 'tel', l: 'Téléphone de service' }, { k: 'fax', l: 'Fax' }, { k: 'mail', l: 'Adresse de messagerie de service' }];
  host.innerHTML = `<div class="grid g2"><div class="card"><div class="card-h">${ic('users')} Profil utilisateur</div><div class="card-b"><div class="form" data-pf>${pf.map(f => fieldHTML(f, P[f.k] || '')).join('')}</div>
      <p class="muted small">Ces informations alimentent les modèles de documents. Elles restent sur ce poste.</p></div></div>
    <div class="card"><div class="card-h">${ic('mail')} Numérotation du courrier</div><div class="card-b"><div class="form"><div class="fld full"><label>Format</label><input type="text" data-cf value="${esc(S.settings.courrierFormat)}" maxlength="60"><small>Variables : {SENS} (A/D), {AAAA}, {AA}, {MM}, {N:4} (numéro sur 4 chiffres). Avec {MM}, la séquence repart chaque mois.</small></div>
      <div class="fld full"><label>Aperçu</label><div data-prev class="muted"></div></div></div></div></div>
    <div class="card" style="grid-column:1/-1"><div class="card-h">${ic('bell')} Délais d'alerte</div><div class="card-b"><div class="form g3" data-al style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px">${ALERT_FIELDS.map(f => fieldHTML(f, A[f.k])).join('')}</div></div></div></div>
    <div class="row-btns" style="margin-top:12px"><button class="btn primary" data-save>${ic('save', 'sm')} Enregistrer</button></div>`;
  const prev = () => { const f = $('[data-cf]', host).value; const y = today().slice(0, 4), m = today().slice(5, 7); $('[data-prev]', host).textContent = ['A', 'D'].map(s => f.replace(/\{SENS\}/g, s).replace(/\{AAAA\}/g, y).replace(/\{AA\}/g, y.slice(2)).replace(/\{MM\}/g, m).replace(/\{N(?::(\d))?\}/g, (_, w) => '1'.padStart(+(w || 1), '0'))).join('   ·   '); };
  prev(); $('[data-cf]', host).oninput = prev;
  $('[data-save]', host).onclick = () => {
    const cf = $('[data-cf]', host).value.trim();
    if (!/\{N(:\d)?\}/.test(cf)) { toast('Le format doit contenir {N} ou {N:4} (numéro de séquence).', 'err'); return; }
    Object.assign(P, readFields($('[data-pf]', host), pf));
    const al = readFields($('[data-al]', host), ALERT_FIELDS);
    for (const f of ALERT_FIELDS) { const v = Number(al[f.k]); if (!Number.isFinite(v) || v < f.min || v > f.max) { toast(`${f.l} : valeur entre ${f.min} et ${f.max}.`, 'err'); return; } A[f.k] = v; }
    S.settings.courrierFormat = cf; saveSettings();
  };
}

/* ---------- Apparence, modules, tableau de bord ---------- */
function renderLookTab(host) {
  const st = S.settings;
  host.innerHTML = `<div class="grid g2"><div class="card"><div class="card-h">${ic('moon')} Apparence</div><div class="card-b">
      <p>Thème : <span class="seg"><button data-th="light" class="${st.theme !== 'dark' ? 'on' : ''}">${ic('sun', 'sm')} Clair</button><button data-th="dark" class="${st.theme === 'dark' ? 'on' : ''}">${ic('moon', 'sm')} Sombre</button></span></p>
      <label class="chk"><input type="checkbox" data-o="compact" ${st.compact ? 'checked' : ''}> Affichage compact (tableaux plus denses)</label><br>
      <label class="chk"><input type="checkbox" data-o="sideCollapsed" ${st.sideCollapsed ? 'checked' : ''}> Menu latéral réduit</label></div></div>
    <div class="card"><div class="card-h">${ic('home')} Tableau de bord</div><div class="card-b"><p>Choisissez les rubriques affichées et leur ordre.</p><button class="btn" data-dash>${ic('sliders', 'sm')} Personnaliser le tableau de bord</button></div></div>
    <div class="card" style="grid-column:1/-1"><div class="card-h">${ic('grid')} Modules affichés dans le menu</div><div class="card-b"><div class="grid g3">${PAGES.map(p => `<label class="chk"><input type="checkbox" data-pg="${p.id}" ${!st.hiddenPages.includes(p.id) || p.locked ? 'checked' : ''} ${p.locked ? 'disabled' : ''}> ${ic(p.icon, 'sm')} ${esc(p.label)}${p.locked ? ' <span class="muted small">(toujours visible)</span>' : ''}</label>`).join('')}</div>
      <p class="muted small">Masquer un module ne supprime aucune donnée : ses échéances restent dans l'agenda et les alertes.</p></div></div></div>`;
  host.onclick = e => {
    const th = e.target.closest('[data-th]'); if (th) { st.theme = th.dataset.th; applyPrefs(); persistSoon(); rerender(); }
    if (e.target.closest('[data-dash]')) customizeDash();
  };
  host.onchange = e => {
    if (e.target.dataset.o) { st[e.target.dataset.o] = e.target.checked; applyPrefs(); persistSoon(); }
    if (e.target.dataset.pg) { const id = e.target.dataset.pg; st.hiddenPages = st.hiddenPages.filter(x => x !== id); if (!e.target.checked) st.hiddenPages.push(id); persistSoon(); refreshChrome(); }
  };
}

/* ---------- Listes paramétrables ---------- */
function renderListsTab(host) {
  const st = UI.setList = UI.setList || { k: Object.keys(LIST_LABELS)[0] };
  const L = S.settings.lists[st.k] || [];
  host.innerHTML = `<div class="card"><div class="card-b"><div class="form"><div class="fld"><label>Liste à modifier</label><select data-lk>${Object.entries(LIST_LABELS).map(([k, l]) => `<option value="${k}" ${k === st.k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></div>
    <div class="fld full"><label>Valeurs (une par ligne, dans l'ordre d'affichage)</label><textarea data-lv rows="12">${esc(L.join('\n'))}</textarea><small>Les fiches existantes conservent leur valeur même si elle est retirée de la liste.</small></div></div>
    <div class="row-btns"><button class="btn primary" data-save>${ic('save', 'sm')} Enregistrer la liste</button><button class="btn" data-def>Rétablir les valeurs par défaut</button></div></div></div>`;
  $('[data-lk]', host).onchange = e => { st.k = e.target.value; renderListsTab(host); };
  $('[data-save]', host).onclick = () => {
    const v = [...new Set($('[data-lv]', host).value.split(/\r?\n/).map(x => x.trim()).filter(Boolean).map(x => x.slice(0, 200)))];
    if (!v.length) { toast('La liste ne peut pas être vide.', 'err'); return; }
    S.settings.lists[st.k] = v; saveSettings('Liste enregistrée.'); renderListsTab(host);
  };
  $('[data-def]', host).onclick = async () => { if (await confirmDlg('Rétablir les valeurs par défaut de cette liste ?')) { S.settings.lists[st.k] = clone(DEFAULT_LISTS[st.k]); saveSettings('Liste rétablie.'); renderListsTab(host); } };
}

/* ---------- Statuts personnalisables ---------- */
function renderStatusTab(host) {
  const cols = COLS().filter(c => DEFS[c].statuses);
  const st = UI.setSt = UI.setSt || { col: 'tasks' };
  let rows = statusList(st.col).map(s => ({ l: s.l, k: s.k, o: s.l }));
  const draw = () => {
    host.innerHTML = `<div class="card"><div class="card-b"><div class="form"><div class="fld"><label>Module / registre</label><select data-sc>${cols.map(c => `<option value="${c}" ${c === st.col ? 'selected' : ''}>${esc(DEFS[c].plural)}</option>`).join('')}</select></div></div>
      <p class="muted small">Le libellé est libre ; la <b>nature</b> détermine le code couleur et le comportement (alertes, clôture, archivage). Renommer un statut met à jour les fiches concernées.</p>
      <div class="listed" data-rows>${rows.map((r, i) => `<div class="row"><input type="text" data-l="${i}" value="${esc(r.l)}" maxlength="60"><select data-k="${i}">${STATUS_KINDS.map(([k, l]) => `<option value="${k}" ${k === r.k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select><span class="badge k-${r.k}" style="min-width:90px;text-align:center">${esc(r.l || '—')}</span><button class="icon-btn" data-up="${i}" title="Monter">${ic('up', 'sm')}</button><button class="icon-btn" data-dn="${i}" title="Descendre">${ic('down', 'sm')}</button><button class="icon-btn" data-rm="${i}" title="Retirer">${ic('x', 'sm')}</button></div>`).join('')}</div>
      <div class="row-btns" style="margin-top:10px"><button class="btn" data-add>${ic('plus', 'sm')} Ajouter un statut</button><span class="sp"></span><button class="btn" data-def>Statuts par défaut</button><button class="btn primary" data-save>${ic('save', 'sm')} Enregistrer</button></div></div></div>`;
  };
  draw();
  host.oninput = e => { if (e.target.dataset.l != null) rows[+e.target.dataset.l].l = e.target.value; };
  host.onchange = e => { if (e.target.dataset.sc != null) { st.col = e.target.value; rows = statusList(st.col).map(s => ({ l: s.l, k: s.k, o: s.l })); draw(); } else if (e.target.dataset.k != null) { rows[+e.target.dataset.k].k = e.target.value; draw(); } };
  host.onclick = async e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.up != null && +d.up > 0) { const i = +d.up; [rows[i - 1], rows[i]] = [rows[i], rows[i - 1]]; draw(); }
    else if (d.dn != null && +d.dn < rows.length - 1) { const i = +d.dn; [rows[i + 1], rows[i]] = [rows[i], rows[i + 1]]; draw(); }
    else if (d.rm != null) { const r = rows[+d.rm]; const n = r.o ? DB.all(st.col).filter(x => x[DEFS[st.col].statusKey || 'statut'] === r.o).length : 0; if (n && !(await confirmDlg(`${n} fiche(s) utilisent le statut « ${r.o} ». Elles le conserveront (affiché comme « à faire »). Retirer quand même ?`))) return; rows.splice(+d.rm, 1); draw(); }
    else if (d.add != null) { rows.push({ l: '', k: 'progress', o: '' }); draw(); $$('[data-l]', host).pop().focus(); }
    else if (d.def != null) { if (await confirmDlg('Rétablir les statuts par défaut de ce module ?')) { delete S.settings.statuses[st.col]; rows = statusList(st.col).map(s => ({ l: s.l, k: s.k, o: s.l })); saveSettings('Statuts par défaut rétablis.'); draw(); } }
    else if (d.save != null) {
      const clean = rows.map(r => ({ ...r, l: r.l.trim() })).filter(r => r.l);
      if (new Set(clean.map(r => norm(r.l))).size !== clean.length) { toast('Deux statuts portent le même libellé.', 'err'); return; }
      if (!clean.some(r => r.k === 'done')) { toast('Prévoyez au moins un statut de nature « Terminé ».', 'err'); return; }
      const key = DEFS[st.col].statusKey || 'statut'; let n = 0;
      for (const r of clean) if (r.o && r.o !== r.l) for (const x of DB.all(st.col).filter(x => x[key] === r.o)) { x[key] = r.l; n++; }
      S.settings.statuses[st.col] = clean.map(r => ({ l: r.l, k: r.k }));
      rows = clean.map(r => ({ l: r.l, k: r.k, o: r.l }));
      saveSettings(n ? `Statuts enregistrés (${n} fiche(s) renommée(s)).` : 'Statuts enregistrés.'); draw();
    }
  };
}

/* ---------- Modèles de tâches et listes de contrôle ---------- */
function renderModelsTab(host) {
  const T = S.settings.taskTemplates, C = S.settings.checklists;
  host.innerHTML = `<div class="grid g2"><div class="card"><div class="card-h">${ic('checksq')} Modèles de tâches <span class="r"><button class="btn sm" data-nt>${ic('plus', 'sm')} Nouveau</button></span></div><div class="card-b"><div class="listed">${T.map((t, i) => `<div class="row"><span style="flex:1"><b>${esc(t.name)}</b><br><span class="muted small">${esc(t.titre)} · ${esc(t.priorite || '')} · ${t.duree || 7} j · ${(t.checklist || []).length} étape(s)</span></span><button class="icon-btn" data-et="${i}" title="Modifier">${ic('edit', 'sm')}</button><button class="icon-btn" data-xt="${i}" title="Supprimer">${ic('trash', 'sm')}</button></div>`).join('') || '<div class="empty">Aucun modèle.</div>'}</div></div></div>
    <div class="card"><div class="card-h">${ic('clipboard')} Listes de contrôle <span class="r"><button class="btn sm" data-nc>${ic('plus', 'sm')} Nouvelle</button></span></div><div class="card-b"><div class="listed">${C.map((c, i) => `<div class="row"><span style="flex:1"><b>${esc(c.name)}</b><br><span class="muted small">${c.items.length} point(s) de contrôle</span></span><button class="icon-btn" data-ec="${i}" title="Modifier">${ic('edit', 'sm')}</button><button class="icon-btn" data-xc="${i}" title="Supprimer">${ic('trash', 'sm')}</button></div>`).join('') || '<div class="empty">Aucune liste.</div>'}</div>
    <p class="muted small">Les listes de contrôle s'insèrent dans toute check-list (tâches, inspections, réunions…) via « Insérer une liste type ».</p></div></div></div>`;
  const editT = async i => {
    const t = i == null ? { name: '', titre: '', categorie: '', priorite: 'Normale', duree: 7, checklist: [], description: '' } : T[i];
    const v = await formDlg(i == null ? 'Nouveau modèle de tâche' : 'Modifier le modèle', [{ k: 'name', l: 'Nom du modèle', req: true }, { k: 'titre', l: 'Titre de la tâche', req: true }, { k: 'categorie', l: 'Catégorie', t: 'select', list: 'categories' }, { k: 'priorite', l: 'Priorité', t: 'select', list: 'priorites' }, { k: 'duree', l: 'Délai (jours)', t: 'number', min: 0, max: 365 }, { k: 'description', l: 'Description', t: 'textarea' }, { k: 'cl', l: 'Étapes (une par ligne)', t: 'textarea', rows: 5 }], { ...t, cl: (t.checklist || []).join('\n') });
    if (!v) return; const o = { name: v.name, titre: v.titre, categorie: v.categorie, priorite: v.priorite || 'Normale', duree: +v.duree || 7, description: v.description, checklist: v.cl.split(/\r?\n/).map(x => x.trim()).filter(Boolean) };
    if (i == null) T.push(o); else T[i] = o; saveSettings('Modèle enregistré.'); renderModelsTab(host);
  };
  const editC = async i => {
    const c = i == null ? { name: '', items: [] } : C[i];
    const v = await formDlg(i == null ? 'Nouvelle liste de contrôle' : 'Modifier la liste', [{ k: 'name', l: 'Nom', req: true }, { k: 'it', l: 'Points de contrôle (un par ligne)', t: 'textarea', rows: 8, req: true }], { name: c.name, it: c.items.join('\n') });
    if (!v) return; const o = { name: v.name, items: v.it.split(/\r?\n/).map(x => x.trim()).filter(Boolean) };
    if (i == null) C.push(o); else C[i] = o; saveSettings('Liste enregistrée.'); renderModelsTab(host);
  };
  host.onclick = async e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.nt != null) editT(null); else if (d.et != null) editT(+d.et);
    else if (d.nc != null) editC(null); else if (d.ec != null) editC(+d.ec);
    else if (d.xt != null && await confirmDlg(`Supprimer le modèle « ${T[+d.xt].name} » ?`, { danger: true, ok: 'Supprimer' })) { T.splice(+d.xt, 1); saveSettings('Modèle supprimé.'); renderModelsTab(host); }
    else if (d.xc != null && await confirmDlg(`Supprimer la liste « ${C[+d.xc].name} » ?`, { danger: true, ok: 'Supprimer' })) { C.splice(+d.xc, 1); saveSettings('Liste supprimée.'); renderModelsTab(host); }
  };
}

/* ---------- Champs complémentaires ---------- */
const CF_TYPES = [['text', 'Texte court'], ['textarea', 'Texte long'], ['date', 'Date'], ['number', 'Nombre'], ['bool', 'Case à cocher']];
function renderCustomFieldsTab(host) {
  const st = UI.setCf = UI.setCf || { col: 'tasks' }; const CF = S.settings.customFields;
  const L = CF[st.col] || [];
  host.innerHTML = `<div class="card"><div class="card-b"><div class="form"><div class="fld"><label>Module / registre</label><select data-cc>${COLS().map(c => `<option value="${c}" ${c === st.col ? 'selected' : ''}>${esc(DEFS[c].plural)}${(CF[c] || []).length ? ' (' + CF[c].length + ')' : ''}</option>`).join('')}</select></div></div>
    <p class="muted small">Les champs complémentaires apparaissent en fin de fiche, dans la recherche, l'historique et les exports CSV. N'y saisissez jamais de code d'accès ni de secret.</p>
    <div class="listed">${L.map((f, i) => `<div class="row"><span style="flex:1"><b>${esc(f.l)}</b> <span class="muted small">${esc((CF_TYPES.find(x => x[0] === f.t) || [, f.t])[1])} · ${DB.all(st.col).filter(r => r[f.k] !== undefined && r[f.k] !== '').length} fiche(s) renseignée(s)</span></span><button class="icon-btn" data-rm="${i}" title="Retirer">${ic('trash', 'sm')}</button></div>`).join('') || '<div class="empty">Aucun champ complémentaire pour ce module.</div>'}</div>
    <div class="row-btns" style="margin-top:10px"><button class="btn primary" data-add>${ic('plus', 'sm')} Ajouter un champ</button></div></div></div>`;
  $('[data-cc]', host).onchange = e => { st.col = e.target.value; renderCustomFieldsTab(host); };
  host.onclick = async e => {
    if (e.target.closest('[data-add]')) {
      const v = await formDlg('Nouveau champ complémentaire', [{ k: 'l', l: 'Libellé', req: true }, { k: 't', l: 'Type', t: 'select', opts: CF_TYPES, req: true, def: 'text' }]);
      if (!v) return; const base = 'cf_' + norm(v.l).replace(/[^a-z0-9]+/g, '_').slice(0, 30); let k = base, n = 2;
      const taken = new Set(allFields(st.col).map(f => f.k)); while (taken.has(k)) k = base + '_' + n++;
      (CF[st.col] = CF[st.col] || []).push({ k, l: v.l.slice(0, 80), t: v.t }); saveSettings('Champ ajouté.'); renderCustomFieldsTab(host);
    }
    const rm = e.target.closest('[data-rm]');
    if (rm && await confirmDlg('Retirer ce champ ? Les valeurs déjà saisies restent dans les fiches (et dans les sauvegardes) mais ne sont plus affichées.', { ok: 'Retirer' })) { CF[st.col].splice(+rm.dataset.rm, 1); saveSettings('Champ retiré.'); renderCustomFieldsTab(host); }
  };
}

/* ---------- Verrouillage ---------- */
function renderSecurityTab(host) {
  const L = S.settings.lock;
  host.innerHTML = `<div class="grid g2"><div class="card"><div class="card-h">${ic('lock')} Verrouillage de l'écran</div><div class="card-b">
    <div class="notice warn">${ic('alert')}<div>Le verrouillage <b>masque l'affichage</b> en votre absence. <b>Ce n'est pas un chiffrement</b> : les données restent lisibles dans le stockage du navigateur par toute personne ayant accès à la session Windows. Pour protéger un fichier, utilisez l'export chiffré.</div></div>
    <p>État : <b>${L ? 'mot de passe défini' : 'aucun verrouillage'}</b></p>
    <div class="form"><div class="fld"><label>Verrouillage automatique après inactivité</label><select data-lm>${[[0, 'Jamais'], [5, '5 minutes'], [10, '10 minutes'], [15, '15 minutes'], [30, '30 minutes'], [60, '1 heure']].map(([v, l]) => `<option value="${v}" ${+S.settings.lockMinutes === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div></div>
    <div class="row-btns" style="margin-top:10px"><button class="btn primary" data-set>${L ? 'Changer le mot de passe' : 'Définir un mot de passe'}</button>${L ? `<button class="btn" data-now>${ic('lock', 'sm')} Verrouiller maintenant</button><button class="btn danger" data-off>Supprimer le verrouillage</button>` : ''}</div>
    <p class="muted small">Seule une empreinte salée (SHA-256) du mot de passe est conservée. Le logiciel se verrouille aussi à chaque ouverture lorsqu'un mot de passe est défini.</p></div></div>
    <div class="card"><div class="card-h">${ic('shield')} Confidentialité</div><div class="card-b"><ul class="small" style="line-height:1.7;margin:0;padding-left:18px">
      <li>Aucune connexion réseau : la politique de sécurité du fichier interdit tout envoi (aucune API, aucun CDN, aucune télémétrie).</li>
      <li>Les registres badges et télécommandes refusent automatiquement les codes d'accès, codes PIN et secrets.</li>
      <li>Les hébergés et bénéficiaires sont désignés par des identifiants internes ou pseudonymisés.</li>
      <li>Les documents générés sont des projets à relire et à faire valider ; ils ne sont jamais présentés comme validés ou signés.</li>
      <li>Le module permanences sert à l'organisation administrative ; il ne doit pas contenir de planning opérationnel sensible.</li></ul></div></div></div>`;
  $('[data-lm]', host).onchange = e => { S.settings.lockMinutes = +e.target.value; persistSoon(); toast('Délai de verrouillage enregistré.'); };
  host.onclick = async e => {
    if (e.target.closest('[data-set]')) {
      const fields = (L ? [{ k: 'old', l: 'Mot de passe actuel', t: 'password', req: true }] : []).concat([{ k: 'pw', l: 'Nouveau mot de passe (6 caractères min.)', t: 'password', req: true }, { k: 'pw2', l: 'Confirmation', t: 'password', req: true }]);
      const v = await formDlg(L ? 'Changer le mot de passe' : 'Définir le mot de passe de verrouillage', fields, {}, { intro: "Rappel : le verrouillage masque l'écran mais ne chiffre pas les données." });
      if (!v) return;
      if (L && await lockHash(v.old, L.salt) !== L.hash) { toast('Mot de passe actuel incorrect.', 'err'); return; }
      if (v.pw.length < 6 || v.pw !== v.pw2) { toast('Mot de passe trop court ou confirmation différente.', 'err'); return; }
      const salt = b64.enc(crypto.getRandomValues(new Uint8Array(16)));
      S.settings.lock = { salt, hash: await lockHash(v.pw, salt) }; persistNow(); toast('Mot de passe de verrouillage enregistré.'); rerender();
    } else if (e.target.closest('[data-now]')) showLock();
    else if (e.target.closest('[data-off]')) {
      const v = await formDlg('Supprimer le verrouillage', [{ k: 'old', l: 'Mot de passe actuel', t: 'password', req: true }]); if (!v) return;
      if (await lockHash(v.old, L.salt) !== L.hash) { toast('Mot de passe incorrect.', 'err'); return; }
      S.settings.lock = null; persistNow(); toast('Verrouillage supprimé.'); rerender();
    }
  };
}
registerPage({
  id: 'parametres', label: 'Paramètres', icon: 'sliders', group: 'Système', order: 91, locked: true, sub: 'Personnalisation du logiciel',
  tabs: [
    { id: 'profil', label: 'Profil & alertes', icon: 'users', render: renderProfileTab },
    { id: 'apparence', label: 'Apparence & modules', icon: 'eye', render: renderLookTab },
    { id: 'listes', label: 'Listes', icon: 'list', render: renderListsTab },
    { id: 'statuts', label: 'Statuts', icon: 'flag', render: renderStatusTab },
    { id: 'modeles', label: 'Modèles & check-lists', icon: 'clipboard', render: renderModelsTab },
    { id: 'champs', label: 'Champs complémentaires', icon: 'plus', render: renderCustomFieldsTab },
    { id: 'securite', label: 'Verrouillage & confidentialité', icon: 'lock', render: renderSecurityTab },
  ],
});

/* ---------- Aide intégrée ---------- */
const HELP = [
  ['Prise en main', 'home', `<p>PILOT'COM centralise le suivi de la section commandement : tâches, agenda, courrier, espaces verts, hébergements, badges, pool automobile, matériels, vaguemestre, inspections, permanences, RAA, coordination, rédaction et statistiques.</p>
    <ol><li><b>Tableau de bord</b> : vue de la journée, retards, échéances, validations. Personnalisable (bouton « Personnaliser »).</li><li><b>Création rapide</b> : bouton <b>+</b> en haut (ou <kbd>Alt</kbd>+<kbd>N</kbd> pour une tâche).</li>
    <li><b>Recherche globale</b> : <kbd>Ctrl</kbd>+<kbd>K</kbd>, puis tapez un mot, une référence, une immatriculation…</li><li><b>Fiches</b> : cliquez une ligne pour l'ouvrir ; <kbd>Ctrl</kbd>+<kbd>Entrée</kbd> enregistre, <kbd>Échap</kbd> ferme.</li><li><b>Actions</b> : bouton ⋯ en bout de ligne (dupliquer, reporter, déléguer, clôturer, archiver, créer une tâche liée, générer un document…).</li></ol>`],
  ['Code couleur', 'flag', `<p>Le même code couleur s'applique partout :</p><p><span class="badge k-red">Rouge</span> urgent ou en retard · <span class="badge k-orange">Orange</span> échéance proche · <span class="badge k-blue">Bleu</span> en cours · <span class="badge k-violet">Violet</span> attente de validation · <span class="badge k-yellow">Jaune</span> attente d'une réponse · <span class="badge k-green">Vert</span> terminé ou validé · <span class="badge k-grey">Gris</span> archivé.</p><p>Les statuts sont modifiables (Paramètres › Statuts) : leur <i>nature</i> fixe la couleur et le comportement.</p>`],
  ['Interconnexion des modules', 'refresh', `<ul><li>Toutes les échéances (tâches, courriers, réservations, entretiens, permanences, restitutions…) alimentent automatiquement l'<b>agenda</b> et les <b>alertes</b>.</li><li>Certaines fiches créent et tiennent à jour une <b>tâche liée</b> (entretien de véhicule, anomalie grave, décision, actions d'un compte rendu…) ; la tâche se clôt quand la fiche source est soldée.</li><li>Une anomalie saisie lors d'une intervention crée une fiche d'anomalie ; un mouvement de matériel met à jour le stock ; une restitution de véhicule met à jour son kilométrage.</li><li>Les <b>conflits</b> (double réservation, double attribution, agent absent, permanence en double) sont bloqués ou signalés.</li></ul>`],
  ['Notifications et assistant', 'bell', `<p>Le centre de notifications (cloche) regroupe retards, échéances proches, relances, restitutions, conflits, validations, stocks bas, dossiers incomplets, incohérences et rappel de sauvegarde. Chaque alerte peut être marquée lue, reportée ou transformée en tâche.</p><p><b>Limite :</b> les alertes ne sont calculées que lorsque PILOT'COM est ouvert. Aucune notification n'est émise quand le logiciel est fermé.</p><p>L'<b>assistant</b> est un moteur de règles local (sans IA distante) : il propose des priorités et des synthèses ; ses propositions restent des aides à la décision.</p>`],
  ['Rédaction', 'file', `<p>Le module Rédaction produit des <b>projets</b> de documents à partir de modèles personnalisables et des données des fiches. Les zones non renseignées apparaissent sous la forme <code>[À COMPLÉTER : …]</code>.</p><p>Un document généré n'est <b>jamais</b> validé ni signé automatiquement : l'impression porte la mention « PROJET », jusqu'à relecture et validation hiérarchique.</p>
    <p><b>Modèles officiels (compte rendu, note de service).</b> Choisissez la « Mise en page » puis « .odt (modèle officiel) » : le document est produit au format ODT (LibreOffice, Word) dans la trame fournie (en-tête, unité, logo, pied de page). Les lignes placées en tête du texte, avant la première ligne vide, remplissent les rubriques du modèle : <code>N° :</code>, <code>Expéditeur :</code>, <code>Destinataire :</code>, <code>Objet :</code>, <code>Références :</code>, <code>Annexe(s) :</code>, <code>Pièce(s) jointe(s) :</code>, <code>Signataire :</code>, <code>Fonction :</code>. Plusieurs valeurs se séparent par « / ». Grade, ville, adresse, téléphone et messagerie de service se règlent dans Paramètres › Profil. Le fichier est nommé « PROJET_… » : il reste à relire, compléter et faire valider avant signature.</p>`],
  ['Espaces verts', 'leaf', `<p><b>Agents</b> : une fiche par personne (grade, nom, prénom, quotité, horaires, compétences et habilitations). Le matricule interne est attribué automatiquement s'il est laissé vide. Ajoutez autant d'agents que nécessaire.</p>
    <p><b>Plan de travail du jour</b> : « Proposer le plan » répartit une ou plusieurs tâches par agent et par jour ouvré selon le mois et la saison, les missions de la fiche de poste (espaces verts, surveillance des infrastructures, véhicules, manutention, logements, matériel, devis), les cérémonies et visites, les entrées et sorties de logements, les restitutions de véhicules, les absences et les jours fériés. La charge respecte la capacité de chaque agent (heures × quotité). Rien n'est créé avant « Valider et créer » ; les fiches de travail s'impriment.</p>
    <p><b>Guide saisonnier</b> : travaux conseillés mois par mois, fréquences, consignes de sécurité, spécificités d'une caserne et cadre réglementaire. Les références réglementaires sont à vérifier avant diffusion.</p>`],
  ['Sauvegardes et restauration', 'save', `<ul><li>Chaque modification est enregistrée automatiquement dans le <b>stockage local</b> du navigateur (indicateur en bas du menu).</li><li><b>Sauvegarde complète</b> : bouton disquette (1 clic) → fichier JSON. Export <b>chiffré</b> possible (AES-GCM 256, mot de passe non récupérable).</li><li><b>Sauvegarde automatique dans un fichier</b> (Chrome, Edge) : Données & sauvegardes › choisir un fichier.</li><li><b>Restauration</b> : Données & sauvegardes › Importer (remplacer ou fusionner, avec aperçu).</li><li><b>CSV</b> : chaque tableau s'exporte vers Excel et accepte l'import avec correspondance des colonnes, aperçu et détection des doublons.</li><li><b>Corbeille</b> et <b>historique</b> : toute suppression est récupérable ; toute modification est tracée.</li></ul><p class="muted small">Vider les données de navigation efface la base locale : exportez régulièrement.</p>`],
  ['Confidentialité et limites', 'shield', `<ul><li>Fichier unique, hors ligne : aucune donnée n'est transmise sur Internet, aucune télémétrie.</li><li>Aucune connexion aux messageries institutionnelles.</li><li>Ne saisissez jamais de code d'accès, de code PIN ni de secret d'authentification.</li><li>Pas de planning opérationnel sensible dans le module permanences.</li><li>Le RAA de PILOT'COM complète le registre officiel ; il ne le remplace pas.</li><li>Le verrouillage d'écran masque l'affichage ; il ne chiffre pas les données stockées.</li><li>Les données de démonstration sont entièrement fictives.</li></ul>`],
  ['Raccourcis clavier', 'grid', `<table class="t static"><tbody><tr><td><kbd>Ctrl</kbd>+<kbd>K</kbd></td><td>Recherche globale</td></tr><tr><td><kbd>Alt</kbd>+<kbd>N</kbd></td><td>Nouvelle tâche</td></tr><tr><td><kbd>Ctrl</kbd>+<kbd>Entrée</kbd></td><td>Enregistrer la fiche ouverte</td></tr><tr><td><kbd>Échap</kbd></td><td>Fermer la fenêtre</td></tr></tbody></table>`],
];
registerPage({
  id: 'aide', label: 'Aide', icon: 'help', group: 'Système', order: 92, locked: true,
  render(c) {
    c.innerHTML = pageHeader(this, `Version ${APP.version} · documentation intégrée`, `<button class="btn" data-w>${ic('info', 'sm')} Écran d'accueil</button>`) +
      `<div class="toolbar"><div class="tb-l"><div class="search-in">${ic('search', 'sm')}<input type="search" data-hq placeholder="Rechercher dans l'aide…"></div></div></div><div class="grid g2" data-help>${HELP.map(([t, i, h]) => `<div class="card" data-ht="${esc(norm(t + ' ' + h.replace(/<[^>]+>/g, ' ')))}"><div class="card-h">${ic(i)} ${esc(t)}</div><div class="card-b help">${h}</div></div>`).join('')}</div>`;
    $('[data-hq]', c).oninput = e => { const q = norm(e.target.value); $$('[data-ht]', c).forEach(x => x.classList.toggle('hide', !!q && !x.dataset.ht.includes(q))); };
    $('[data-w]', c).onclick = () => showWelcome();
  },
});
