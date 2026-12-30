const { open, check, summary } = require('./harness');
(async () => {
  const f = process.argv[2];
  const { browser, page, errors } = await open(f);
  console.log('Étape 2 — agenda, alertes, notifications, tableau de bord');
  const T = await page.evaluate(() => today());
  // Données : tâche en retard, réunion, échéance admin, événement récurrent avec rappel
  await page.evaluate(() => {
    const t = today();
    DB.insert('tasks', { titre: 'Tâche en retard', statut: 'À faire', priorite: 'Haute', echeance: addDays(t, -3), responsable: 'Chef de section' });
    DB.insert('tasks', { titre: 'Tâche du jour', statut: 'En cours', priorite: 'Normale', echeance: t, responsable: 'Secrétariat SC' });
    DB.insert('tasks', { titre: 'Tâche validation', statut: 'En attente de validation', priorite: 'Normale', echeance: addDays(t, 20) });
    DB.insert('events', { titre: 'Réunion A', type: 'Réunion', date: addDays(t, 2), heureDebut: '10:00', heureFin: '11:30' });
    DB.insert('events', { titre: 'Point hebdo', type: 'Réunion', date: t, heureDebut: '09:00', heureFin: '09:30', recurrence: 'hebdomadaire', rappel: 1 });
    DB.insert('events', { titre: 'Remise rapport annuel', type: 'Échéance administrative', date: addDays(t, 4) });
  });
  // Conflit via formulaire
  await page.click('[data-p=agenda]'); await page.waitForSelector('#calBody');
  check(await page.locator('.month .ev').count() >= 5, 'vue mensuelle : échéances des tâches + événements agrégés');
  await page.click('[data-new]');
  await page.fill('.ov [data-k=titre]', 'Rendez-vous conflictuel');
  await page.fill('.ov [data-k=date]', await page.evaluate(() => addDays(today(), 2)));
  await page.fill('.ov [data-k=heureDebut]', '11:00'); await page.fill('.ov [data-k=heureFin]', '12:00');
  await page.click('.ov [data-save]'); await page.waitForTimeout(250);
  const warn = await page.textContent('.ov:last-child .mbody');
  check(warn.includes('Conflit de planning') && warn.includes('Réunion A'), 'avertissement de conflit affiché avant enregistrement');
  await page.click('.ov:last-child [data-ok]'); await page.waitForTimeout(250);
  check(await page.locator('.ov').count() === 0, 'avertissement de conflit puis enregistrement confirmé');
  check(await page.evaluate(() => allConflicts().length) >= 1, 'conflit de planning détecté par le moteur');
  check(await page.locator('.conf').count() === 1, 'bandeau de conflits dans l’agenda');
  for (const v of ['day', 'week', 'year', 'month']) { await page.click(`[data-view=${v}]`); await page.waitForTimeout(80); }
  await page.click('[data-view=week]');
  check(await page.locator('.wd').count() === 7, 'vue hebdomadaire');
  await page.click('[data-view=year]');
  check(await page.locator('.ym').count() === 12, 'vue annuelle');
  await page.click('[data-view=month]'); await page.click('[data-nav="1"]'); await page.waitForTimeout(80);
  check(await page.locator('.ev.virtual').count() >= 3, 'occurrences récurrentes projetées le mois suivant');
  await page.click('[data-nav="0"]');
  // filtre source
  const before = await page.locator('.month .ev').count();
  await page.uncheck('[data-src=task]'); await page.waitForTimeout(80);
  check(await page.locator('.month .ev').count() < before, 'filtre par origine');
  await page.check('[data-src=task]');
  // ICS
  await page.click('[data-ics]');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('.ov [data-ok]')]);
  const ics = require('fs').readFileSync(await dl.path(), 'utf8');
  check(ics.startsWith('BEGIN:VCALENDAR') && ics.includes('BEGIN:VEVENT') && ics.includes('SUMMARY:Réunion : Réunion A') && ics.includes('\r\n'), 'export ICS valide (' + (ics.match(/BEGIN:VEVENT/g) || []).length + ' événements)');
  // Alertes
  const types = await page.evaluate(() => allAlerts().map(a => a.type));
  check(types.includes('late'), 'alerte retard'); check(types.includes('soon'), 'alerte échéance proche');
  check(types.includes('validation'), 'alerte validation attendue'); check(types.includes('reminder'), 'rappel d’événement');
  check(types.includes('conflict'), 'alerte conflit'); check(types.includes('backup'), 'rappel de sauvegarde');
  // Notifications
  const bell = +(await page.textContent('#bellCnt'));
  check(bell > 0, 'compteur de notifications non lues (' + bell + ')');
  await page.click('#btnBell'); await page.waitForSelector('#nlist');
  await page.click('#nlist .li >> nth=0 >> [data-read]'); await page.waitForTimeout(100);
  check(+(await page.textContent('#bellCnt')) === bell - 1, 'marquer comme lue');
  await page.click('#nlist .li >> nth=0 >> [data-snz]'); await page.click('.menu button >> nth=0'); await page.waitForTimeout(100);
  check(+(await page.textContent('#bellCnt')) === bell - 2, 'reporter une notification');
  await page.click('[data-view=snoozed]');
  check(await page.locator('#nlist .li').count() === 1, 'vue des notifications reportées');
  // Tableau de bord
  await page.click('[data-p=dashboard]'); await page.waitForSelector('#dash');
  const cards = await page.locator('#dash > .card').count();
  check(cards === 11, 'tableau de bord : 11 rubriques (' + cards + ')');
  check((await page.textContent('#dash')).includes('Tâche du jour'), 'rubrique tâches du jour');
  check((await page.textContent('#dash')).includes('Tâche en retard'), 'rubrique en retard');
  check((await page.textContent('#dash')).includes('Tâche validation'), 'rubrique validations');
  // Personnalisation
  await page.click('[data-custom]'); await page.uncheck('.ov [data-on="0"]'); await page.click('.ov [data-dn="1"]'); await page.click('.ov [data-ok]'); await page.waitForTimeout(100);
  check(await page.locator('#dash > .card').count() === 10, 'masquer une rubrique');
  check((await page.textContent('#dash > .card >> nth=0')).includes('Raccourcis'), 'réordonner les rubriques');
  // Clic sur élément -> ouvre fiche
  await page.click('#dash .li[data-col=tasks] >> nth=0'); await page.waitForSelector('.ov');
  check(await page.locator('.ov [data-k=titre]').count() === 1, 'ouverture de fiche depuis le tableau de bord');
  await page.keyboard.press('Escape');
  await page.screenshot({ path: process.argv[3] || '/tmp/dash.png' });
  check(errors.length === 0, 'aucune erreur JavaScript' + (errors.length ? ' : ' + errors.join(' | ') : ''));
  await browser.close(); summary();
})();
