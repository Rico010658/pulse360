/* ==========================================================================
   Module 99 : démarrage de l'application.
   ========================================================================== */
function boot() {
  loadState();
  if (typeof runMigrations === 'function') runMigrations();
  buildShell();
  initKeys();
  if (typeof initTooltips === 'function') initTooltips();
  window.addEventListener('hashchange', render);
  window.addEventListener('beforeunload', () => persistNow());
  document.addEventListener('visibilitychange', () => { if (document.hidden) persistNow(); });
  if (typeof FileSave !== 'undefined') FileSave.init().then(updateSaveIndicator);
  if (typeof afterBoot === 'function') afterBoot();
  render();
  if (!BOOT.storageOK) toast("Le stockage local du navigateur est indisponible : les données ne seront pas conservées à la fermeture. Utilisez l'export de sauvegarde.", 'err', 10000);
  if (BOOT.corrupt) toast('Les données locales étaient illisibles : une copie a été conservée et une base vierge a été ouverte. Restaurez votre dernière sauvegarde.', 'err', 12000);
  // Rafraîchissement périodique (changement de date, alertes) tant que le logiciel est ouvert.
  setInterval(() => { if (CACHE.day !== today()) { CACHE = { rev: -1 }; rerender(); } else refreshChrome(); }, 60000);
}
window.addEventListener('error', e => { try { toast('Erreur inattendue : ' + e.message, 'err', 6000); } catch (_) { } });
document.addEventListener('DOMContentLoaded', boot);
