// Outil de test : ouvre PILOTCOM dans Chromium, collecte les erreurs JS.
const { chromium } = require('playwright');
const path = require('path');
async function open(file, { fresh = true, ctx, welcome = false } = {}) {
  const browser = ctx ? null : await chromium.launch();
  const context = ctx || await browser.newContext({ acceptDownloads: true, viewport: { width: 1440, height: 900 } });
  if (!welcome && !ctx) await context.addInitScript(() => { try { localStorage.setItem('pilotcom.data.v1.welcome', '1'); } catch (e) { } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('dialog', d => d.accept());
  await page.goto('file://' + path.resolve(file));
  await page.waitForSelector('#nav');
  await page.waitForFunction(() => typeof S !== 'undefined' && S && document.querySelector('#nav [data-p]'));   // #nav est statique : attendre la fin du démarrage
  return { browser, context, page, errors };
}
let fails = 0, passes = 0;
function check(cond, label) { if (cond) { passes++; console.log('  ✔ ' + label); } else { fails++; console.log('  ✘ ' + label); } }
function summary() { console.log(`\nRésultat : ${passes} réussis, ${fails} échecs`); process.exitCode = fails ? 1 : 0; }
/** Recharge la page après avoir laissé au navigateur le temps de valider l'écriture du stockage local, puis attend la fin du démarrage. */
async function reloadApp(page) {
  await page.waitForTimeout(500);
  await page.reload();
  await page.waitForFunction(() => typeof S !== 'undefined' && S && document.querySelector('#nav [data-p]'));
}
module.exports = { open, check, summary, reloadApp };
