'use strict';
/* ==========================================================================
   PILOT'COM — Assistant de pilotage et de gestion du commandement
   Application autonome : aucune dépendance, aucun appel réseau, aucune télémétrie.
   Module 01 : utilitaires, icônes, état, persistance, chiffrement.
   ========================================================================== */
const APP = { name: "PILOT'COM", version: '1.0.0', key: 'pilotcom.data.v1' };

/* ---------- Utilitaires ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const ESC_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;' };
const esc = v => String(v ?? '').replace(/[&<>"'`]/g, c => ESC_MAP[c]);
const pad = n => String(n).padStart(2, '0');
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
const clone = o => JSON.parse(JSON.stringify(o));
const nowStamp = () => new Date().toISOString();
function iso(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
const today = () => iso(new Date());
const isISO = s => { if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false; const d = new Date(s + 'T12:00:00Z'); return !isNaN(d) && d.toISOString().slice(0, 10) === s; };
function pd(s) { if (!s || typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}/.test(s)) return null; const [y, m, d] = s.slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d); }
function fmtD(s) { if (!s) return ''; if (!/^\d{4}-\d{2}-\d{2}/.test(s)) return String(s); return s.slice(8, 10) + '/' + s.slice(5, 7) + '/' + s.slice(0, 4); }
function fmtDT(ts) { if (!ts) return ''; const d = new Date(ts); if (isNaN(d)) return ''; return fmtD(iso(d)) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); }
function addDays(s, n) { const d = pd(s); if (!d) return s; d.setDate(d.getDate() + n); return iso(d); }
function addMonths(s, n) { const d = pd(s); if (!d) return s; const day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + n); const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); d.setDate(Math.min(day, last)); return iso(d); }
function dDiff(a, b) { const x = pd(a), y = pd(b); if (!x || !y) return null; return Math.round((x - y) / 864e5); }
const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
function fmtLong(s) { const d = pd(s); if (!d) return ''; return JOURS[d.getDay()] + ' ' + d.getDate() + ' ' + MOIS[d.getMonth()] + ' ' + d.getFullYear(); }
function startOfWeek(s) { const d = pd(s); const wd = (d.getDay() + 6) % 7; d.setDate(d.getDate() - wd); return iso(d); }
function startOfMonth(s) { return s.slice(0, 8) + '01'; }
function endOfMonth(s) { const d = pd(s); return iso(new Date(d.getFullYear(), d.getMonth() + 1, 0)); }
function isWeekend(s) { const g = pd(s).getDay(); return g === 0 || g === 6; }
function weekNum(s) { const d = pd(s); const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())); const n = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - n); const y = new Date(Date.UTC(t.getUTCFullYear(), 0, 1)); return Math.ceil(((t - y) / 864e5 + 1) / 7); }
function rangeDays(from, to) { const out = []; let d = from, n = 0; while (d <= to && n < 800) { out.push(d); d = addDays(d, 1); n++; } return out; }
const norm = s => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }
function timeToMin(t) { if (!t || !/^\d{1,2}:\d{2}/.test(t)) return null; const [h, m] = t.split(':').map(Number); return h * 60 + m; }
function stamp(date, time, defMin) { const d = pd(date); if (!d) return null; const m = timeToMin(time); return d.getTime() + (m == null ? defMin : m) * 60000; }
const plural = (n, s, p) => n + ' ' + (n > 1 ? (p || s + 's') : s);
function fmtNum(n, dec = 0) { return Number(n || 0).toLocaleString('fr-FR', { maximumFractionDigits: dec, minimumFractionDigits: 0 }); }
function short(v, n = 60) { const s = typeof v === 'object' && v !== null ? JSON.stringify(v) : String(v ?? ''); return s.length > n ? s.slice(0, n - 1) + '…' : s; }
/** Convertit JJ/MM/AAAA ou AAAA-MM-JJ en ISO ; renvoie null si invalide. */
function toISODate(v) {
  if (v == null) return null; const s = String(v).trim(); if (!s) return '';
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return validYMD(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})$/); if (m) { let y = +m[3]; if (y < 100) y += 2000; return validYMD(y, +m[2], +m[1]); }
  return null;
}
function validYMD(y, mo, d) { const dt = new Date(y, mo - 1, d); if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return null; return iso(dt); }

/* ---------- Icônes (SVG intégrés localement) ---------- */
const ICONS = {
  home: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>',
  bell: '<path d="M6 8a6 6 0 0112 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10 21a2 2 0 004 0"/>',
  spark: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 15l.7 1.8L21.5 17.5l-1.8.7L19 20l-.7-1.8-1.8-.7 1.8-.7z"/>',
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  check: '<path d="M20 6L9 17l-5-5"/>',
  checksq: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M8 12l3 3 5-6"/>',
  mail: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="M22 6l-10 7L2 6"/>',
  msg: '<path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z"/><path d="M8 9h8M8 13h5"/>',
  leaf: '<path d="M11 20A7 7 0 014 13C4 7 9 3 20 3c0 11-4 16-9 17z"/><path d="M4 21c4-6 8-9 12-11"/>',
  building: '<rect x="4" y="2" width="16" height="20" rx="1"/><path d="M9 22v-4h6v4M8 6h2M14 6h2M8 10h2M14 10h2M8 14h2M14 14h2"/>',
  key: '<circle cx="7.5" cy="15.5" r="4.5"/><path d="M10.7 12.3L21 2M16 7l3 3M18 5l2 2"/>',
  car: '<path d="M5 17h14v-5l-2-5H7l-2 5z"/><circle cx="7.5" cy="17.5" r="1.5"/><circle cx="16.5" cy="17.5" r="1.5"/><path d="M5 12h14"/>',
  book: '<path d="M4 19.5A2.5 2.5 0 016.5 17H20V2H6.5A2.5 2.5 0 004 4.5z"/><path d="M4 19.5A2.5 2.5 0 006.5 22H20v-5"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
  box: '<path d="M21 8l-9-5-9 5v8l9 5 9-5z"/><path d="M3 8l9 5 9-5M12 13v8"/>',
  send: '<path d="M22 2L11 13M22 2l-7 20-4-9-9-4z"/>',
  clipboard: '<rect x="5" y="4" width="14" height="18" rx="2"/><path d="M9 2h6v4H9zM9 13l2 2 4-4"/>',
  users: '<circle cx="9" cy="8" r="4"/><path d="M2 21v-1a6 6 0 0112 0v1M16 4a4 4 0 010 8M22 21v-1a6 6 0 00-4-5.6"/>',
  file: '<path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h6"/>',
  chart: '<path d="M3 3v18h18"/><rect x="7" y="12" width="3" height="6"/><rect x="12" y="8" width="3" height="10"/><rect x="17" y="5" width="3" height="13"/>',
  sliders: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
  db: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14c0 1.7 4 3 9 3s9-1.3 9-3V5M3 12c0 1.7 4 3 9 3s9-1.3 9-3"/>',
  help: '<circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 015.8 1c0 2-3 3-3 3M12 17h.01"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4z"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6"/>',
  copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/>',
  download: '<path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
  upload: '<path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M17 8l-5-5-5 5M12 3v12"/>',
  printer: '<path d="M6 9V2h12v7"/><rect x="2" y="9" width="20" height="9" rx="2"/><path d="M6 14h12v8H6z"/>',
  menu: '<path d="M3 6h18M3 12h18M3 18h18"/>',
  moon: '<path d="M21 12.8A9 9 0 1111.2 3a7 7 0 009.8 9.8z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  x: '<path d="M18 6L6 18M6 6l12 12"/>',
  clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  alert: '<path d="M10.3 3.9L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
  right: '<path d="M9 18l6-6-6-6"/>', left: '<path d="M15 18l-6-6 6-6"/>',
  arrow: '<path d="M5 12h14M12 5l7 7-7 7"/>',
  lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0110 0v4"/>',
  archive: '<rect x="2" y="3" width="20" height="5" rx="1"/><path d="M4 8v13h16V8M10 12h4"/>',
  undo: '<path d="M3 7v6h6"/><path d="M21 17a9 9 0 00-15-6.7L3 13"/>',
  delegate: '<circle cx="9" cy="8" r="4"/><path d="M2 21v-1a6 6 0 0112 0v1M19 8v6M16 11h6"/>',
  postpone: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2M5 3L2 6M22 6l-3-3"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  kanban: '<rect x="3" y="3" width="5" height="18" rx="1"/><rect x="10" y="3" width="5" height="12" rx="1"/><rect x="17" y="3" width="4" height="8" rx="1"/>',
  timeline: '<path d="M3 6h10M7 12h12M5 18h8"/>',
  repeat: '<path d="M17 1l4 4-4 4"/><path d="M3 11V9a4 4 0 014-4h14M7 23l-4-4 4-4"/><path d="M21 13v2a4 4 0 01-4 4H3"/>',
  eye: '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8S1 12 1 12z"/><circle cx="12" cy="12" r="3"/>',
  more: '<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>',
  save: '<path d="M19 21H5a2 2 0 01-2-2V5a2 2 0 012-2h11l5 5v11a2 2 0 01-2 2z"/><path d="M17 21v-8H7v8M7 3v5h8"/>',
  wrench: '<path d="M14.7 6.3a4 4 0 00-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 005.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z"/>',
  flag: '<path d="M4 22V4M4 4h13l-2 4 2 4H4"/>',
  grid: '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/>',
  up: '<path d="M18 15l-6-6-6 6"/>', down: '<path d="M6 9l6 6 6-6"/>',
  refresh: '<path d="M23 4v6h-6M1 20v-6h6"/><path d="M3.5 9a9 9 0 0114.8-3.4L23 10M1 14l4.6 4.4A9 9 0 0020.5 15"/>',
  handover: '<path d="M16 3h5v5M21 3l-7 7M8 21H3v-5M3 21l7-7"/>',
};
const ic = (n, cls = '') => `<svg class="ico ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n] || ICONS.info}</svg>`;

/* ---------- Listes paramétrables par défaut ---------- */
const DEFAULT_LISTS = {
  categories: ['Administratif', 'Logistique', 'Management', 'Courrier', 'Hébergement', 'Pool automobile', 'Matériel', 'Espaces verts', 'Inspection', 'Permanences', 'Divers'],
  priorites: ['Urgente', 'Haute', 'Normale', 'Basse'],
  services: ['Section commandement', 'État-major', 'Bureau ressources humaines', 'Bureau logistique', 'Bureau finances', 'Bureau communication', "Centre d'opérations", 'Service des systèmes d\'information', 'Groupement départemental', 'Unité extérieure'],
  responsables: ['Chef de section', 'Adjointe au chef de section', 'Secrétariat SC', 'Gestionnaire logistique', 'Référent espaces verts'],
  typesEvenements: ['Réunion', 'Rendez-vous', 'Échéance administrative', 'Événement', 'Rappel', 'Formation'],
  gvNatures: ['Tonte', 'Taille de haies', 'Débroussaillage', 'Désherbage', 'Arrosage', 'Élagage', 'Ramassage des feuilles', 'Plantation', 'Paillage', 'Scarification / aération', 'Traitement des déchets verts', 'Mise en valeur (cérémonie)', 'Déneigement / salage', 'Nettoyage des abords', 'Tour de surveillance des infrastructures', 'Entretien 1er niveau véhicules', 'Nettoyage de véhicule', 'Manutention', 'Vérification de logement', 'Entretien du matériel', 'Établissement de devis'],
  zonesGV: ["Cour d'honneur", 'Parc nord', 'Abords bâtiment A', 'Parking principal', 'Espace logements', 'Haies périphériques', 'Clôture périphérique', 'Poste de garde / accès', 'Parc automobile SC', 'Logements stagiaires / GAV', 'Atelier / local matériel', 'Ensemble du site'],
  gradesGV: ['Adjoint technique', 'Adjoint technique principal de 2e classe', 'Adjoint technique principal de 1re classe', 'Agent contractuel', 'Ouvrier de l’État'],
  typesAbsence: ['Congé annuel', 'Formation', 'Récupération', 'Absence autorisée', 'Autre'],
  typesActes: ['Arrêté', 'Décision', 'Délégation de signature', 'Note de service', 'Instruction', 'Ordre de mission', 'Autre'],
  creneaux: ['Journée', 'Matin', 'Après-midi'],
  postesPermanence: ["Bureau d'accueil"],
  catMateriel: ['Informatique', 'Mobilier', 'Téléphonie', 'Audiovisuel', 'Fournitures', 'Équipement', 'Autre'],
  catControle: ['Sécurité incendie', 'Locaux', 'Véhicules', 'Matériels', 'Hébergements', 'Hygiène', 'Archives', 'Autre'],
  typesVehicule: ['Véhicule léger', 'Utilitaire', 'Minibus'],
  typesLogement: ['Studio', 'T1', 'T2', 'T3', 'T4', 'Chambre'],
  categoriesHeb: ['GAV', 'CSTAGN', 'Stagiaire'],
  typesPli: ['Colis', 'Lettre recommandée', 'Pli suivi', 'Pli confidentiel (enveloppe close)'],
  typesReunion: ['Réunion de section', 'Comité de direction', 'Réunion de coordination', 'Point hebdomadaire', 'Autre'],
};
const LIST_LABELS = {
  categories: 'Catégories de tâches', priorites: 'Priorités', services: 'Services', responsables: 'Responsables / intervenants',
  typesEvenements: "Types d'événements", gvNatures: "Natures d'interventions (espaces verts)", zonesGV: 'Zones (espaces verts)', gradesGV: 'Grades / corps (espaces verts)',
  typesAbsence: "Types d'absence", typesActes: "Natures d'actes (RAA)", creneaux: 'Créneaux de permanence', postesPermanence: 'Postes de permanence',
  catMateriel: 'Catégories de matériel', catControle: 'Catégories de contrôle', typesVehicule: 'Types de véhicule',
  typesLogement: 'Types de logement', categoriesHeb: "Catégories d'hébergés", typesPli: 'Types de plis (vaguemestre)', typesReunion: 'Types de réunion',
};
const STATUS_KINDS = [['todo', 'À faire / nouveau'], ['progress', 'En cours (bleu)'], ['validation', 'Attente de validation (violet)'], ['waiting', "Attente d'une réponse (jaune)"], ['done', 'Terminé / validé (vert)'], ['archived', 'Archivé (gris)'], ['cancel', 'Annulé (gris)']];
const KIND_LABEL = Object.fromEntries(STATUS_KINDS);

/* ---------- État de l'application ---------- */
let S = null;                    // état complet (persisté)
let BOOT = { firstRun: false, storageOK: true, storageErr: null, corrupt: false };

function defaultSettings() {
  return {
    profile: { nom: 'Adjointe au chef de section', fonction: 'Adjointe au chef de la section commandement', unite: 'Région de gendarmerie (données fictives)', signataire: 'Le chef de la section commandement', grade: '', ville: 'Orléans', adresse: '', tel: '', fax: '', mail: '' },
    theme: 'light', compact: false, sideCollapsed: false,
    lists: clone(DEFAULT_LISTS), statuses: {}, hiddenPages: [],
    dash: null,
    alerts: { soon: 7, courrierRelance: 10, colisAttente: 2, restitution: 7, backupDays: 7, kmMarge: 1000, demandeRelance: 5 },
    courrierFormat: '{SENS}-{AAAA}-{N:4}',
    taskTemplates: null, checklists: null, customFields: {}, docTemplates: null,
    lock: null, lockMinutes: 0,
  };
}
function defaultState() {
  return { app: 'PILOTCOM', schema: 1, createdAt: nowStamp(), rev: 0, settings: defaultSettings(), data: {}, trash: [], history: [], notif: { read: {}, snooze: {} }, meta: { lastExport: null, lastSave: null, demo: false } };
}

/* ---------- Assainissement (protection des importations) ---------- */
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
function sanitizeValue(v, depth = 0) {
  if (depth > 8 || v === undefined) return null;
  if (v === null) return null;
  if (typeof v === 'string') return v.length > 50000 ? v.slice(0, 50000) : v;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'boolean') return v;
  if (Array.isArray(v)) return v.slice(0, 20000).map(x => sanitizeValue(x, depth + 1));
  if (typeof v === 'object') {
    const o = {};
    for (const k of Object.keys(v)) { if (FORBIDDEN_KEYS.has(k) || !/^[\w.\-]{1,80}$/.test(k)) continue; o[k] = sanitizeValue(v[k], depth + 1); }
    return o;
  }
  return null;
}
function sanitizeRecord(r) {
  if (!r || typeof r !== 'object' || Array.isArray(r)) return null;
  const o = sanitizeValue(r);
  if (typeof o.id !== 'string' || !/^[\w\-]{1,60}$/.test(o.id)) o.id = uid();
  return o;
}
/** Fusionne des paramètres importés dans les paramètres par défaut (clés connues seulement). */
function mergeSettings(base, inc) {
  if (!inc || typeof inc !== 'object') return base;
  for (const k of Object.keys(base)) {
    if (!(k in inc) || inc[k] === undefined) continue;
    const bv = base[k], iv = inc[k];
    if (bv && typeof bv === 'object' && !Array.isArray(bv) && iv && typeof iv === 'object' && !Array.isArray(iv) && !['statuses', 'customFields', 'lists'].includes(k)) base[k] = mergeSettings(bv, iv);
    else if (k === 'lists' && iv && typeof iv === 'object') { for (const lk of Object.keys(iv)) if (Array.isArray(iv[lk])) base.lists[lk] = iv[lk].filter(x => typeof x === 'string').map(x => x.slice(0, 200)); }
    else if (bv === null || typeof bv === typeof iv) base[k] = iv;
  }
  return base;
}
/** Collections de modules retirés : conservées telles quelles (sauvegardes) mais plus affichées. */
const LEGACY_COLS = ['messages'];
function sanitizeState(raw) {
  if (!raw || typeof raw !== 'object' || raw.app !== 'PILOTCOM' || !raw.data || typeof raw.data !== 'object') throw new Error("Le fichier n'est pas une sauvegarde PILOT'COM valide.");
  const st = defaultState();
  const clean = sanitizeValue(raw);
  st.createdAt = typeof clean.createdAt === 'string' ? clean.createdAt : st.createdAt;
  st.rev = Number(clean.rev) || 0;
  st.settings = mergeSettings(defaultSettings(), clean.settings || {});
  for (const col of Object.keys(clean.data || {})) {
    if (!Array.isArray(clean.data[col]) || (!DEFS[col] && !LEGACY_COLS.includes(col))) continue;
    const seen = new Set();
    st.data[col] = clean.data[col].map(sanitizeRecord).filter(r => r && !seen.has(r.id) && seen.add(r.id));
  }
  st.trash = Array.isArray(clean.trash) ? clean.trash.filter(t => t && DEFS[t.col] && t.rec).map(t => ({ tid: t.tid || uid(), col: t.col, rec: sanitizeRecord(t.rec), deletedAt: t.deletedAt || nowStamp() })).slice(0, 2000) : [];
  st.history = Array.isArray(clean.history) ? clean.history.filter(h => h && typeof h === 'object').slice(0, 5000) : [];
  st.notif = { read: (clean.notif && clean.notif.read) || {}, snooze: (clean.notif && clean.notif.snooze) || {} };
  st.meta = Object.assign(st.meta, clean.meta || {});
  return st;
}

/* ---------- Persistance locale ---------- */
function loadState() {
  let raw = null;
  try { raw = localStorage.getItem(APP.key); } catch (e) { BOOT.storageOK = false; BOOT.storageErr = e.message; }
  if (raw) {
    try { S = sanitizeState(JSON.parse(raw)); }
    catch (e) { BOOT.corrupt = true; try { localStorage.setItem(APP.key + '.corrompu.' + Date.now(), raw); } catch (_) { } S = null; }
  }
  if (!S) { S = defaultState(); BOOT.firstRun = !BOOT.corrupt; }
  initSettingsDefaults();
}
function initSettingsDefaults() {
  const st = S.settings;
  if (!Array.isArray(st.dash)) st.dash = DASH_WIDGETS.map(w => ({ id: w.id, on: true }));
  for (const w of DASH_WIDGETS) if (!st.dash.find(d => d.id === w.id)) st.dash.push({ id: w.id, on: true });
  st.dash = st.dash.filter(d => DASH_WIDGETS.find(w => w.id === d.id));
  if (!Array.isArray(st.taskTemplates)) st.taskTemplates = clone(DEFAULT_TASK_TEMPLATES);
  if (!Array.isArray(st.checklists)) st.checklists = clone(DEFAULT_CHECKLISTS);
  if (!Array.isArray(st.docTemplates)) st.docTemplates = clone(DEFAULT_DOC_TEMPLATES);
  for (const k of Object.keys(DEFAULT_LISTS)) if (!Array.isArray(st.lists[k])) st.lists[k] = clone(DEFAULT_LISTS[k]);
}
let lastSaveOK = true;
function persistNow() {
  if (!S) return false;
  S.meta.lastSave = nowStamp();
  let json;
  try { json = JSON.stringify(S); localStorage.setItem(APP.key, json); lastSaveOK = true; BOOT.storageErr = null; }
  catch (e) {
    lastSaveOK = false; BOOT.storageErr = e.message;
    toast("Échec de l'enregistrement local (" + (e.name === 'QuotaExceededError' ? 'espace de stockage du navigateur saturé' : e.message) + '). Exportez une sauvegarde immédiatement.', 'err', 8000);
  }
  if (json && typeof FileSave !== 'undefined') FileSave.queue(json);
  if (typeof updateSaveIndicator === 'function') updateSaveIndicator();
  return lastSaveOK;
}
const persistSoon = debounce(persistNow, 300);
function storageSize() { try { const v = localStorage.getItem(APP.key); return v ? v.length * 2 : 0; } catch (e) { return 0; } }

/* ---------- Chiffrement des sauvegardes (Web Crypto : PBKDF2 + AES-GCM 256) ---------- */
const b64 = {
  enc(buf) { const b = new Uint8Array(buf); let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(s); },
  dec(str) { const s = atob(str); const b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b; },
};
const CryptoBox = {
  available() { return !!(window.crypto && window.crypto.subtle && typeof window.crypto.subtle.deriveKey === 'function'); },
  async key(pw, salt, iter) {
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  },
  async encrypt(text, pw) {
    if (!this.available()) throw new Error('Web Crypto indisponible dans ce navigateur.');
    const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12)), iter = 310000;
    const k = await this.key(pw, salt, iter);
    const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, new TextEncoder().encode(text));
    return JSON.stringify({ format: 'PILOTCOM-ENC', v: 1, alg: 'AES-GCM-256', kdf: 'PBKDF2-SHA256', iter, salt: b64.enc(salt), iv: b64.enc(iv), data: b64.enc(ct) });
  },
  async decrypt(obj, pw) {
    if (!this.available()) throw new Error('Web Crypto indisponible dans ce navigateur.');
    const iter = Math.min(Math.max(Number(obj.iter) || 310000, 10000), 5000000);
    const k = await this.key(pw, b64.dec(obj.salt), iter);
    try { const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64.dec(obj.iv) }, k, b64.dec(obj.data)); return new TextDecoder().decode(pt); }
    catch (e) { throw new Error('Mot de passe incorrect ou fichier altéré.'); }
  },
  async hash(text) { const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)); return b64.enc(h); },
};

/* ---------- Sauvegarde automatique dans un fichier (File System Access API, Chrome/Edge) ---------- */
const IDB = {
  open() { return new Promise((res, rej) => { const r = indexedDB.open('pilotcom', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); },
  async get(k) { const db = await this.open(); return new Promise((res, rej) => { const t = db.transaction('kv').objectStore('kv').get(k); t.onsuccess = () => res(t.result); t.onerror = () => rej(t.error); }); },
  async set(k, v) { const db = await this.open(); return new Promise((res, rej) => { const t = db.transaction('kv', 'readwrite'); t.objectStore('kv').put(v, k); t.oncomplete = () => res(); t.onerror = () => rej(t.error); }); },
  async del(k) { const db = await this.open(); return new Promise((res) => { const t = db.transaction('kv', 'readwrite'); t.objectStore('kv').delete(k); t.oncomplete = () => res(); t.onerror = () => res(); }); },
};
const FileSave = {
  supported: typeof window.showSaveFilePicker === 'function',
  handle: null, state: 'off', last: null, error: null, pw: null, pending: null, busy: false,
  async init() {
    if (!this.supported || !window.indexedDB) return;
    try { const h = await IDB.get('fileHandle'); if (h) { this.handle = h; const p = await h.queryPermission({ mode: 'readwrite' }); this.state = p === 'granted' ? 'on' : 'permission'; } } catch (e) { this.error = e.message; }
  },
  async choose() {
    const h = await window.showSaveFilePicker({ suggestedName: 'PILOTCOM-sauvegarde-auto.json', types: [{ description: "Sauvegarde PILOT'COM", accept: { 'application/json': ['.json'] } }] });
    this.handle = h; try { await IDB.set('fileHandle', h); } catch (e) { }
    this.state = 'on'; await this.write(JSON.stringify(S));
  },
  async reauth() { if (!this.handle) return; const p = await this.handle.requestPermission({ mode: 'readwrite' }); this.state = p === 'granted' ? 'on' : 'permission'; if (this.state === 'on') await this.write(JSON.stringify(S)); },
  async stop() { this.handle = null; this.state = 'off'; this.pw = null; try { await IDB.del('fileHandle'); } catch (e) { } },
  queue(json) { if (this.state !== 'on' || !this.handle) return; this.pending = json; this.flush(); },
  async flush() {
    if (this.busy || !this.pending) return; this.busy = true; const json = this.pending; this.pending = null;
    await this.write(json); this.busy = false; if (this.pending) this.flush();
  },
  async write(json) {
    try {
      const content = this.pw ? await CryptoBox.encrypt(json, this.pw) : json;
      const w = await this.handle.createWritable(); await w.write(content); await w.close();
      this.last = nowStamp(); this.error = null;
    } catch (e) { this.error = e.message; if (/permission/i.test(e.message)) this.state = 'permission'; }
    if (typeof updateSaveIndicator === 'function') updateSaveIndicator();
  },
};
