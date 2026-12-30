/* ==========================================================================
   Module 27 : assistant de rédaction administrative — modèles personnalisables
   et données locales uniquement. Aucun document n'est réputé validé ou signé.
   ========================================================================== */
const DOC_HEAD = `{{unite}}
Section commandement
Affaire suivie par : {{nom}}

`;
const DEFAULT_DOC_TEMPLATES = [
  { key: 'courrier', name: 'Courrier administratif', sources: ['courriers'], body: DOC_HEAD + `{{lieu_date}}

Objet : {{fiche.objet}}
Référence : {{fiche.reference}}

{{formule_appel}},

[À COMPLÉTER : exposé de la demande / de la situation]

[À COMPLÉTER : décision, réponse ou suite donnée]

Je vous prie d'agréer, {{formule_appel_fin}}, l'expression de ma considération distinguée.

{{signataire}}` },
  { key: 'note', name: 'Note de service', sources: [], layout: 'ns', body: `N° : [À COMPLÉTER]
Objet : [À COMPLÉTER]
Références : [À COMPLÉTER ou Néant]
Annexe(s) : Néant
Pièce(s) jointe(s) : Néant
Signataire : [À COMPLÉTER : NOM Prénom]
Fonction : {{signataire}}

DESTINATAIRES : [À COMPLÉTER]

1. Contexte
[À COMPLÉTER]

2. Dispositions
[À COMPLÉTER]

3. Entrée en vigueur
La présente note prend effet à compter du [À COMPLÉTER].` },
  { key: 'cr', name: 'Compte rendu de réunion', sources: ['reunions'], layout: 'cr', body: `N° : [À COMPLÉTER]
Expéditeur : {{auteur}}
Destinataire : [À COMPLÉTER : autorité destinataire]
Objet : compte rendu de la réunion « {{fiche.titre}} »

Réunion : {{fiche.titre}}
Date : {{fiche.date}} — {{fiche.heure}} à {{fiche.heureFin}}
Lieu : {{fiche.lieu}}
Participants : {{fiche.participants}}

1. Ordre du jour
{{fiche.ordreDuJour}}

2. Relevé de décisions
{{fiche.compteRendu}}

3. Actions décidées
{{fiche.actionsCR}}` },
  { key: 'intervention', name: "Fiche d'intervention (espaces verts)", sources: ['gv_interventions'], body: DOC_HEAD + `FICHE D'INTERVENTION

Date : {{fiche.date}} {{fiche.heure}}
Agent : {{fiche.agent}}
Nature des travaux : {{fiche.nature}}
Zone / lieu : {{fiche.zone}}
Durée prévue : {{fiche.duree}} h
Équipement : {{fiche.equipement}}

Consignes :
{{fiche.description}}

Travaux réalisés :
{{fiche.travauxRealises}}

Anomalie constatée :
{{fiche.anomalie}}

Visa de l'agent :                      Visa du responsable :` },
  { key: 'attribution', name: "Fiche d'attribution", sources: ['heb_attributions', 'badges', 'materiels'], body: DOC_HEAD + `FICHE D'ATTRIBUTION

{{fiche.titre}}

{{fiche.details}}

Le bénéficiaire reconnaît avoir reçu le bien désigné ci-dessus et s'engage à le restituer à l'échéance prévue.

Fait le {{date}}

Le bénéficiaire :                      Pour la section commandement :` },
  { key: 'restitution', name: 'Fiche de restitution', sources: ['heb_attributions', 'badges', 'materiels', 'reservations'], body: DOC_HEAD + `FICHE DE RESTITUTION

{{fiche.titre}}

{{fiche.details}}

État constaté à la restitution : [À COMPLÉTER]
Observations : [À COMPLÉTER]

Fait le {{date}}

Le bénéficiaire :                      Pour la section commandement :` },
  { key: 'bordereau', name: "Bordereau d'envoi", sources: ['courriers'], body: DOC_HEAD + `BORDEREAU D'ENVOI

Destinataire : {{fiche.destinataire}}
N° d'enregistrement : {{fiche.num}}

| Désignation des pièces | Nombre | Observations |
| {{fiche.objet}} | 1 | Pour [attribution / information / suite à donner] |

Fait le {{date}}
{{signataire}}` },
  { key: 'relance', name: 'Message de relance', sources: ['courriers', 'demandes'], body: `Objet : RELANCE — {{fiche.objet}}

{{formule_appel}},

Par {{fiche.titre_court}} en date du {{fiche.date_principale}}, une demande vous a été adressée. Sauf erreur de notre part, celle-ci demeure à ce jour sans réponse.

Je vous saurais gré de bien vouloir nous faire parvenir les éléments attendus dans les meilleurs délais{{fiche.dateLimite_phrase}}.

Je vous remercie par avance.

{{nom}}
{{fonction}}` },
  { key: 'bilan', name: "Bilan d'activité", sources: [], period: true, layout: 'cr', body: `N° : [À COMPLÉTER]
Expéditeur : {{auteur}}
Destinataire : [À COMPLÉTER : autorité destinataire]
Objet : bilan d'activité de la section commandement du {{periode_debut}} au {{periode_fin}}

{{bloc.bilan}}

Points marquants : [À COMPLÉTER]` },
  { key: 'passation', name: 'Passation de consignes', sources: [], period: true, body: `PASSATION DE CONSIGNES
Absence du {{periode_debut}} au {{periode_fin}} — établie le {{date}} par {{nom}}

1. URGENCES ET RETARDS
{{bloc.urgences}}

2. ÉCHÉANCES PENDANT L'ABSENCE
{{bloc.echeances}}

3. RÉUNIONS PRÉVUES
{{bloc.reunions}}

4. DOSSIERS NON CLÔTURÉS
{{bloc.taches_ouvertes}}

5. DOSSIERS EN ATTENTE DE VALIDATION
{{bloc.validations}}

6. DOSSIERS EN ATTENTE DE RÉPONSE
{{bloc.attentes}}

7. CONSIGNES PARTICULIÈRES EN VIGUEUR
{{bloc.consignes}}

Points de contact : [À COMPLÉTER]` },
  { key: 'point', name: 'Point de situation', sources: [], period: true, layout: 'cr', body: `N° : [À COMPLÉTER]
Expéditeur : {{auteur}}
Destinataire : [À COMPLÉTER : autorité destinataire]
Objet : point de situation de la section commandement au {{date_courte}}

1. Synthèse
{{bloc.synthese}}

2. Urgences et retards
{{bloc.urgences}}

3. Échéances à venir (du {{periode_debut}} au {{periode_fin}})
{{bloc.echeances}}

4. Validations attendues
{{bloc.validations}}

5. Activité récente
{{bloc.bilan}}` },
];
const DOC_VARS = {
  'date': 'date du jour en toutes lettres', 'date_courte': 'date du jour (JJ/MM/AAAA)', 'lieu_date': '« Ville, le … » (ville du profil)', 'nom': 'nom / fonction de l’utilisateur', 'auteur': 'grade, nom et fonction (expéditeur)', 'ville': 'ville (lieu de rédaction)', 'fonction': 'fonction', 'unite': 'unité', 'signataire': 'bloc signataire',
  'formule_appel': 'Madame, Monsieur', 'formule_appel_fin': 'Madame, Monsieur', 'periode_debut': 'début de période', 'periode_fin': 'fin de période',
  'fiche.<champ>': 'champ de la fiche source (ex. fiche.objet)', 'fiche.titre': 'intitulé de la fiche', 'fiche.details': 'liste de tous les champs renseignés',
  'bloc.synthese': 'synthèse quotidienne', 'bloc.urgences': 'urgences et retards', 'bloc.echeances': 'échéances de la période', 'bloc.taches_ouvertes': 'tâches non clôturées',
  'bloc.validations': 'dossiers en attente de validation', 'bloc.attentes': 'dossiers en attente de réponse', 'bloc.consignes': 'consignes actives', 'bloc.reunions': 'réunions de la période', 'bloc.bilan': "statistiques d'activité de la période",
};
function activityStats(from, to) {
  const inP = d => d && d >= from && d <= to; const day = s => (s || '').slice(0, 10);
  const tasks = DB.all('tasks');
  const created = tasks.filter(t => inP(day(t.createdAt))), closed = tasks.filter(t => inP(t.closedAt));
  const cour = DB.all('courriers').filter(c => inP(c.date));
  const delays = DB.all('courriers').filter(c => inP(c.dateTraitement) && c.date).map(c => dDiff(c.dateTraitement, c.date));
  const tdel = closed.map(t => dDiff(t.closedAt, day(t.createdAt))).filter(n => n != null && n >= 0);
  const per = {};
  for (const col of COLS()) { const p = DEFS[col].page; per[p] = (per[p] || 0) + DB.all(col).filter(r => inP(day(r.createdAt))).length; }
  const closedRecs = COLS().reduce((s, col) => s + DB.all(col).filter(r => DEFS[col].statuses && isDone(col, r) && inP(day(r.updatedAt))).length, 0);
  return { created, closed, cour, arr: cour.filter(c => c.sens === 'Arrivée').length, dep: cour.filter(c => c.sens === 'Départ').length, delayCour: delays.length ? delays.reduce((a, b) => a + b, 0) / delays.length : null, delayTask: tdel.length ? tdel.reduce((a, b) => a + b, 0) / tdel.length : null, per, closedRecs, open: tasks.filter(t => !isDone('tasks', t)).length, late: tasks.filter(t => !isDone('tasks', t) && t.echeance && t.echeance < today()).length };
}
function docBlock(name, from, to) {
  const lines = (arr, f, empty = '- Néant') => arr.length ? arr.map(f).join('\n') : empty;
  const P = passationData(from, to);
  switch (name) {
    case 'synthese': return dailySynthesis().html.replace(/<li>/g, '\n- ').replace(/<[^>]+>/g, '').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim();
    case 'urgences': return lines(P.urgent.slice(0, 40), a => `- ${a.title} — ${a.detail || ''}`);
    case 'echeances': return lines(P.ech, i => `- ${fmtD(i.date)}${i.time ? ' ' + i.time : ''} : ${i.title}`);
    case 'reunions': return lines(P.meetings, i => `- ${fmtD(i.date)} ${i.time || ''}${i.endTime ? '-' + i.endTime : ''} : ${i.title}`);
    case 'taches_ouvertes': return lines(P.open.slice(0, 80), t => `- [${t.priorite || '—'}] ${t.titre} — échéance ${fmtD(t.echeance) || 'non fixée'} — ${t.responsable || 'non attribuée'} — ${t.statut}${t.avancement ? ' (' + t.avancement + ' %)' : ''}`);
    case 'validations': return lines(P.valid, ([c, r]) => `- ${DEFS[c].label} : ${DEFS[c].title(r)} (depuis le ${fmtD((r.updatedAt || '').slice(0, 10))})`);
    case 'attentes': return lines(P.waiting, ([c, r]) => `- ${DEFS[c].label} : ${DEFS[c].title(r)}`);
    case 'consignes': return lines(P.consignes, c => `- ${c.objet}${c.validite ? ' (jusqu’au ' + fmtD(c.validite) + ')' : ''}${c.contenu ? ' : ' + short(c.contenu.replace(/\s+/g, ' '), 160) : ''}`);
    case 'bilan': {
      const s = activityStats(from, to); const rate = s.created.length ? Math.round(s.closed.length / Math.max(s.created.length, s.closed.length) * 100) : null;
      return [`- Tâches créées : ${s.created.length} ; tâches clôturées : ${s.closed.length}${rate != null ? ' ; taux de réalisation : ' + rate + ' %' : ''}`, `- Tâches ouvertes à date : ${s.open} (dont ${s.late} en retard)`,
        `- Courriers enregistrés : ${s.cour.length} (${s.arr} arrivée(s), ${s.dep} départ(s))${s.delayCour != null ? ' ; délai moyen de traitement : ' + fmtNum(s.delayCour, 1) + ' j' : ''}`,
        s.delayTask != null ? `- Délai moyen de clôture des tâches : ${fmtNum(s.delayTask, 1)} j` : '', `- Dossiers clôturés (tous modules) : ${s.closedRecs}`,
        `- Activité par module (fiches créées) : ${Object.entries(s.per).filter(([, n]) => n).map(([p, n]) => (PAGES.find(x => x.id === p)?.label || p) + ' ' + n).join(', ') || 'néant'}`].filter(Boolean).join('\n');
    }
  }
  return `[bloc inconnu : ${name}]`;
}
function ficheValue(col, r, k) {
  const def = DEFS[col];
  if (k === 'titre') return def.title(r);
  if (k === 'details') return allFields(col).filter(f => !['checklist', 'comments', 'section', 'info'].includes(f.t) && !f.hidden && r[f.k] !== '' && r[f.k] != null && r[f.k] !== false).map(f => `${f.l} : ${displayValue(col, f, r[f.k])}`).join('\n');
  if (k === 'titre_court') return (r.num ? 'courrier n° ' + r.num : r.refMessage ? 'message ' + r.refMessage : 'notre envoi');
  if (k === 'date_principale') return fmtD(r.date || r.dateReception || r.dateDemande || (r.createdAt || '').slice(0, 10));
  if (k === 'dateLimite_phrase') { const d = r.dateLimite || r.echeance; return d ? ', et au plus tard le ' + fmtD(d) : ''; }
  const f = allFields(col).find(x => x.k === k); if (!f) return null;
  const v = displayValue(col, f, r[k]); return v === '' ? `[${f.l} non renseigné]` : v;
}
function fillTemplate(body, { col, id, from, to }) {
  const p = S.settings.profile; const t = today(); const r = col && id ? DB.get(col, id) : null;
  return body.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (m, key) => {
    if (key.startsWith('bloc.')) return docBlock(key.slice(5), from || t, to || addDays(t, 7));
    if (key.startsWith('fiche.')) { if (!r) return `[À COMPLÉTER : ${key.slice(6)}]`; const v = ficheValue(col, r, key.slice(6)); return v == null ? `[À COMPLÉTER : ${key.slice(6)}]` : v; }
    const vars = { date: fmtLong(t), date_courte: fmtD(t), lieu_date: (p.ville || 'Orléans') + ', le ' + fmtLong(t).replace(/^\S+ /, ''), nom: p.nom, ville: p.ville || '', auteur: [[p.grade, p.nom].filter(Boolean).join(' '), p.fonction].filter(Boolean).join(', '), fonction: p.fonction, unite: p.unite, signataire: p.signataire, formule_appel: 'Madame, Monsieur', formule_appel_fin: 'Madame, Monsieur', periode_debut: fmtD(from || t), periode_fin: fmtD(to || addDays(t, 7)) };
    return key in vars ? vars[key] : `[À COMPLÉTER : ${key}]`;
  });
}
function openDocGenerator(o) { UI.doc = Object.assign({ tplKey: '', col: '', id: '', from: '', to: '', text: '', title: '', auto: true }, o); go('redaction', 'generer'); }

function renderDocGen(host) {
  const T = S.settings.docTemplates; const st = UI.doc = UI.doc || { tplKey: T[0]?.key || '', col: '', id: '', from: today(), to: addDays(today(), 7), text: '', auto: false };
  if (!st.tplKey && st.col && !st.text) st.tplKey = (T.find(t => t.sources.includes(st.col)) || T[0] || {}).key || '';
  if (st.tplKey && !T.find(t => t.key === st.tplKey) && !st.text) st.tplKey = T[0]?.key || '';
  const tpl = T.find(t => t.key === st.tplKey);
  if (st.layout === undefined || st.layoutFor !== st.tplKey) { st.layout = tpl ? (tpl.layout || '') : (st.layout || ''); st.layoutFor = st.tplKey; }
  if (tpl && st.col && !tpl.sources.includes(st.col)) { st.col = tpl.sources[0] || ''; st.id = ''; }
  if (tpl && !st.col && tpl.sources.length) st.col = tpl.sources[0];
  if (!st.from) st.from = tpl && tpl.key === 'bilan' ? startOfWeek(today()) : today();
  if (!st.to) st.to = tpl && tpl.key === 'bilan' ? addDays(startOfWeek(today()), 6) : addDays(today(), 7);
  if (st.auto && tpl) { st.text = fillTemplate(tpl.body, st); st.auto = false; }
  const recs = st.col ? DB.all(st.col).slice().sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt))) : [];
  host.innerHTML = `<div class="notice warn">${ic('alert')}<div>Les documents sont générés à partir de modèles et de données locales. <b>Ils constituent des projets : aucun document n'est validé ni signé automatiquement.</b> Relisez, complétez les mentions « [À COMPLÉTER] » et soumettez-les au circuit de validation.</div></div>
  <div class="grid" style="grid-template-columns:320px 1fr;align-items:start">
    <div class="card"><div class="card-h">${ic('sliders')} Paramètres</div><div class="card-b form" style="grid-template-columns:1fr">
      <div class="fld"><label>Modèle</label><select data-s="tplKey">${st.text && !tpl ? '<option value="">(texte importé)</option>' : ''}${T.map(t => `<option value="${esc(t.key)}" ${t.key === st.tplKey ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select></div>
      ${tpl && tpl.sources.length ? `<div class="fld"><label>Source</label><select data-s="col">${tpl.sources.filter(c => DEFS[c]).map(c => `<option value="${c}" ${c === st.col ? 'selected' : ''}>${esc(DEFS[c].plural)}</option>`).join('')}</select></div>
        <div class="fld"><label>Fiche (données reprises automatiquement)</label><select data-s="id"><option value="">— aucune (mentions à compléter) —</option>${recs.map(r => `<option value="${esc(r.id)}" ${r.id === st.id ? 'selected' : ''}>${esc(short(DEFS[st.col].title(r), 70))}</option>`).join('')}</select></div>` : ''}
      <div class="fld"><label>Période (blocs automatiques)</label><div style="display:flex;gap:6px"><input type="date" data-s="from" value="${esc(st.from)}"><input type="date" data-s="to" value="${esc(st.to)}"></div></div>
      ${tpl && tpl.key === 'bilan' ? `<div style="display:flex;gap:6px;flex-wrap:wrap"><button class="btn sm" data-per="w">Semaine</button><button class="btn sm" data-per="m">Mois</button><button class="btn sm" data-per="pm">Mois précédent</button></div>` : ''}
      <div class="fld"><label>Mise en page</label><select data-lay>${Object.entries(LAYOUTS).map(([k, l]) => `<option value="${k}" ${k === st.layout ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>${st.layout ? `<small>Lignes d'en-tête reconnues (en début de texte, avant la première ligne vide) : N°, Expéditeur, Destinataire, Objet, Références, Annexe(s), Pièce(s) jointe(s), Signataire, Fonction, Date.</small>` : ''}</div>
      <button class="btn primary" data-gen>${ic('refresh', 'sm')} Générer / regénérer</button>
      <p class="muted small">Regénérer remplace le texte de droite.</p>
    </div></div>
    <div class="card"><div class="card-h">${ic('file')} Prévisualisation modifiable <span class="r" style="display:flex;gap:6px"><button class="btn sm" data-copy>${ic('copy', 'sm')} Copier</button><button class="btn sm" data-txt>${ic('download', 'sm')} .txt</button>${odtAvailable(st.layout) ? `<button class="btn sm" data-odt title="Document ODT (LibreOffice / Word) au format du modèle officiel">${ic('download', 'sm')} .odt (modèle officiel)</button>` : ''}${st.tplKey === 'passation' ? `<button class="btn sm" data-consigne>${ic('flag', 'sm')} Enregistrer comme consigne</button>` : ''}<button class="btn sm primary" data-print>${ic('printer', 'sm')} Imprimer / PDF</button></span></div>
      <div class="card-b"><textarea class="doc-area" data-area rows="28" placeholder="Choisissez un modèle puis « Générer ».">${esc(st.text)}</textarea>
      <p class="muted small">${(st.text.match(/\[À COMPLÉTER[^\]]*\]/g) || []).length} mention(s) « À COMPLÉTER » restante(s).</p></div></div>
  </div>`;
  const area = $('[data-area]', host); area.oninput = () => { st.text = area.value; };
  host.onchange = e => { if (e.target.dataset.lay !== undefined) { st.layout = e.target.value; renderDocGen(host); return; } const k = e.target.dataset.s; if (!k) return; st[k] = e.target.value; if (k === 'tplKey') { st.col = ''; st.id = ''; st.from = ''; st.to = ''; } if (k === 'col') st.id = ''; if (k !== 'from' && k !== 'to') st.auto = true; renderDocGen(host); };
  $$('[data-per]', host).forEach(b => b.onclick = () => { const t = today(); const p = b.dataset.per; if (p === 'w') { st.from = startOfWeek(t); st.to = addDays(st.from, 6); } else if (p === 'm') { st.from = startOfMonth(t); st.to = endOfMonth(t); } else { st.from = startOfMonth(addMonths(startOfMonth(t), -1)); st.to = endOfMonth(st.from); } st.auto = true; renderDocGen(host); });
  $('[data-gen]', host).onclick = async () => { if (st.text && !(await confirmDlg('Remplacer le texte actuel par une nouvelle génération ?', { ok: 'Regénérer' }))) return; st.auto = true; renderDocGen(host); };
  $('[data-copy]', host).onclick = () => copyText(area.value).then(ok => toast(ok ? 'Texte copié.' : 'Copie impossible : sélectionnez le texte manuellement.', ok ? 'ok' : 'warn'));
  $('[data-txt]', host).onclick = () => download(`PILOTCOM-${(tpl ? tpl.key : 'document')}-${stampName()}.txt`, area.value.replace(/\n/g, '\r\n'));
  $('[data-print]', host).onclick = () => printHTML(tpl ? tpl.name : (st.title || 'Document'), st.layout ? layoutHTML(st.layout, area.value) : `<pre>${esc(area.value)}</pre>`, { draft: true });
  const od = $('[data-odt]', host); if (od) od.onclick = () => exportODT(st.layout, area.value);
  const cs = $('[data-consigne]', host); if (cs) cs.onclick = () => { DB.insert('consignes', { date: today(), type: 'Passation (absence)', objet: `Passation de consignes — absence du ${fmtD(st.from)} au ${fmtD(st.to)}`, contenu: area.value, emetteur: 'Adjointe au chef de section', priorite: 'Haute', validite: st.to, statut: 'Active' }); toast('Passation enregistrée dans les consignes actives.'); };
}
function renderDocTemplates(host) {
  const T = S.settings.docTemplates;
  host.innerHTML = `<div class="toolbar"><div class="tb-l muted small">Modifiez librement les modèles. Variables disponibles ci-dessous (écrites entre doubles accolades).</div><div class="tb-r"><button class="btn" data-reset>${ic('undo', 'sm')} Restaurer les modèles d'origine</button><button class="btn primary" data-new>${ic('plus', 'sm')} Nouveau modèle</button></div></div>
  <div class="grid g2"><div class="card"><div class="card-h">${ic('file')} Modèles (${T.length})</div><div class="card-b">${T.map((t, i) => `<div class="li" data-i="${i}"><i class="bar blue"></i><div class="lt"><div>${esc(t.name)}</div><div class="s">${t.sources.length ? 'Source : ' + esc(t.sources.map(c => DEFS[c]?.plural || c).join(', ')) : 'Modèle libre / blocs automatiques'}</div></div><button class="btn sm" data-use="${i}">Utiliser</button><button class="icon-btn" data-dup="${i}" title="Dupliquer">${ic('copy', 'sm')}</button><button class="icon-btn" data-del="${i}" title="Supprimer">${ic('trash', 'sm')}</button></div>`).join('')}</div></div>
  <div class="card"><div class="card-h">${ic('info')} Variables</div><div class="card-b">${Object.entries(DOC_VARS).map(([k, v]) => `<div class="stat-row"><code>{{${esc(k)}}}</code><span class="muted">${esc(v)}</span></div>`).join('')}</div></div></div>`;
  host.onclick = async e => {
    const b = e.target.closest('[data-i],[data-use],[data-dup],[data-del],[data-new],[data-reset]'); if (!b) return;
    if (b.dataset.use !== undefined) { e.stopPropagation(); openDocGenerator({ tplKey: T[+b.dataset.use].key }); return; }
    if (b.dataset.dup !== undefined) { e.stopPropagation(); const c = clone(T[+b.dataset.dup]); c.key = 'tpl_' + uid(); c.name += ' (copie)'; T.push(c); persistNow(); renderDocTemplates(host); return; }
    if (b.dataset.del !== undefined) { e.stopPropagation(); if (await confirmDlg(`Supprimer le modèle « ${T[+b.dataset.del].name} » ?`, { danger: true, ok: 'Supprimer' })) { T.splice(+b.dataset.del, 1); persistNow(); renderDocTemplates(host); } return; }
    if (b.dataset.reset !== undefined) { if (await confirmDlg('Restaurer les modèles d’origine ? Les modèles modifiés seront remplacés (les modèles créés sont conservés).', { ok: 'Restaurer' })) { const own = T.filter(t => !DEFAULT_DOC_TEMPLATES.find(d => d.key === t.key)); S.settings.docTemplates = clone(DEFAULT_DOC_TEMPLATES).concat(own); persistNow(); renderDocTemplates(host); } return; }
    const i = b.dataset.new !== undefined ? -1 : +b.dataset.i; editTemplate(i, () => renderDocTemplates(host));
  };
}
function editTemplate(i, done) {
  const T = S.settings.docTemplates; const t = i >= 0 ? T[i] : { key: 'tpl_' + uid(), name: '', sources: [], body: DOC_HEAD };
  const m = modal({ title: i >= 0 ? 'Modifier le modèle' : 'Nouveau modèle', size: 'xl' });
  m.body.innerHTML = `<div class="form"><div class="fld"><label>Nom du modèle <b class="req">*</b></label><input type="text" data-n value="${esc(t.name)}" maxlength="120"></div>
    <div class="fld"><label>Source de données (facultatif)</label><select data-src><option value="">Aucune</option>${COLS().map(c => `<option value="${c}" ${t.sources[0] === c ? 'selected' : ''}>${esc(DEFS[c].plural)}</option>`).join('')}</select></div>
    <div class="fld"><label>Mise en page par défaut</label><select data-lay>${Object.entries(LAYOUTS).map(([k, l]) => `<option value="${k}" ${k === (t.layout || '') ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></div>
    <div class="fld full"><label>Texte du modèle</label><textarea class="doc-area" data-b rows="22">${esc(t.body)}</textarea><small>Variables : {{date}}, {{nom}}, {{fiche.objet}}, {{fiche.details}}, {{bloc.urgences}}… (liste complète dans l'onglet Modèles).</small></div></div>`;
  m.foot.innerHTML = `<span class="sp"></span><button class="btn" data-c>Annuler</button><button class="btn primary" data-ok>Enregistrer</button>`;
  m.foot.querySelector('[data-c]').onclick = () => m.close();
  m.foot.querySelector('[data-ok]').onclick = () => {
    const name = $('[data-n]', m.body).value.trim(); if (!name) { toast('Indiquez un nom.', 'err'); return; }
    const src = $('[data-src]', m.body).value; const nt = Object.assign(t, { name, body: $('[data-b]', m.body).value.slice(0, 50000), layout: $('[data-lay]', m.body).value });
    if (src) nt.sources = t.sources.includes(src) ? [src].concat(t.sources.filter(x => x !== src)) : [src]; else nt.sources = [];
    if (i < 0) T.push(nt); persistNow(); m.close(); toast('Modèle enregistré.'); done();
  };
}
registerPage({
  id: 'redaction', label: 'Rédaction', icon: 'file', group: 'Service', order: 31, sub: 'Assistant de rédaction administrative',
  tabs: [{ id: 'generer', label: 'Générer un document', icon: 'edit', render: renderDocGen }, { id: 'modeles', label: 'Modèles', icon: 'file', render: renderDocTemplates }],
});
