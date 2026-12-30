// Vrai navigateur contre le vrai code du relais, devant un Garmin factice. MOTEUR=webkit teste le moteur de Safari.
import { createServer } from 'node:http'; import { createRequire } from 'node:module'; import relais from '../relais/worker.js';
const pw = createRequire(import.meta.url)('playwright');
globalThis.fetch = async (u) => (String(u).includes('/token') ? new Response('jwt') : new Response('{"data":[]}', { headers: { 'content-type': 'application/json' } }));
const ecouter = async (f) => { const s = createServer(f).listen(0); await new Promise((r) => s.once('listening', r)); return 'http://localhost:' + s.address().port; };
const O = await ecouter((q, r) => { r.setHeader('content-type', 'text/html'); r.end('ok'); }), J = 'x'.repeat(30); let origine = O, ko = 0;
const R = await ecouter(async (q, r) => { const x = await relais.fetch(new Request('http://r' + q.url, { method: q.method, headers: q.headers }), { ORIGINE: origine, JETON: J, GARMIN_API_KEY: 'k' }); r.writeHead(x.status, Object.fromEntries(x.headers)); r.end(Buffer.from(await x.arrayBuffer())); });
const b = await (process.env.MOTEUR === 'webkit' ? pw.webkit : pw.chromium).launch(), p = await b.newPage(); await p.goto(O);
const essai = async (nom, jeton, attendu) => { const v = await p.evaluate(async ([u, j]) => { try { const r = await fetch(u + '/usersummary-service/v2/dailysummaries', { cache: 'no-store', referrerPolicy: 'no-referrer', headers: { Authorization: 'Bearer ' + j } }); return String(r.status); } catch { return (await fetch(u + '/', { mode: 'no-cors' }).then(() => true, () => false)) ? 'refus du site' : 'introuvable'; } }, [R, jeton]); console.log(`${v === attendu ? '  ok ' : ' KO  '} ${nom} : ${v}`); if (v !== attendu) ko++; };
await essai('relais bien réglé', J, '200'); await essai('mauvais mot de passe', 'non', '401'); origine = O + '/'; await essai('barre finale dans ORIGINE', J, 'refus du site');
await b.close(); process.exit(ko ? 1 : 0);
