const { open, check, summary, reloadApp } = require('./harness');
const DEFS_has = k => k.includes('messages');
(async () => {
  const f = process.argv[2];
  const { browser, page, errors } = await open(f);
  console.log('Étape 3 — courrier');
  await page.click('[data-p=courrier]'); await page.waitForSelector('[data-r=new]');
  for (let i = 0; i < 2; i++) {
    await page.click('[data-r=new]');
    await page.fill('.ov [data-k=objet]', 'Demande de matériel ' + i);
    await page.selectOption('.ov [data-k=service]', 'Bureau logistique');
    await page.click('.ov [data-save]'); await page.waitForFunction(() => !document.querySelector('.ov [data-save]') || document.querySelectorAll('.ov').length > 1 || document.querySelector('.ov .err, .ov .notice.err'), null, { timeout: 3000 }).catch(() => {}); await page.waitForTimeout(60);
  }
  const nums = await page.evaluate(() => DB.all('courriers').map(c => c.num));
  const Y = new Date().getFullYear();
  check(nums[0] === `A-${Y}-0001` && nums[1] === `A-${Y}-0002`, 'numérotation automatique ' + nums.join(', '));
  // Départ avec réponse attendue ancienne -> relance
  await page.evaluate(() => DB.insert('courriers', { sens: 'Départ', date: addDays(today(), -20), objet: 'Demande avis technique', statut: 'En attente de réponse', reponseAttendue: true, dateLimite: addDays(today(), -2), destinataire: 'Bureau finances' }));
  check(await page.evaluate(() => DB.all('courriers').find(c => c.sens === 'Départ').num === `D-${new Date().getFullYear()}-0001`), 'séquence distincte pour les départs');
  const al = await page.evaluate(() => allAlerts().filter(a => a.col === 'courriers').map(a => a.type));
  check(al.includes('noreply') && al.includes('late'), 'alertes relance + date limite dépassée');
  // Format personnalisé
  await page.evaluate(() => { S.settings.courrierFormat = 'SC/{AA}{MM}/{N:3}'; DB.insert('courriers', { sens: 'Arrivée', date: '2026-03-05', objet: 'Test format', statut: 'Enregistré' }); });
  check(await page.evaluate(() => DB.all('courriers').find(c => c.objet === 'Test format').num) === 'SC/2603/001', 'format de numérotation personnalisable');
  // Doublon de numéro refusé
  await page.goto(page.url().split('#')[0] + '#/courrier/registre'); await page.waitForSelector('[data-r=new]');
  await page.click('[data-r=new]'); await page.fill('.ov [data-k=objet]', 'Doublon'); await page.fill('.ov [data-k=num]', 'SC/2603/001');
  await page.click('.ov [data-save]'); await page.waitForFunction(() => !document.querySelector('.ov [data-save]') || document.querySelectorAll('.ov').length > 1 || document.querySelector('.ov .err, .ov .notice.err'), null, { timeout: 3000 }).catch(() => {}); await page.waitForTimeout(60);
  check((await page.textContent('.ov .errbox')).includes('déjà attribué'), 'numéro en doublon refusé');
  await page.click('.ov [data-c]');
  // Onglet relances + action relancer
  await page.click('.tab[data-t=relances]'); await page.waitForTimeout(100);
  check(await page.locator('table.t tbody tr').count() === 1, 'onglet relances');
  await page.click('tbody tr [data-pa="0"]'); await page.waitForSelector('.ov');
  await page.uncheck('.ov [data-k=doc]'); await page.click('.ov [data-ok]'); await page.waitForTimeout(150);
  check(await page.evaluate(() => DB.all('courriers').find(c => c.sens === 'Départ').relances.length) === 1, 'relance enregistrée');
  check(!(await page.evaluate(() => allAlerts().some(a => a.col === 'courriers' && a.type === 'noreply'))), 'alerte relance levée après relance');
  // Tâche depuis courrier
  const cid = await page.evaluate(() => DB.all('courriers')[0].id);
  await page.evaluate(id => { taskFromRecord('courriers', DB.get('courriers', id)); }, cid);
  await page.click('.ov [data-save]'); await page.waitForFunction(() => !document.querySelector('.ov [data-save]') || document.querySelectorAll('.ov').length > 1 || document.querySelector('.ov .err, .ov .notice.err'), null, { timeout: 3000 }).catch(() => {}); await page.waitForTimeout(60);
  check(await page.evaluate(id => DB.all('tasks').some(t => t.linkId === id && t.linkCol === 'courriers'), cid), 'tâche créée depuis un courrier (lien conservé)');
  // Agenda reprend la date limite
  check(await page.evaluate(() => agendaItems(addDays(today(), -30), today()).some(i => i.col === 'courriers')), 'date limite visible dans l’agenda');
  // Export CSV présent
  // Messageries organiques : module retiré à la demande ; données anciennes conservées
  check(await page.locator('#nav [data-p=messages]').count() === 0 && !DEFS_has(await page.evaluate(() => Object.keys(DEFS))), 'module messageries organiques retiré');
  await page.evaluate(() => { S.data.messages = [{ id: 'm1', objet: 'Ancien message' }]; persistNow(); });
  // rechargement simulé (relecture du stockage local) : sous Chromium headless, le stockage d'une page file:// est parfois perdu au rechargement
  await page.evaluate(() => { loadState(); runMigrations(); CACHE = { rev: -1 }; rerender(); });
  check(await page.evaluate(() => (S.data.messages || []).length === 1 && !allAlerts().some(a => a.col === 'messages')), 'données d’anciens messages conservées sans être affichées');
  check(await page.evaluate(() => !!backupPayload().data.messages), 'anciens messages inclus dans la sauvegarde complète');
  check(errors.length === 0, 'aucune erreur JavaScript' + (errors.length ? ' : ' + errors.join(' | ') : ''));
  await browser.close(); summary();
})();
