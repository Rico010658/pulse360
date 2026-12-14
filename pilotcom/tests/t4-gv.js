const { open, check, summary } = require('./harness');
(async () => {
  const f = process.argv[2];
  const { browser, page, errors } = await open(f);
  console.log('Étape 4 — espaces verts');
  await page.goto(page.url().split('#')[0] + '#/espaces-verts/agents'); await page.waitForSelector('[data-r=new]');
  check((await page.textContent('#content')).length > 0, 'module accessible');
  await page.click('[data-r=new]');
  check((await page.textContent('.ov')).includes('informations professionnelles'), 'rappel : informations professionnelles uniquement');
  await page.fill('.ov [data-k=matricule]', 'EV-01'); await page.fill('.ov [data-k=nom]', 'Agent'); await page.fill('.ov [data-k=prenom]', 'A'); await page.click('.ov [data-save]'); await page.waitForTimeout(120);
  await page.click('[data-r=new]'); await page.fill('.ov [data-k=matricule]', 'EV-01'); await page.fill('.ov [data-k=nom]', 'Doublon'); await page.fill('.ov [data-k=prenom]', 'B'); await page.click('.ov [data-save]'); await page.waitForTimeout(120);
  check(await page.locator('.ov .errbox').count() === 1, 'identifiant interne unique'); await page.fill('.ov [data-k=matricule]', 'EV-02'); await page.click('.ov [data-save]'); await page.waitForTimeout(120);
  const [a1, a2] = await page.evaluate(() => DB.all('gv_agents').map(a => a.id));
  // Absence + intervention en conflit
  await page.evaluate(([a1]) => { const t = today(); DB.insert('gv_absences', { agent: a1, type: 'Formation', debut: addDays(t, 1), fin: addDays(t, 2) }); }, [a1]);
  const ovl = await page.evaluate(([a1]) => validateRecord('gv_absences', { agent: a1, type: 'Congé annuel', debut: addDays(today(), 2), fin: addDays(today(), 4) }, true).errors.length, [a1]);
  check(ovl === 1, 'chevauchement d’absences refusé');
  await page.evaluate(([a1]) => DB.insert('gv_interventions', { date: addDays(today(), 1), agent: a1, nature: 'Tonte', zone: 'Parc nord', statut: 'Planifiée', duree: 3 }), [a1]);
  check(await page.evaluate(() => allConflicts().some(c => c.col === 'gv_interventions')), 'conflit : intervention pendant une absence');
  // Modèle récurrent → agenda + génération
  await page.evaluate(([a2]) => DB.insert('gv_modeles', { titre: 'Tonte hebdo cour', nature: 'Tonte', zone: "Cour d'honneur", agent: a2, recurrence: 'hebdomadaire', debut: today(), actif: true, heure: '08:00', duree: 2 }), [a2]);
  check(await page.evaluate(() => agendaItems(today(), addDays(today(), 30)).filter(i => i.col === 'gv_modeles').length) >= 4, 'modèle récurrent visible dans l’agenda');
  await page.goto(page.url().split('#')[0] + '#/espaces-verts/planning'); await page.waitForSelector('[data-gen]');
  await page.evaluate(() => { UI.gvw = startOfWeek(addDays(today(), 1)); rerender(); }); await page.waitForTimeout(100);   // semaine contenant J+1 (indépendant du jour d'exécution)
  check(await page.locator('#gvpg .chip').count() >= 2, 'planning hebdomadaire agents × jours');
  check(await page.locator('#gvpg .chip:has-text("Absent")').count() >= 1, 'absence visible dans le planning');
  await page.click('[data-gen]'); await page.waitForTimeout(200);
  const gen = await page.evaluate(() => DB.all('gv_interventions').filter(i => i.modele).length);
  check(gen >= 4, 'génération des interventions depuis le modèle (' + gen + ')');
  await page.click('[data-gen]'); await page.waitForTimeout(200);
  check(await page.evaluate(() => DB.all('gv_interventions').filter(i => i.modele).length) === gen, 'pas de doublon à la régénération');
  check(await page.evaluate(() => agendaItems(today(), addDays(today(), 30)).filter(i => i.col === 'gv_modeles').length) === 0, 'occurrences générées non dupliquées dans l’agenda');
  // Clic case vide -> nouvelle intervention préremplie
  await page.click('#gvpg td.slot >> nth=13'); await page.waitForSelector('.ov [data-k=nature]');
  check(await page.inputValue('.ov [data-k=agent]') !== '', 'création depuis le planning préremplie (agent, date)');
  await page.click('.ov [data-c]');
  // Réalisation avec anomalie → registre anomalie + tâche si élevée
  const iid = await page.evaluate(() => DB.all('gv_interventions').find(i => !i.modele).id);
  await page.evaluate(id => { const r = DB.get('gv_interventions', id); DB.update('gv_interventions', Object.assign(clone(r), { statut: 'Réalisée', travauxRealises: 'Tonte effectuée', anomalie: 'Arroseur cassé' })); }, iid);
  check(await page.evaluate(() => DB.all('gv_anomalies').length) === 1, 'anomalie reportée automatiquement');
  await page.evaluate(() => { const a = DB.all('gv_anomalies')[0]; DB.patch('gv_anomalies', a.id, { gravite: 'Élevée' }); });
  check(await page.evaluate(() => DB.all('tasks').some(t => t.linkCol === 'gv_anomalies' && t.priorite === 'Haute')), 'anomalie élevée → tâche générée');
  await page.evaluate(() => { const a = DB.all('gv_anomalies')[0]; DB.patch('gv_anomalies', a.id, { statut: 'Résolue' }); });
  check(await page.evaluate(() => DB.all('tasks').filter(t => t.linkCol === 'gv_anomalies').every(t => t.statut === 'Terminée')), 'anomalie résolue → tâche clôturée automatiquement');
  // Entretien → tâche préparation + agenda
  await page.evaluate(([a1]) => DB.insert('gv_entretiens', { agent: a1, type: 'Entretien annuel', datePrevue: addDays(today(), 10), statut: 'Programmé', heure: '14:00' }), [a1]);
  check(await page.evaluate(() => DB.all('tasks').some(t => t.linkCol === 'gv_entretiens')), 'entretien → tâche de préparation');
  // Bilan
  await page.goto(page.url().split('#')[0] + '#/espaces-verts/bilan'); await page.waitForSelector('[data-txt]');
  const txt = await page.inputValue('[data-txt]');
  check(txt.includes("BILAN D'ACTIVITÉ") && txt.includes('Interventions réalisées : 1'), 'bilan d’activité généré');
  // tous les onglets
  for (const t of ['interventions', 'absences', 'entretiens', 'anomalies', 'equipements', 'fournitures', 'modeles']) { await page.click(`.tab[data-t=${t}]`); await page.waitForTimeout(60); }
  check(await page.locator('table.t tbody tr').count() >= 1, 'onglets du module fonctionnels');
  check(errors.length === 0, 'aucune erreur JavaScript' + (errors.length ? ' : ' + errors.join(' | ') : ''));
  await browser.close(); summary();
})();
