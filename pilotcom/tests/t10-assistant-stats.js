const { open, check, summary } = require('./harness');
(async () => {
  const f = process.argv[2];
  const { browser, page, errors } = await open(f);
  const base = page.url().split('#')[0];
  console.log('Étape 10a — assistant');
  await page.evaluate(() => { const t = today();
    DB.insert('tasks', { titre: 'Retard urgent', responsable: 'Chef de section', priorite: 'Urgente', statut: 'En cours', echeance: addDays(t, -5) });
    DB.insert('tasks', { titre: 'Retard faible', responsable: 'Secrétariat SC', priorite: 'Basse', statut: 'À faire', echeance: addDays(t, -1) });
    DB.insert('tasks', { titre: 'Bientôt', responsable: 'Secrétariat SC', priorite: 'Normale', statut: 'À faire', echeance: addDays(t, 3) });
    const x = DB.insert('tasks', { titre: 'Faite', responsable: 'Chef de section', priorite: 'Normale', statut: 'Terminée', echeance: addDays(t, -2) });
    DB.insert('courriers', { sens: 'Arrivée', date: addDays(t, -3), objet: 'Note EM', statut: 'Enregistré', expediteur: 'EM' });
    DB.insert('demandes', { service: 'EM', objet: 'Salle', statut: 'En attente de réponse', echeance: addDays(t, 2) });
  });
  await page.goto(base + '#/assistant'); await page.waitForFunction(p => UI.page === p, 'assistant'); await page.waitForTimeout(150);
  const txt = await page.textContent('#content');
  check(txt.includes('Synthèse du jour') && txt.includes('Prochaines actions proposées'), 'page assistant affichée');
  const order = await page.$$eval('#content table.t tbody tr', trs => trs.map(t => t.textContent));
  const iU = order.findIndex(s => s.includes('Retard urgent')), iF = order.findIndex(s => s.includes('Retard faible')), iB = order.findIndex(s => s.includes('Bientôt'));
  check(iU >= 0 && iU < iF && iF < iB, 'priorisation : retard urgent > retard faible > échéance proche');
  check(order[iU].includes('Traiter en priorité'), 'action proposée explicite');
  await page.click(`#content table.t tbody tr >> nth=${iU}`); await page.waitForSelector('.ov [data-k=titre]');
  check(await page.inputValue('.ov [data-k=titre]') === 'Retard urgent', 'clic action → ouvre la fiche');
  await page.keyboard.press('Escape'); await page.waitForTimeout(100);
  check(txt.includes('Échéances proches') && txt.includes('Dossiers incomplets') && txt.includes('Incohérences détectées') && txt.includes('Conflits de planning'), 'rubriques de contrôle présentes');
  await page.click('[data-week]'); await page.waitForTimeout(200);
  const doc = await page.evaluate(() => UI.doc && UI.doc.text || '');
  check(doc.startsWith('SYNTHÈSE HEBDOMADAIRE') && doc.includes('Priorités proposées'), 'synthèse hebdomadaire générée → rédaction');
  check(await page.evaluate(() => location.hash.startsWith('#/redaction')), 'navigation vers le module rédaction');
  check(await page.evaluate(() => { const ta = document.querySelector('#content textarea'); return ta && ta.value.startsWith('SYNTHÈSE HEBDOMADAIRE'); }), 'texte modifiable affiché');

  console.log('Étape 10b — statistiques');
  await page.goto(base + '#/stats'); await page.waitForFunction(p => UI.page === p, 'stats'); await page.waitForSelector('#statT');
  const st = await page.textContent('#content');
  check(st.includes('Tâches traitées') && st.includes('Taux de réalisation') && st.includes('Courriers suivis') && st.includes('Délai moyen'), 'indicateurs affichés');
  check(await page.locator('.chart svg').count() === 5, '5 graphiques SVG');
  check(await page.locator('#statT tbody tr').count() >= 5, 'tableau par module');
  await page.fill('[data-tq]', 'courr'); await page.waitForTimeout(80);
  check(await page.locator('#statT tbody tr').count() === 1, 'filtre du tableau');
  await page.fill('[data-tq]', '');
  await page.click('#statT th[data-sk=label]'); const a1 = await page.$$eval('#statT tbody tr td:first-child', t => t.map(x => x.textContent.trim()));
  check(JSON.stringify(a1) === JSON.stringify([...a1].sort((a, b) => b.localeCompare(a))) || JSON.stringify(a1) === JSON.stringify([...a1].sort((a, b) => a.localeCompare(b))), 'tri du tableau');
  // survol → infobulle
  const bar = page.locator('.chart .bar-r').first(); await bar.hover(); await page.waitForTimeout(80);
  check(await page.evaluate(() => { const t = document.getElementById('tip'); return t.style.display === 'block' && t.textContent.includes(':'); }), 'infobulle au survol');
  await page.locator('.chart .hcol').nth(11).hover(); await page.waitForTimeout(80);
  check(await page.evaluate(() => document.getElementById('tip').textContent.includes('Créées')), 'infobulle courbe (valeurs du mois)');
  // statuts aux couleurs
  check(await page.evaluate(() => [...document.querySelectorAll('.chart path')].some(p => p.getAttribute('fill') === 'var(--green)')), 'tâches par statut au code couleur');
  // période
  await page.click('[data-k=custom]'); await page.waitForSelector('[data-f=from]');
  await page.evaluate(() => { const i = document.querySelector('[data-f=from]'); i.value = addDays(today(), -400); i.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.waitForTimeout(100);
  check((await page.textContent('.page-h, #content h1, #content')).includes(await page.evaluate(() => fmtD(addDays(today(), -400)))), 'période personnalisée appliquée');
  await page.click('[data-k="7"]'); await page.waitForTimeout(80);
  check(await page.evaluate(() => UI.stp.k) === '7', 'période 7 jours');
  // clic barre module → navigation
  await page.goto(base + '#/stats'); await page.waitForFunction(p => UI.page === p, 'stats'); await page.waitForSelector('#statT');
  const go = await page.locator('.chart .bar-r[data-go]').first().getAttribute('data-go');
  await page.locator('.chart .bar-r[data-go]').first().click(); await page.waitForTimeout(100);
  check(await page.evaluate(g => location.hash.startsWith('#/' + g), go), 'clic graphique → module ' + go);
  // bilans
  await page.goto(base + '#/stats'); await page.waitForFunction(p => UI.page === p, 'stats'); await page.waitForSelector('#statT');
  await page.click('[data-b=m]'); await page.waitForTimeout(200);
  const b = await page.evaluate(() => [UI.doc.tplKey, UI.doc.from, UI.doc.to, document.querySelector('#content textarea')?.value || '']);
  check(b[0] === 'bilan' && b[1] === await page.evaluate(() => startOfMonth(today())) && b[3].includes('Tâches créées'), 'bilan mensuel généré');
  // vue tableau données
  await page.goto(base + '#/stats'); await page.waitForFunction(p => UI.page === p, 'stats'); await page.waitForSelector('#statT');
  check(await page.locator('details.hist table td').count() >= 39, 'vue tableau des données des graphiques');
  // mode sombre
  await page.evaluate(() => { S.settings.theme = 'dark'; applyPrefs(); });
  check(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--s1').trim()) === '#338ced', 'palette sombre dédiée');
  await page.screenshot({ path: '/tmp/claude-0/s/437156407715/scratchpad/stats-dark.png', fullPage: true });
  await page.evaluate(() => { S.settings.theme = 'light'; applyPrefs(); });
  await page.screenshot({ path: '/tmp/claude-0/s/437156407715/scratchpad/stats-light.png', fullPage: true });
  await page.goto(base + '#/assistant'); await page.waitForFunction(p => UI.page === p, 'assistant'); await page.waitForTimeout(100);
  await page.screenshot({ path: '/tmp/claude-0/s/437156407715/scratchpad/assistant.png', fullPage: true });
  check(errors.length === 0, 'aucune erreur JS (' + errors.join(' | ') + ')');
  await browser.close(); summary();
})();
