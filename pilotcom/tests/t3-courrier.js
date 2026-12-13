const { open, check, summary } = require('./harness');
(async () => {
  const f = process.argv[2];
  const { browser, page, errors } = await open(f);
  console.log('Étape 3 — courrier & messageries organiques');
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
  // Messages
  await page.click('[data-p=messages]'); await page.waitForSelector('[data-r=new]');
  check((await page.textContent('#content')).includes('Aucune connexion aux messageries'), 'mention : pas de connexion aux messageries');
  await page.click('[data-r=new]');
  await page.selectOption('.ov [data-k=service]', 'État-major'); await page.fill('.ov [data-k=objet]', 'Demande état des effectifs');
  await page.fill('.ov [data-k=actionRequise]', 'Fournir le tableau'); await page.click('.ov [data-save]'); await page.waitForFunction(() => !document.querySelector('.ov [data-save]') || document.querySelectorAll('.ov').length > 1 || document.querySelector('.ov .err, .ov .notice.err'), null, { timeout: 3000 }).catch(() => {}); await page.waitForTimeout(60);
  check(await page.evaluate(() => allAlerts().some(a => a.col === 'messages' && a.type === 'incomplete')), 'dossier incomplet détecté (action sans échéance)');
  await page.evaluate(() => { const m = DB.all('messages')[0]; DB.patch('messages', m.id, { dateReception: addDays(today(), -10) }); });
  await page.click('tbody tr [data-menu]'); await page.click('.menu button:has-text("Transmettre")');
  await page.selectOption('.ov [data-k=transmisA]', 'Bureau ressources humaines'); await page.fill('.ov [data-k=dateTransmission]', await page.evaluate(() => addDays(today(), -8)));
  await page.click('.ov [data-ok]'); await page.waitForTimeout(150);
  check(await page.evaluate(() => allAlerts().some(a => a.col === 'messages' && a.type === 'noreply')), 'message transmis sans réponse → alerte');
  await page.click('tbody tr [data-pa="0"]'); await page.waitForSelector('.ov [data-k=titre]');
  await page.click('.ov [data-save]'); await page.waitForFunction(() => !document.querySelector('.ov [data-save]') || document.querySelectorAll('.ov').length > 1 || document.querySelector('.ov .err, .ov .notice.err'), null, { timeout: 3000 }).catch(() => {}); await page.waitForTimeout(60);
  check(await page.evaluate(() => DB.all('tasks').some(t => t.linkCol === 'messages')), 'création de tâche depuis un message');
  await page.click('.tab[data-t=transmis]');
  check(await page.locator('table.t tbody tr').count() === 1, 'suivi des transmissions');
  check(errors.length === 0, 'aucune erreur JavaScript' + (errors.length ? ' : ' + errors.join(' | ') : ''));
  await browser.close(); summary();
})();
