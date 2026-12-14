/* ==========================================================================
   Module 02 : base de données locale partagée, statuts, historique, corbeille,
   génération automatique de tâches (interconnexion des modules).
   ========================================================================== */
const DEFS = {};      // définitions des collections (remplies par les modules)
const COLS = () => Object.keys(DEFS);

/* ---------- Statuts ---------- */
function statusList(col) {
  const custom = S.settings.statuses[col];
  if (Array.isArray(custom) && custom.length) return custom;
  return (DEFS[col].statuses || []).map(([l, k]) => ({ l, k }));
}
function statusKind(col, label) { const s = statusList(col).find(x => x.l === label); return s ? s.k : (label ? 'todo' : 'todo'); }
function recKind(col, r) { const def = DEFS[col]; if (!def.statuses) return def.kindOf ? def.kindOf(r) : 'todo'; return statusKind(col, r[def.statusKey || 'statut']); }
function isDone(col, r) { return ['done', 'archived', 'cancel'].includes(recKind(col, r)); }
function isArchived(col, r) { return ['archived', 'cancel'].includes(recKind(col, r)); }
function firstStatus(col, kind) { const s = statusList(col).find(x => x.k === kind); return s ? s.l : ''; }
function statusBadge(col, label) { if (!label) return ''; return `<span class="badge k-${statusKind(col, label)}">${esc(label)}</span>`; }
const SEV_LABEL = { red: 'Urgent / en retard', orange: 'Échéance proche', blue: 'En cours', violet: 'Attente de validation', yellow: "Attente d'une réponse", green: 'Terminé / validé', grey: 'Archivé' };

/* ---------- Accès aux données ---------- */
const DB = {
  all(col) { if (!Array.isArray(S.data[col])) S.data[col] = []; return S.data[col]; },
  get(col, id) { return id ? this.all(col).find(r => r.id === id) || null : null; },
  title(col, id) { const r = this.get(col, id); return r ? DEFS[col].title(r) : ''; },
  insert(col, rec, o = {}) {
    rec.id = rec.id && !this.get(col, rec.id) ? rec.id : uid();
    const n = nowStamp(); rec.createdAt = rec.createdAt || n; rec.updatedAt = n;
    if (DEFS[col].beforeSave) DEFS[col].beforeSave(rec, null);
    this.all(col).push(rec);
    afterWrite(col, rec, null, o.auto ? 'Création automatique' : (o.action || 'Création'), o);
    return rec;
  },
  update(col, rec, o = {}) {
    const arr = this.all(col); const i = arr.findIndex(r => r.id === rec.id);
    if (i < 0) return this.insert(col, rec, o);
    const old = arr[i]; rec.updatedAt = nowStamp(); rec.createdAt = old.createdAt;
    if (DEFS[col].beforeSave) DEFS[col].beforeSave(rec, old);
    arr[i] = rec;
    afterWrite(col, rec, old, o.action || 'Modification', o);
    return rec;
  },
  upsert(col, rec, o) { return rec.id && this.get(col, rec.id) ? this.update(col, rec, o) : this.insert(col, rec, o); },
  /** Modification partielle d'une fiche. */
  patch(col, id, changes, o = {}) { const r = this.get(col, id); if (!r) return null; return this.update(col, Object.assign(clone(r), changes), o); },
  remove(col, id, o = {}) {
    const arr = this.all(col); const i = arr.findIndex(r => r.id === id); if (i < 0) return;
    const [rec] = arr.splice(i, 1);
    S.trash.unshift({ tid: uid(), col, rec, deletedAt: nowStamp() });
    if (S.trash.length > 2000) S.trash.length = 2000;
    logHistory('Suppression (corbeille)', col, rec, null);
    if (DEFS[col].afterDelete) DEFS[col].afterDelete(rec);
    // Les tâches générées automatiquement et non terminées suivent la fiche source dans la corbeille.
    if (col !== 'tasks') for (const t of DB.all('tasks').filter(t => t.linkCol === col && t.linkId === id && !isDone('tasks', t))) DB.remove('tasks', t.id, { silent: true });
    if (!o.silent) touch();
  },
  restore(tid) {
    const i = S.trash.findIndex(t => t.tid === tid); if (i < 0) return false;
    const [t] = S.trash.splice(i, 1);
    if (this.get(t.col, t.rec.id)) t.rec.id = uid();
    this.all(t.col).push(t.rec);
    logHistory('Restauration', t.col, t.rec, null);
    if (DEFS[t.col].afterSave) DEFS[t.col].afterSave(t.rec, null, true);
    touch(); return true;
  },
};

function afterWrite(col, rec, old, action, o) {
  logHistory(action, col, rec, old);
  const def = DEFS[col];
  try { if (def.afterSave) def.afterSave(rec, old); } catch (e) { console.error(e); }
  try { syncAutoTasks(col, rec); } catch (e) { console.error(e); }
  touch();
}

/* ---------- Historique des modifications ---------- */
function allFields(col) { return (DEFS[col].fields || []).concat((S.settings.customFields[col] || []).map(cf => ({ k: cf.k, l: cf.l, t: cf.t || 'text', custom: true }))); }
function fieldLabel(col, k) { const f = allFields(col).find(x => x.k === k); return f ? f.l : k; }
function displayValue(col, f, v) {
  if (v == null || v === '') return '';
  switch (f.t) {
    case 'date': return fmtD(v);
    case 'ref': return DB.title(f.ref, v) || '(fiche supprimée)';
    case 'bool': return v ? 'Oui' : 'Non';
    case 'checklist': return Array.isArray(v) ? v.map(i => (i.done ? '[x] ' : '[ ] ') + i.t).join(' | ') : '';
    case 'comments': return Array.isArray(v) ? v.map(c => fmtDT(c.ts) + ' : ' + c.t).join(' | ') : '';
    case 'percent': return v + ' %';
    case 'recurrence': return (REC.find(x => x[0] === v) || [, v])[1];
    case 'module': return (PAGES.find(p => p.id === v) || { label: v }).label;
    default: return String(v);
  }
}
function logHistory(action, col, rec, old) {
  const def = DEFS[col]; const changes = [];
  if (old) for (const f of allFields(col)) {
    const a = old[f.k], b = rec[f.k];
    if (JSON.stringify(a ?? '') !== JSON.stringify(b ?? '')) changes.push({ f: f.l, a: short(displayValue(col, f, a), 80), b: short(displayValue(col, f, b), 80) });
  }
  if (old && !changes.length && action === 'Modification') return;
  S.history.unshift({ ts: nowStamp(), action, col, id: rec.id, label: short(def.title(rec), 90), changes: changes.slice(0, 20) });
  if (S.history.length > 5000) S.history.length = 5000;
}

/* ---------- Révision / rafraîchissement ---------- */
let CACHE = { rev: -1 };
function touch() { S.rev++; CACHE = { rev: S.rev, day: today() }; persistSoon(); if (typeof refreshChrome === 'function') refreshChromeSoon(); }
function cached(key, fn) { if (CACHE.rev !== S.rev || CACHE.day !== today()) CACHE = { rev: S.rev, day: today() }; if (!(key in CACHE)) CACHE[key] = fn(); return CACHE[key]; }

/* ---------- Récurrences ---------- */
const REC = [['', 'Aucune'], ['quotidienne', 'Quotidienne'], ['ouvree', 'Jours ouvrés (lun.-ven.)'], ['hebdomadaire', 'Hebdomadaire'], ['bimensuelle', 'Toutes les 2 semaines'], ['mensuelle', 'Mensuelle'], ['trimestrielle', 'Trimestrielle'], ['semestrielle', 'Semestrielle'], ['annuelle', 'Annuelle']];
const REC_STEP = { quotidienne: ['d', 1], hebdomadaire: ['d', 7], bimensuelle: ['d', 14], mensuelle: ['m', 1], trimestrielle: ['m', 3], semestrielle: ['m', 6], annuelle: ['m', 12] };
function nthOcc(start, rec, k) { const s = REC_STEP[rec]; if (!s) return null; return s[0] === 'd' ? addDays(start, s[1] * k) : addMonths(start, s[1] * k); }
function nextOcc(date, rec) {
  if (rec === 'ouvree') { let d = addDays(date, 1); while (isWeekend(d)) d = addDays(d, 1); return d; }
  return nthOcc(date, rec, 1);
}
/** Occurrences d'une date récurrente comprises dans [from, to]. */
function occurrences(start, rec, from, to, until) {
  const out = []; if (!isISO(start)) return out;
  if (!rec) { if (start >= from && start <= to) out.push(start); return out; }
  if (rec === 'ouvree') { let d = start, n = 0; if (isWeekend(d)) d = nextOcc(d, rec); while (d <= to && n < 3000) { if (until && d > until) break; if (d >= from) out.push(d); d = nextOcc(d, rec); n++; } return out; }
  // saut direct proche de 'from' pour les récurrences longues
  let k = 0; const s = REC_STEP[rec]; if (!s) return out;
  if (from > start) { const approx = s[0] === 'd' ? Math.floor(dDiff(from, start) / s[1]) : Math.floor(dDiff(from, start) / (30.5 * s[1])); k = Math.max(0, approx - 2); }
  for (let n = 0; n < 3000; n++, k++) { const d = nthOcc(start, rec, k); if (d > to || (until && d > until)) break; if (d >= from) out.push(d); }
  return out;
}

/* ---------- Tâches générées automatiquement par les autres modules ---------- */
function syncAutoTasks(col, rec) {
  const def = DEFS[col]; if (!def.autoTasks || col === 'tasks') return;
  const wanted = isArchived(col, rec) ? [] : (def.autoTasks(rec) || []).filter(w => w && w.titre);
  const prefix = col + ':' + rec.id + ':';
  const linked = DB.all('tasks').filter(t => t.link && t.link.startsWith(prefix) && !t.link.includes(':manuel:'));
  for (const w of wanted) {
    const key = prefix + w.key;
    const open = linked.find(t => t.link === key && !isDone('tasks', t));
    if (open) {
      if (open.echeance !== (w.echeance || '') || open.titre !== w.titre) {
        const upd = Object.assign(clone(open), { echeance: w.echeance || '', titre: w.titre });
        DB.update('tasks', upd, { action: 'Mise à jour automatique' });
      }
    } else if (!linked.some(t => t.link === key && (t.echeance || '') === (w.echeance || ''))) {
      DB.insert('tasks', Object.assign({
        titre: w.titre, description: w.description || '', categorie: w.categorie || def.category || 'Divers', module: def.page,
        debut: '', echeance: w.echeance || '', responsable: w.responsable || '', priorite: w.priorite || 'Normale',
        statut: firstStatus('tasks', 'todo'), avancement: 0, sousTaches: [], checklist: [], commentaires: [], recurrence: '', relance: '', refDoc: w.refDoc || '',
        link: key, linkCol: col, linkId: rec.id,
      }), { auto: true });
    }
  }
  // Les tâches dont la cause a disparu (anomalie résolue, échéance supprimée…) sont clôturées automatiquement.
  const keys = new Set(wanted.map(w => prefix + w.key));
  for (const t of linked) if (!keys.has(t.link) && !isDone('tasks', t)) {
    const c = clone(t); c.statut = firstStatus('tasks', 'done'); c.avancement = 100; c.closedAt = today();
    c.commentaires = (c.commentaires || []).concat([{ ts: nowStamp(), t: 'Clôture automatique : la cause de la tâche a été levée dans la fiche source.' }]);
    DB.update('tasks', c, { action: 'Clôture automatique' });
  }
}

/* ---------- Validation des saisies ---------- */
const SECRET_RE = /(code\s*(d['’]?\s*acc[eè]s|pin|secret|alarme|porte)?|mot\s*de\s*passe|password|pin)\s*[:=]?\s*[\w#*]{3,}/i;
function validateRecord(col, r, isNew) {
  const def = DEFS[col]; const errors = []; const warnings = []; const fieldErr = {};
  for (const f of allFields(col)) {
    const v = r[f.k];
    if (f.req && (v == null || v === '' || (Array.isArray(v) && !v.length))) { fieldErr[f.k] = 'Champ obligatoire'; }
    if (f.t === 'date' && v && !isISO(v)) fieldErr[f.k] = 'Date invalide';
    if (f.t === 'time' && v && !/^\d{2}:\d{2}$/.test(v)) fieldErr[f.k] = 'Heure invalide';
    if ((f.t === 'number' || f.t === 'percent') && v !== '' && v != null) {
      if (!Number.isFinite(Number(v))) fieldErr[f.k] = 'Nombre invalide';
      else if (f.min != null && Number(v) < f.min) fieldErr[f.k] = 'Valeur minimale : ' + f.min;
      else if (f.max != null && Number(v) > f.max) fieldErr[f.k] = 'Valeur maximale : ' + f.max;
    }
    if (typeof v === 'string' && v.length > (f.t === 'textarea' ? 20000 : 1000)) fieldErr[f.k] = 'Texte trop long';
  }
  for (const [a, b, msg] of def.ranges || []) {
    if (r[a] && r[b] && r[b] < r[a]) fieldErr[b] = msg || 'La date de fin doit être postérieure ou égale à la date de début';
  }
  if (def.noSecrets) for (const f of allFields(col)) { if (typeof r[f.k] === 'string' && SECRET_RE.test(r[f.k])) fieldErr[f.k] = "Ne saisissez aucun code d'accès, code PIN ou secret d'authentification dans ce registre."; }
  if (def.validate) { const res = def.validate(r, isNew) || {}; (res.errors || []).forEach(e => errors.push(e)); (res.warnings || []).forEach(w => warnings.push(w)); }
  return { errors, warnings, fieldErr, ok: !errors.length && !Object.keys(fieldErr).length };
}
/** Recherche de chevauchement : renvoie les fiches en conflit. */
function overlapping(col, rec, sameKey, interval, exclude) {
  const [a1, a2] = interval(rec); if (a1 == null || a2 == null) return [];
  return DB.all(col).filter(o => o.id !== rec.id && sameKey(o) === sameKey(rec) && sameKey(rec) && !(exclude && exclude(o))).filter(o => { const [b1, b2] = interval(o); return b1 != null && b2 != null && a1 < b2 && b1 < a2; });
}
function defaultsFor(col) {
  const r = {};
  for (const f of allFields(col)) {
    if (f.def !== undefined) r[f.k] = typeof f.def === 'function' ? f.def() : clone(f.def);
    else if (f.t === 'checklist' || f.t === 'comments') r[f.k] = [];
    else if (f.t === 'status') r[f.k] = statusList(col)[0] ? statusList(col)[0].l : '';
    else if (f.t === 'bool') r[f.k] = false;
    else r[f.k] = '';
  }
  return r;
}
