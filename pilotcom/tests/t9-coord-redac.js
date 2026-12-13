const { open, check, summary } = require('./harness');
(async () => {
  const f = process.argv[2];
  const { browser, page, errors } = await open(f);
  const base = page.url().split('#')[0];
  console.log('Étape 9a — coordination');
  await page.evaluate(() => { const t = today();
    DB.insert('tasks', { titre: 'Dossier A', responsable: 'Chef de section', priorite: 'Urgente', statut: 'En cours', echeance: addDays(t, -1) });
    DB.insert('tasks', { titre: 'Dossier B', responsable: 'Secrétariat SC', priorite: 'Normale', statut: 'En attente de validation', echeance: addDays(t, 3) });
    DB.insert('courriers', { sens: 'Départ', date: addDays(t, -2), objet: 'Demande de crédits', statut: 'En attente de réponse', reponseAttendue: true, destinataire: 'Bureau finances', dateLimite: addDays(t, 5) });
  });
  await page.goto(base + '#/coordination/charge'); await page.waitForFunction(p => UI.page === p, 'coordination'); await page.waitForSelector('#chargeT');
  check(await page.locator('#chargeT tbody tr').count() >= 2, 'répartition de la charge de travail');
  await page.click('#chargeT tr[data-resp="Chef de section"]'); await page.waitForSelector('[data-rf=responsable]');
  check(await page.locator('table.t tbody tr').count() === 1 && await page.inputValue('[data-rf=responsable]') === 'Chef de section', 'clic → tâches du responsable filtrées');
  await page.goto(base + '#/coordination/validations'); await page.waitForFunction(p => UI.page === p, 'coordination'); await page.waitForTimeout(100);
  check((await page.textContent('#content')).includes('Dossier B'), 'dossiers en attente de validation (tous modules)');
  // Réunion + CR + actions -> tâches
  await page.goto(base + '#/coordination/reunions'); await page.waitForFunction(p => UI.page === p, 'coordination'); await page.waitForSelector('[data-r=new]');
  await page.click('[data-r=new]'); await page.fill('.ov [data-k=titre]', 'Réunion de section'); await page.fill('.ov [data-k=date]', await page.evaluate(() => addDays(today(), -1)));
  await page.fill('.ov [data-k=heure]', '10:00'); await page.fill('.ov [data-k=heureFin]', '11:00'); await page.selectOption('.ov [data-k=statut]', 'Tenue — CR à rédiger');
  await page.fill('.ov [data-k=compteRendu]', 'Décision : renforcer l’accueil.');
  await page.fill('.ov [data-k=actionsCR]', 'Mettre à jour le tableau de service ; Secrétariat SC ; 20/12/2026\nCommander la signalétique ; Gestionnaire logistique ; 15/01/2027');
  await page.click('.ov [data-save]'); await page.waitForFunction(() => !document.querySelector('.ov [data-save]') || document.querySelectorAll('.ov').length > 1 || document.querySelector('.ov .err, .ov .notice.err'), null, { timeout: 3000 }).catch(() => {}); await page.waitForTimeout(60);
  await page.click('tbody tr [data-pa="0"]'); await page.waitForTimeout(150);
  const tk = await page.evaluate(() => DB.all('tasks').filter(t => t.linkCol === 'reunions').map(t => t.titre + '|' + t.responsable + '|' + t.echeance));
  check(tk.length === 2 && tk[0] === 'Mettre à jour le tableau de service|Secrétariat SC|2026-12-20', 'actions du CR → tâches (' + tk.join(' ; ') + ')');
  await page.click('tbody tr [data-pa="0"]'); await page.waitForTimeout(150);
  check(await page.evaluate(() => DB.all('tasks').filter(t => t.linkCol === 'reunions').length) === 2, 'pas de doublon de tâches');
  check(await page.evaluate(() => allAlerts().some(a => a.title.startsWith('Diffusion du compte rendu'))), 'échéance de diffusion du CR suivie');
  // décision -> tâche
  await page.evaluate(() => DB.insert('decisions', { objet: 'Réorganiser les archives', decideur: 'Chef de section', responsable: 'Secrétariat SC', echeance: addDays(today(), 30), statut: 'À mettre en œuvre' }));
  check(await page.evaluate(() => DB.all('tasks').some(t => t.linkCol === 'decisions')), 'décision → tâche de mise en œuvre');
  // demande sans réponse
  await page.evaluate(() => { const d = DB.insert('demandes', { service: 'État-major', objet: 'Besoin salle', statut: 'En attente de réponse', echeance: addDays(today(), 2) }); d.updatedAt = addDays(today(), -9) + 'T08:00:00Z'; touch(); });
  check(await page.evaluate(() => allAlerts().some(a => a.col === 'demandes' && a.type === 'noreply')), 'demande de service sans réponse → alerte');
  // consigne échue
  await page.evaluate(() => DB.insert('consignes', { objet: 'Fermeture portail 19h', statut: 'Active', validite: addDays(today(), -2), date: addDays(today(), -20) }));
  check(await page.evaluate(() => allAlerts().some(a => a.col === 'consignes' && a.type === 'incoherence')), 'consigne échue signalée');
  // passation
  await page.goto(base + '#/coordination/passation'); await page.waitForFunction(p => UI.page === p, 'coordination'); await page.waitForSelector('[data-gen]');
  await page.click('[data-gen]'); await page.waitForSelector('[data-area]');
  const txt = await page.inputValue('[data-area]');
  check(txt.includes('PASSATION DE CONSIGNES') && txt.includes('Dossier A') && txt.includes('Demande de crédits') && txt.includes('Fermeture portail'), 'passation : urgences, dossiers ouverts, attentes, consignes');
  check(!txt.includes('{{'), 'toutes les variables résolues');
  await page.click('[data-consigne]'); await page.waitForTimeout(100);
  check(await page.evaluate(() => DB.all('consignes').some(c => c.type === 'Passation (absence)')), 'passation enregistrée comme consigne');
  console.log('Étape 9b — rédaction');
  // courrier -> modèle relance prérempli
  const cid = await page.evaluate(() => DB.all('courriers')[0].id);
  await page.evaluate(id => openDocFor('courriers', DB.get('courriers', id), 'relance'), cid); await page.waitForSelector('[data-area]');
  const rel = await page.inputValue('[data-area]');
  check(rel.includes('RELANCE — Demande de crédits') && rel.includes('au plus tard le'), 'message de relance prérempli depuis le courrier');
  // Fiche d'intervention vide de source => à compléter
  await page.selectOption('[data-s=tplKey]', 'note'); await page.waitForTimeout(100);
  check((await page.inputValue('[data-area]')).includes('NOTE DE SERVICE'), 'changement de modèle');
  check((await page.textContent('#content')).includes('mention(s) « À COMPLÉTER »'), 'décompte des mentions à compléter');
  await page.selectOption('[data-s=tplKey]', 'bilan'); await page.waitForTimeout(100);
  await page.click('[data-per=m]'); await page.waitForTimeout(100);
  check((await page.inputValue('[data-area]')).includes('Tâches créées'), 'bilan d’activité avec statistiques');
  check((await page.textContent('#content')).includes('aucun document n\'est validé ni signé'), 'mention : projet non signé');
  await page.fill('[data-area]', 'Texte modifié manuellement');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-txt]')]);
  check(require('fs').readFileSync(await dl.path(), 'utf8') === 'Texte modifié manuellement', 'modification puis export .txt');
  // Modèles : création
  await page.click('.tab[data-t=modeles]'); await page.click('[data-new]');
  await page.fill('.ov [data-n]', 'Mon modèle'); await page.selectOption('.ov [data-src]', 'vehicules'); await page.fill('.ov [data-b]', 'Véhicule {{fiche.immat}} — {{inconnu}}');
  await page.click('.ov [data-ok]'); await page.waitForTimeout(100);
  await page.evaluate(() => DB.insert('vehicules', { immat: 'ZZ-999-ZZ', modele: 'Test', statut: 'Disponible' }));
  await page.click('[data-use] >> nth=-1'); await page.waitForSelector('[data-s=id]');
  await page.selectOption('[data-s=id]', await page.evaluate(() => DB.all('vehicules')[0].id)); await page.waitForFunction(() => (document.querySelector('[data-area]') || {}).value?.includes('ZZ-999-ZZ'), null, { timeout: 3000 }).catch(() => {});
  check(await page.inputValue('[data-area]') === 'Véhicule ZZ-999-ZZ — [À COMPLÉTER : inconnu]', 'modèle personnalisé + données de fiche');
  check(errors.length === 0, 'aucune erreur JavaScript' + (errors.length ? ' : ' + errors.join(' | ') : ''));
  await browser.close(); summary();
})();
