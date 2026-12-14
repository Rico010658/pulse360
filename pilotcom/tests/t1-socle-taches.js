const { open, check, summary } = require('./harness');
(async () => {
  const f = process.argv[2];
  const { browser, context, page, errors } = await open(f);
  console.log('Étape 1 — socle & tâches');
  check(await page.locator('#nav .nav-i').count() >= 2, 'menu latéral rendu');
  await page.click('[data-p=taches]');
  await page.waitForSelector('[data-new]');
  check(await page.textContent('#topTitle') === 'Tâches', 'navigation sans rechargement vers Tâches');
  // Création : validation obligatoire
  await page.click('[data-new]');
  await page.click('[data-save]');
  check(await page.locator('.fld.err').count() >= 1, 'champ obligatoire signalé');
  await page.fill('[data-k=titre]', 'Préparer note <script>alert(1)</script>');
  await page.fill('[data-k=echeance]', '2026-12-10');
  await page.fill('[data-k=debut]', '2026-12-12');
  await page.click('[data-save]');
  check(await page.locator('.fld.err').count() >= 1, 'incohérence début/échéance refusée');
  await page.fill('[data-k=debut]', '2026-12-01');
  await page.selectOption('[data-k=responsable]', 'Chef de section');
  await page.fill('[data-cladd]', 'Étape A'); await page.keyboard.press('Enter');
  await page.fill('[data-cladd] >> nth=0', 'Étape B'); await page.keyboard.press('Enter');
  await page.selectOption('[data-k=recurrence]', 'hebdomadaire');
  await page.click('[data-save]');
  await page.waitForTimeout(200);
  check(await page.locator('table.t tbody tr').count() === 1, 'tâche créée et listée');
  check(await page.locator('table.t script').count() === 0 && (await page.textContent('table.t')).includes('<script>'), 'injection HTML neutralisée (texte affiché, non exécuté)');
  check(await page.locator('tr.r-late').count() === 1, 'tâche en retard surlignée en rouge');
  // Clôture -> récurrence
  await page.click('tr [data-pa="0"]');
  await page.waitForTimeout(200);
  await page.check('[data-r=arch]').catch(()=>{});
  const n = await page.evaluate(() => DB.all('tasks').length);
  check(n === 2, 'clôture d’une tâche récurrente → occurrence suivante créée');
  const nxt = await page.evaluate(() => DB.all('tasks').find(t => t.statut === 'À faire')?.echeance);
  check(nxt === '2026-12-17', 'prochaine échéance = +7 jours (' + nxt + ')');
  // Reporter & déléguer via menu
  const id = await page.evaluate(() => DB.all('tasks').find(t => t.statut === 'À faire').id);
  await page.evaluate(id => { postponeTask(DB.get("tasks", id)); }, id);
  await page.fill('.ov [data-k=echeance]', '2026-12-31'); await page.fill('.ov [data-k=motif]', 'Attente pièces');
  await page.click('.ov [data-ok]'); await page.waitForTimeout(150);
  check(await page.evaluate(id => DB.get('tasks', id).echeance, id) === '2026-12-31', 'report de la tâche');
  await page.evaluate(id => { delegateTask(DB.get("tasks", id)); }, id);
  await page.selectOption('.ov [data-k=responsable]', 'Secrétariat SC'); await page.click('.ov [data-ok]'); await page.waitForTimeout(150);
  check(await page.evaluate(id => DB.get('tasks', id).responsable, id) === 'Secrétariat SC', 'délégation de la tâche');
  check(await page.evaluate(id => DB.get('tasks', id).commentaires.length, id) === 2, 'commentaires de traçabilité ajoutés');
  // Duplication
  await page.evaluate(id => { duplicateRec("tasks", DB.get("tasks", id)); }, id);
  await page.click('.ov [data-save]'); await page.waitForFunction(() => !document.querySelector('.ov [data-save]') || document.querySelectorAll('.ov').length > 1 || document.querySelector('.ov .err, .ov .notice.err'), null, { timeout: 3000 }).catch(() => {}); await page.waitForTimeout(60);
  check(await page.evaluate(() => DB.all('tasks').length) === 3, 'duplication');
  // Historique
  check(await page.evaluate(id => S.history.filter(h => h.id === id).length, id) >= 3, 'historique des modifications alimenté');
  // Vues
  for (const v of ['kanban', 'calendrier', 'chrono', 'liste']) { await page.click(`[data-v=${v}]`); await page.waitForTimeout(100); }
  await page.click('[data-v=kanban]');
  check(await page.locator('.kc').count() >= 2, 'vue Kanban');
  // DnD kanban -> En cours
  const card = page.locator('.kc').first(); const target = page.locator('.kcol[data-st="En cours"]');
  await card.dragTo(target); await page.waitForTimeout(200);
  check(await page.evaluate(() => DB.all('tasks').some(t => t.statut === 'En cours')), 'glisser-déposer Kanban change le statut');
  await page.click('[data-v=calendrier]');
  check(await page.locator('.month .ev').count() >= 1, 'vue calendrier');
  await page.click('[data-v=chrono]');
  check(await page.locator('.tl-bar').count() >= 1, 'vue chronologie');
  // Suppression -> corbeille
  await page.evaluate(() => { const t = DB.all('tasks')[0]; DB.remove('tasks', t.id); });
  check(await page.evaluate(() => S.trash.length === 1), 'suppression vers corbeille');
  await page.evaluate(() => DB.restore(S.trash[0].tid));
  check(await page.evaluate(() => DB.all('tasks').length === 3), 'restauration depuis corbeille');
  // Persistance après fermeture/réouverture
  await page.evaluate(() => persistNow());
  await page.close();
  const p2 = await context.newPage(); const err2 = [];
  p2.on('pageerror', e => err2.push(e.message));
  await p2.goto('file://' + require('path').resolve(f)); await p2.waitForSelector('#nav');
  check(await p2.evaluate(() => DB.all('tasks').length) === 3, 'données conservées après fermeture / réouverture');
  // Thème
  await p2.click('#btnTheme');
  check(await p2.evaluate(() => document.documentElement.dataset.theme) === 'dark', 'mode sombre');
  // Recherche globale
  await p2.fill('#gq', 'preparer note'); await p2.waitForTimeout(300);
  check(await p2.locator('#gres .gr-i').count() >= 1, 'recherche globale (sans accents)');
  check(errors.length === 0 && err2.length === 0, 'aucune erreur JavaScript' + (errors.concat(err2).length ? ' : ' + errors.concat(err2).join(' | ') : ''));
  await browser.close(); summary();
})();
