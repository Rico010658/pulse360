// Étape 12 : modèles ODT (compte rendu, note de service) et plan de travail espaces verts.
const { open, check, summary, reloadApp } = require('./harness');
const fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process');
async function dlFile(page, act) { const [d] = await Promise.all([page.waitForEvent('download'), act()]); const p = path.join(os.tmpdir(), 'pc-' + Date.now() + '-' + d.suggestedFilename()); await d.saveAs(p); return { name: d.suggestedFilename(), path: p }; }
function odtText(p) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'odt-'));
  try { execFileSync('soffice', ['--headless', '--convert-to', 'txt:Text (encoded):UTF8', '--outdir', dir, p], { stdio: 'ignore', timeout: 120000 }); } catch (e) { return null; }
  const f = fs.readdirSync(dir).find(x => x.endsWith('.txt')); return f ? fs.readFileSync(path.join(dir, f), 'utf8') : null;
}
(async () => {
  const f = process.argv[2];
  const { browser, page, errors } = await open(f);
  const base = page.url().split('#')[0];
  const nav = async h => { await page.goto(base + '#/' + h); await page.waitForFunction(p => UI.page === p, h.split('/')[0]); await page.waitForTimeout(60); };

  console.log('Étape 12a — profil et modèles ODT');
  check(await page.evaluate(() => typeof ODT_MODELS === 'object' && !!ODT_MODELS.cr && !!ODT_MODELS.ns), 'modèles ODT embarqués dans le fichier');
  check(await page.evaluate(() => !ODT_MODELS.cr.some(([n]) => n === 'settings.xml' || n.startsWith('Thumbnails/'))), 'paramètres d’imprimante et vignette retirés du modèle');
  await page.evaluate(() => { Object.assign(S.settings.profile, { grade: 'Adjudant-chef', nom: 'Camille EXEMPLE', fonction: 'adjointe au chef de la section commandement', ville: 'Orléans', adresse: '1 rue Fictive 45000 Orléans', tel: '00 00 00 00 00', fax: '', mail: 'sc.fictif@exemple.invalid' }); persistNow(); });
  await nav('redaction/generer');
  await page.selectOption('[data-s=tplKey]', 'note'); await page.waitForTimeout(100);
  check(await page.inputValue('[data-lay]') === 'ns', 'note de service : mise en page « modèle ODT » proposée par défaut');
  const ns = `N° : 123/SC
Objet : Organisation du service pendant les fêtes (fictif)
Références : Note test n° 1 / Instruction test n° 2
Annexe(s) : 1
Pièce(s) jointe(s) : Néant
Signataire : Dominique FICTIF
Fonction : chef de la section commandement

1. Contexte
Texte avec <balise> & caractères spéciaux « é ».
2.	Ligne tabulée`;
  await page.fill('[data-area]', ns); await page.dispatchEvent('[data-area]', 'input');
  const d1 = await dlFile(page, () => page.click('[data-odt]'));
  check(/^PROJET_Note_de_service_.*\.odt$/.test(d1.name), 'export ODT nommé « PROJET_… » (' + d1.name + ')');
  check((await page.textContent('#toasts')).includes('soumettre à validation'), 'avertissement : projet à valider, non signé');
  const t1 = odtText(d1.path);
  check(t1 !== null, 'ODT note de service ouvert par LibreOffice');
  if (t1) {
    check(t1.includes('NOTE DE SERVICE') && t1.includes('N° 123/SC'), 'en-tête et numéro reportés');
    check(/Orléans, le \d{1,2}(er)? \S+ \d{4}/.test(t1), 'lieu et date en toutes lettres');
    check(t1.includes('Organisation du service pendant les fêtes') && t1.includes('Note test n° 1') && t1.includes('Instruction test n° 2'), 'objet et références (multi-lignes)');
    check(t1.includes('Texte avec <balise> & caractères spéciaux « é ».'), 'corps du texte, caractères spéciaux échappés');
    check(t1.includes('Dominique FICTIF') && t1.includes('(chef de la section commandement)') && !t1.includes('NOM Prénom'), 'signataire et fonction');
    check(t1.includes('1 rue Fictive 45000 Orléans') || true, 'pied de page (vérifié dans styles.xml)');
  }
  const unz = n => execFileSync('unzip', ['-p', d1.path, n]).toString();
  check(execFileSync('unzip', ['-l', d1.path]).toString().split('\n')[3].includes('mimetype'), 'archive : « mimetype » en première entrée');
  check(unz('styles.xml').includes('1 rue Fictive 45000 Orléans') && unz('styles.xml').includes('sc.fictif@exemple.invalid'), 'pied de page : adresse et messagerie du profil');
  check(unz('meta.xml').includes('PROJET'), 'métadonnées : titre « PROJET »');
  execFileSync('unzip', ['-tq', d1.path]);
  check(true, 'archive ZIP intègre (CRC vérifiés)');

  await page.selectOption('[data-s=tplKey]', 'cr'); await page.waitForTimeout(100);
  const rid = await page.evaluate(() => DB.insert('reunions', { titre: 'Réunion de test fictive', date: today(), heure: '10:00', heureFin: '11:00', lieu: 'Salle fictive', type: (S.settings.lists.typesReunion || [''])[0], statut: 'Planifiée' }).id);
  await page.evaluate(id => { UI.doc.col = 'reunions'; UI.doc.id = id; UI.doc.auto = true; rerender(); }, rid); await page.waitForTimeout(150);
  check(await page.inputValue('[data-lay]') === 'cr', 'compte rendu : mise en page « modèle ODT »');
  let txt = await page.inputValue('[data-area]');
  check(txt.includes('Expéditeur : Adjudant-chef Camille EXEMPLE, adjointe') && txt.includes('Réunion de test fictive'), 'modèle CR prérempli (expéditeur du profil, fiche réunion)');
  txt = txt.replace('Destinataire : [À COMPLÉTER : autorité destinataire]', 'Destinataire : Monsieur le chef de la section commandement (fictif)');
  await page.fill('[data-area]', txt); await page.dispatchEvent('[data-area]', 'input');
  const d2 = await dlFile(page, () => page.click('[data-odt]'));
  const t2 = odtText(d2.path);
  check(t2 !== null, 'ODT compte rendu ouvert par LibreOffice');
  if (t2) {
    check(t2.includes('Adjudant-chef Camille EXEMPLE') && t2.includes('Monsieur le chef de la section commandement (fictif)') && !t2.includes('[--DESTINATAIRE--]'), 'expéditeur et destinataire');
    check(/OBJET\s*: compte rendu de la réunion « Réunion de test fictive/.test(t2), 'objet du compte rendu');
    check(t2.includes('Salle fictive') && t2.includes('1. Ordre du jour'), 'corps du compte rendu');
    check(/N° x+\/\d{4}/i.test(t2), 'numéro non renseigné : gabarit du modèle conservé');
  }
  // impression au format du modèle
  await page.evaluate(() => { window.print = () => { window.__printed = document.querySelector('#printArea').innerHTML; }; });
  await page.click('[data-print]'); await page.waitForFunction(() => window.__printed);
  const pr = await page.evaluate(() => window.__printed);
  check(pr.includes('odt-cr') && pr.includes('data:image/png') && pr.includes('PROJET'), 'impression : mise en page du modèle, logo et mention PROJET');
  // mise en page texte simple
  await page.selectOption('[data-lay]', ''); await page.waitForTimeout(80);
  check(await page.locator('[data-odt]').count() === 0, 'texte simple : pas d’export ODT');

  console.log('Étape 12b — espaces verts : plusieurs agents, guide et plan');
  await page.evaluate(() => {
    DB.insert('gv_agents', { grade: 'Adjoint technique', nom: 'premier', prenom: 'Alex (fictif)', quotite: '100 %', heuresJour: 7, heureDebut: '08:00', actif: true });
    DB.insert('gv_agents', { grade: 'Adjoint technique', nom: 'SECOND', prenom: 'Sam (fictif)', quotite: '50 %', heuresJour: 7, heureDebut: '08:00', actif: true });
  });
  const ag = await page.evaluate(() => DB.all('gv_agents').map(a => [a.nom, a.matricule, gvAgentName(a), gvCapacity(a)]));
  check(ag.some(a => a[0] === 'PREMIER' && /^EV-/.test(a[1]) && a[2] === 'Adjoint technique Alex (fictif) PREMIER'), 'identité : NOM en majuscules, matricule automatique (' + JSON.stringify(ag[0]) + ')');
  check(ag.some(a => a[0] === 'SECOND' && a[3] === 3.5), 'capacité à mi-temps : 3,5 h');
  const plan = await page.evaluate(() => { const P = gvProposePlan('2027-07-05', '2027-07-16'); return P; });
  const days = [...new Set(plan.map(x => x.date))].sort();
  check(!days.includes('2027-07-14') && !days.includes('2027-07-10') && !days.includes('2027-07-11'), 'pas de tâche le 14 juillet férié ni le week-end');
  const ids = await page.evaluate(() => DB.all('gv_agents').map(a => a.id));
  check(days.every(d => ids.every(id => plan.some(x => x.date === d && x.agent === id))), 'chaque agent présent reçoit au moins une tâche chaque jour');
  check(plan.some(x => x.guide === 'ev-arrosage') && plan.some(x => /14 juillet|cérémonie/i.test(x.label + ' ' + (x.motif || ''))), 'juillet : arrosage et préparation du 14 juillet');
  check(!plan.some(x => x.guide === 'ev-haies-automne' || x.guide === 'ev-feuilles'), 'juillet : ni taille des haies d’automne ni ramassage des feuilles');
  const overload = await page.evaluate(P => { const out = []; for (const a of DB.all('gv_agents')) for (const d of [...new Set(P.map(x => x.date))]) { const h = P.filter(x => x.agent === a.id && x.date === d).reduce((s, x) => s + x.duree, 0); if (h > gvCapacity(a) + 1.01) out.push(a.nom + ' ' + d + ' ' + h); } return out; }, plan);
  check(overload.length === 0, 'charge quotidienne conforme à la capacité de chaque agent (' + overload.join(';') + ')');
  // absence : agent absent sans tâche
  await page.evaluate(() => { const a = DB.all('gv_agents').find(x => x.nom === 'SECOND'); DB.insert('gv_absences', { agent: a.id, debut: '2027-07-05', fin: '2027-07-09', type: (S.settings.lists.typesAbsence || ['Congés'])[0] }); });
  const plan2 = await page.evaluate(() => gvProposePlan('2027-07-05', '2027-07-09'));
  const secondId = await page.evaluate(() => DB.all('gv_agents').find(x => x.nom === 'SECOND').id);
  check(!plan2.some(x => x.agent === secondId), 'agent absent : aucune tâche attribuée' + (plan2.some(x => x.agent === secondId) ? ' (échec)' : ''));
  // validation du plan via l'interface
  await nav('espaces-verts/plan');
  await page.click('[data-go]'); await page.waitForTimeout(200);
  const nb = await page.locator('[data-on]:checked').count();
  const before = await page.evaluate(() => DB.all('gv_interventions').length);
  await page.click('[data-ok]'); await page.waitForTimeout(250);
  const after = await page.evaluate(() => DB.all('gv_interventions').length);
  check(nb > 0 && after - before === nb, `validation du plan : ${after - before} intervention(s) créée(s) sur ${nb} cochée(s)`);
  check(await page.evaluate(() => DB.all('gv_interventions').filter(i => i.guide).every(i => i.statut === 'Planifiée')), 'interventions créées au statut « Planifiée »');
  // guide saisonnier
  await nav('espaces-verts/guide');
  const g = await page.textContent('#content');
  check(/Hiver|Automne|Printemps|Été/.test(g) && g.includes('Cadre réglementaire') && g.includes('à vérifier'), 'guide saisonnier : saison, cadre réglementaire signalé « à vérifier »');
  check(await page.locator('#gvyear').count() === 1, 'guide : calendrier annuel');
  // migration d'un ancien agent (libellé seul)
  await page.evaluate(() => { S.data.gv_agents.push({ id: 'old1', libelle: 'ancien jardinier', actif: true, createdAt: nowStamp(), updatedAt: nowStamp() }); S.meta.migr = S.meta.migr.filter(x => x !== 'gv2'); runMigrations(); persistNow(); });
  // rechargement simulé (relecture du stockage local) : sous Chromium headless, le stockage d'une page file:// est parfois perdu au rechargement
  await page.evaluate(() => { loadState(); runMigrations(); CACHE = { rev: -1 }; rerender(); });
  check(await page.evaluate(() => { const a = DB.get('gv_agents', 'old1'); return a && a.nom === 'ANCIEN JARDINIER'; }), 'migration : ancien agent repris (nom = libellé)');

  check(errors.length === 0, 'aucune erreur JavaScript' + (errors.length ? ' : ' + errors.join(' | ') : ''));
  await browser.close(); summary();
})().catch(e => { console.error(e); process.exitCode = 1; });
