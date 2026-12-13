const { open, check, summary } = require('./harness');
(async () => {
  const f = process.argv[2];
  const { browser, page, errors } = await open(f);
  const base = page.url().split('#')[0];
  console.log('Étape 6 — pool automobile');
  await page.goto(base + '#/pool/vehicules'); await page.waitForFunction(p => UI.page === p, 'pool'); await page.waitForSelector('[data-r=new]');
  await page.click('[data-r=new]');
  await page.fill('.ov [data-k=immat]', 'ab-123-cd'); await page.fill('.ov [data-k=modele]', 'Berline test');
  await page.fill('.ov [data-k=kmActuel]', '41500'); await page.fill('.ov [data-k=kmEntretien]', '42000');
  await page.fill('.ov [data-k=dateEntretien]', await page.evaluate(() => addDays(today(), 25)));
  await page.fill('.ov [data-k=dateCT]', await page.evaluate(() => addDays(today(), 40)));
  check(await page.locator('.ov .fsec').count() === 1, 'section « échéances techniques » dans la fiche');
  await page.click('.ov [data-save]');
  try { await page.waitForFunction(() => DB.all('vehicules').length > 0, null, { timeout: 3000 }); } catch (e) { console.log('DEBUG ov:', await page.evaluate(() => [...document.querySelectorAll('.ov')].map(o => o.innerText.slice(0, 300)).join(' || '))); }
  const V = await page.evaluate(() => DB.all('vehicules')[0]);
  check(V.immat === 'AB-123-CD', 'immatriculation normalisée (texte, majuscules)');
  check(await page.evaluate(() => DB.all('tasks').filter(t => t.linkCol === 'vehicules').length) === 2, 'échéances entretien + CT → 2 tâches générées');
  const ag = await page.evaluate(() => agendaItems(today(), addDays(today(), 60)).filter(i => i.col === 'vehicules').length);
  check(ag === 2, 'échéances véhicule dans l’agenda');
  check(await page.evaluate(() => allAlerts().some(a => a.col === 'vehicules' && a.title.startsWith('Entretien kilométrique'))), 'alerte entretien kilométrique (marge 1000 km)');
  // doublon immat
  check(await page.evaluate(() => validateRecord('vehicules', { immat: 'AB 123 CD', modele: 'x', statut: 'Disponible' }, true).errors.length) === 1, 'immatriculation en double refusée');
  // Réservations & conflit
  await page.evaluate(v => DB.insert('reservations', { vehicule: v, demandeur: 'Secrétariat SC', debutDate: addDays(today(), 1), debutHeure: '08:00', finDate: addDays(today(), 1), finHeure: '12:00', statut: 'Confirmée' }), V.id);
  await page.goto(base + '#/pool/reservations'); await page.waitForFunction(p => UI.page === p, 'pool'); await page.waitForSelector('[data-r=new]');
  await page.click('[data-r=new]'); await page.selectOption('.ov [data-k=vehicule]', V.id);
  await page.fill('.ov [data-k=demandeur]', 'Chef de section');
  await page.fill('.ov [data-k=debutDate]', await page.evaluate(() => addDays(today(), 1))); await page.fill('.ov [data-k=finDate]', await page.evaluate(() => addDays(today(), 1)));
  await page.fill('.ov [data-k=debutHeure]', '11:00'); await page.fill('.ov [data-k=finHeure]', '15:00');
  await page.click('.ov [data-save]'); await page.waitForFunction(() => !document.querySelector('.ov [data-save]') || document.querySelectorAll('.ov').length > 1 || document.querySelector('.ov .err, .ov .notice.err'), null, { timeout: 3000 }).catch(() => {}); await page.waitForTimeout(60);
  check((await page.textContent('.ov .errbox')).includes('Conflit de réservation'), 'conflit de réservation bloquant');
  await page.fill('.ov [data-k=debutHeure]', '13:00'); await page.click('.ov [data-save]'); await page.waitForFunction(() => !document.querySelector('.ov [data-save]') || document.querySelectorAll('.ov').length > 1 || document.querySelector('.ov .err, .ov .notice.err'), null, { timeout: 3000 }).catch(() => {}); await page.waitForTimeout(60);
  check(await page.evaluate(() => DB.all('reservations').length) === 2, 'réservation sans chevauchement acceptée');
  // Départ / restitution -> km véhicule
  const rid = await page.evaluate(() => DB.all('reservations')[0].id);
  await page.evaluate(id => { const r = DB.get('reservations', id); DB.update('reservations', Object.assign(clone(r), { statut: 'En cours', kmDepart: 41500 })); }, rid);
  await page.evaluate(id => { restitutionVehicule(DB.get('reservations', id)); }, rid);
  await page.fill('.ov [data-k=kmRetour]', '41400'); await page.click('.ov [data-ok]'); await page.waitForTimeout(150);
  check(await page.evaluate(id => DB.get('reservations', id).statut, rid) === 'En cours', 'km retour < km départ refusé');
  await page.evaluate(id => { restitutionVehicule(DB.get('reservations', id)); }, rid);
  await page.fill('.ov [data-k=kmRetour]', '42100'); await page.check('.ov [data-k=panne]'); await page.click('.ov [data-ok]'); await page.waitForTimeout(200);
  check(await page.evaluate(id => DB.get('reservations', id).statut, rid) === 'Restituée', 'restitution enregistrée');
  check(await page.evaluate(() => DB.all('vehicules')[0].kmActuel) === 42100, 'kilométrage véhicule mis à jour automatiquement');
  check(await page.evaluate(() => allAlerts().some(a => a.col === 'vehicules' && a.type === 'late')), 'entretien kilométrique dépassé → retard');
  // fiche panne ouverte
  await page.fill('.ov [data-k=description]', 'Voyant moteur'); await page.click('.ov [data-save]'); await page.waitForTimeout(200);
  check(await page.evaluate(() => DB.all('vehicules')[0].statut) === 'En réparation', 'panne → véhicule en réparation');
  check(await page.evaluate(() => allConflicts().some(c => c.title.includes('indisponible'))), 'réservation future sur véhicule indisponible signalée');
  // Clôture panne -> disponible ; entretien clos -> prochaine date
  await page.evaluate(() => { const s = DB.all('veh_suivi')[0]; DB.patch('veh_suivi', s.id, { statut: 'Clos' }); });
  check(await page.evaluate(() => DB.all('vehicules')[0].statut) === 'Disponible', 'réparation close → véhicule disponible');
  const vid = V.id;
  await page.evaluate(v => DB.insert('veh_suivi', { vehicule: v, type: 'Entretien', date: today(), km: 42150, description: 'Révision', statut: 'Clos', prochaineDate: addDays(today(), 365), prochainKm: 57000 }), vid);
  const v2 = await page.evaluate(() => DB.all('vehicules')[0]);
  check(v2.kmEntretien === 57000 && v2.dateEntretien === await page.evaluate(() => addDays(today(), 365)), 'entretien réalisé → échéances du véhicule reportées');
  check(await page.evaluate(() => DB.all('tasks').filter(t => t.linkCol === 'vehicules' && t.titre.includes('entretien') && t.statut === 'À faire')[0].echeance) === await page.evaluate(() => addDays(addDays(today(), 365), -14)), 'tâche d’entretien recalée sur la nouvelle échéance');
  // vues
  await page.click('.tab[data-t=recap]'); await page.waitForSelector('#poolrecap');
  check(await page.locator('#poolrecap tbody tr').count() === 1, 'tableau récapitulatif');
  await page.click('.tab[data-t=calendrier]'); await page.waitForTimeout(100);
  check(await page.locator('.month .ev').count() >= 1, 'calendrier des réservations');
  await page.click('[data-m="1"]'); await page.click('[data-m="0"]'); await page.waitForTimeout(80);
  check(await page.locator('.month').count() === 1, 'navigation du calendrier');
  await page.click('.tab[data-t=historique]'); await page.waitForTimeout(80);
  check(await page.locator('.hl').count() >= 5, 'historique administratif');
  check(errors.length === 0, 'aucune erreur JavaScript' + (errors.length ? ' : ' + errors.join(' | ') : ''));
  await browser.close(); summary();
})();
