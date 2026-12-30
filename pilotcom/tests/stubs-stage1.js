/* Bouchons temporaires de l'étape 1 (retirés dans la livraison finale) */
const DASH_WIDGETS = [{ id: 'today' }];
const DEFAULT_DOC_TEMPLATES = [];
function unreadNotifs() { return []; }
function quickBackup() { toast('stub'); }
function showLock() { }
function exportCSV(col, rows) { download('x.csv', 'a'); }
function importCSVDialog() { }
registerPage({ id: 'dashboard', label: 'Tableau de bord', icon: 'home', group: 'Pilotage', render(c) { c.innerHTML = pageHeader(this) + '<p>Étape 1</p>'; } });
