/* ==========================================================================
   Module 27 bis : mise en page des documents selon les modèles ODT fournis
   (compte rendu, note de service). Le modèle est rempli localement puis
   enregistré au format ODT (LibreOffice / Word) ; rien n'est transmis.
   Le document produit reste un PROJET : il n'est ni validé ni signé.
   ========================================================================== */
const LAYOUTS = { '': 'Texte simple', cr: 'Compte rendu (modèle officiel)', ns: 'Note de service (modèle officiel)' };
const odtAvailable = k => typeof ODT_MODELS !== 'undefined' && !!ODT_MODELS[k];

/* ---------- En-tête du texte : « Clé : valeur » en tête de document ---------- */
const DOC_KEYS = [['num', /^n[°o]\s*:/i], ['date', /^date\s*:/i], ['exp', /^exp[ée]diteur\s*:/i], ['dest', /^destinataire\s*:/i], ['objet', /^objet\s*:/i],
  ['refs', /^r[ée]f[ée]rences?\s*:/i], ['annexes', /^annexe\(?s?\)?\s*:/i], ['pj', /^pi[èe]ces?\(?s?\)?\s*jointes?\(?s?\)?\s*:/i], ['sign', /^signataire\s*:/i], ['fonction', /^fonction\s*:/i]];
function parseDocText(text) {
  const lines = String(text || '').replace(/\r/g, '').split('\n'); const f = {}; let i = 0;
  while (i < lines.length && !lines[i].trim()) i++;
  for (; i < lines.length; i++) {
    const l = lines[i]; if (!l.trim()) { i++; break; }
    const k = DOC_KEYS.find(([, re]) => re.test(l.trim()));
    if (k) { f[k[0]] = l.trim().replace(k[1], '').trim(); continue; }
    if (/^\s+\S/.test(l) && Object.keys(f).length) { const last = Object.keys(f).pop(); f[last] += '\n' + l.trim(); continue; }   // suite indentée
    break;
  }
  return { f, body: lines.slice(i).join('\n').replace(/\n+$/, '') };
}
const splitMulti = v => String(v || '').split(/\n|\s\/\s/).map(x => x.trim()).filter(Boolean);
function docDateText(v) {
  const p = S.settings.profile; let d = today();
  if (v) { const m = v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/); if (m) d = `${m[3]}-${pad(+m[2])}-${pad(+m[1])}`; else return v; }
  const long = fmtLong(d).replace(/^\S+ /, '').replace(/^1 /, '1er ');
  return (p.ville ? p.ville + ', le ' : 'Le ') + long;
}

/* ---------- XML ---------- */
const xesc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
function xtext(s) { return xesc(s).replace(/\t/g, '<text:tab/>').replace(/ {2,}/g, m => ' <text:s text:c="' + (m.length - 1) + '"/>'); }
const xpara = (style, s, span) => !s ? `<text:p text:style-name="${style}"/>` : span ? `<text:p text:style-name="${style}"><text:span text:style-name="${span}">${xtext(s)}</text:span></text:p>` : `<text:p text:style-name="${style}">${xtext(s)}</text:p>`;
const EMPTY_P = '<text:p text:style-name="([^"]+)"(?:/>|>(?:<text:span[^>]*/>)?</text:p>)';

/* ---------- Remplissage d'un modèle ---------- */
function odtFiles(k) { return ODT_MODELS[k].map(([n, b]) => [n, b64.dec(b)]); }
const u8str = u => new TextDecoder().decode(u), strU8 = s => new TextEncoder().encode(s);
/** Texte des paragraphes de la cellule « Unité » du modèle (pour l'impression). */
function odtUnitLines(k) {
  const c = u8str(odtFiles(k).find(x => x[0] === 'content.xml')[1]);
  const i = c.indexOf('text:name="Unite"'); if (i < 0) return [];
  const cell = c.slice(c.lastIndexOf('<table:table-cell', i), c.indexOf('</table:table-cell>', i));
  return [...cell.matchAll(/<text:p[^>]*>(.*?)<\/text:p>/g)].map(m => m[1].replace(/<[^>]+>/g, '').replace(/&apos;/g, "'").replace(/&amp;/g, '&')).filter(Boolean);
}
function odtLogo(k) { const f = ODT_MODELS[k].find(([n]) => n.startsWith('Pictures/')); return f ? 'data:image/png;base64,' + f[1] : ''; }
function docData(text) {
  const { f, body } = parseDocText(text); const p = S.settings.profile;
  const who = [p.grade, p.nom].filter(Boolean).join(' ');
  return {
    num: /^\[/.test(f.num || '') ? '' : (f.num || ''), date: docDateText(f.date), objet: f.objet || '', refs: f.refs || '', annexes: f.annexes || '', pj: f.pj || '',
    exp: f.exp || [who, p.fonction].filter(Boolean).join(', '), dest: f.dest || '',
    sign: f.sign || p.nom || '', fonction: f.fonction || p.fonction || '', body,
  };
}
function fillContent(k, xml, d) {
  const rep = (re, fn) => { xml = xml.replace(re, fn); };
  rep(/<text:span text:style-name="[^"]+">\{\{date\}\}<\/text:span>|\{\{date\}\}/, xesc(d.date));
  rep(/N° (?:<text:span text:style-name="[^"]+">)?[xX]+(?:<\/text:span>)?\/(\d{4})/, (m, y) => d.num ? 'N° ' + xesc(d.num) : m.replace(y, today().slice(0, 4)));
  if (k === 'cr') {
    if (d.exp) rep(/(<text:p text:style-name="[^"]+">)Grade NOM Prénom Fonction(<\/text:p>)/, (m, a, b) => splitMulti(d.exp).map(l => a + xtext(l) + b).join(''));
    if (d.dest) rep(/(<text:p text:style-name="([^"]+)">)\[--DESTINATAIRE--\](<\/text:p>)/, (m, a, st, b) => { const blk = (/<text:p text:style-name="([^"]+)">au <\/text:p>/.exec(xml) || [])[1]; const a2 = blk ? `<text:p text:style-name="${blk}">` : a; return splitMulti(d.dest).map(l => a2 + xtext(l) + b).join(''); });   // style noir de la ligne « au » (le modèle signale le gabarit en bleu)
    rep(/(OBJET<\/text:span> :)( ?<\/text:p>)/, (m, a, b) => a + ' ' + xtext(d.objet) + '</text:p>');
    const at = xml.indexOf('OBJET</text:span>');
    xml = injectBody(xml, at, d.body, 0, true);
  } else {
    const lab = (L, v) => rep(new RegExp('(' + L + '<text:span text:style-name="([^"]+)"><text:tab/>:)(</text:span></text:p>)'), (m, a, st, b) => {
      const vals = splitMulti(v); if (!vals.length) return m;
      return a + ' ' + xtext(vals[0]) + b + vals.slice(1).map(x => `<text:p text:style-name="P9"><text:span text:style-name="${st}"><text:tab/><text:tab/>${xtext(x)}</text:span></text:p>`).join('');
    });
    lab('OBJET', d.objet); lab('RÉFÉRENCES', d.refs); lab('ANNEXE\\(S\\)', d.annexes); lab('PIÈCE\\(S\\) JOINTE\\(S\\)', d.pj);
    if (d.sign) rep(/(<text:p text:style-name="[^"]+">)<text:span text:style-name="([^"]+)">NOM P<\/text:span><text:span text:style-name="[^"]+">rénom<\/text:span>(<\/text:p>)/, (m, a, st, b) => `${a}<text:span text:style-name="${st}">${xtext(d.sign)}</text:span>${b}`);
    if (d.fonction) rep(/>\(Fonction\)</, '>(' + xesc(d.fonction) + ')<');
    const at = xml.indexOf('JOINTE(S)');
    xml = injectBody(xml, at, d.body, 1);
  }
  return xml;
}
/** Remplace la suite de paragraphes vides suivant « at » par le corps du texte. */
function injectBody(xml, at, body, keepAfter, useLast) {
  const paras = body.split('\n');
  if (at < 0) return xml.replace('</office:text>', paras.map(l => xpara('Standard', l)).join('') + '</office:text>');
  const end = xml.indexOf('</text:p>', at) + 9;
  const run = new RegExp('^(?:' + EMPTY_P + ')+').exec(xml.slice(end));
  if (!run) return xml.slice(0, end) + paras.map(l => xpara('Standard', l)).join('') + xml.slice(end);
  const all = [...run[0].matchAll(/<text:p text:style-name="([^"]+)"/g)].map(m => m[1]);
  const st = useLast ? all[all.length - 1] : all[0];   // CR : dernier paragraphe = corps de texte (justifié, alinéa)
  const sp = useLast ? undefined : (/^<text:p[^>]*><text:span text:style-name="([^"]+)"\/>/.exec(run[0]) || [])[1];   // mise en forme du texte prévue par le modèle
  const n = (run[0].match(/<text:p /g) || []).length;
  const html = xpara(st, '') + paras.map(l => xpara(st, l, sp)).join('') + Array(Math.max(0, Math.min(keepAfter, n - 1))).fill(xpara(st, '')).join('');
  return xml.slice(0, end) + html + xml.slice(end + run[0].length);
}
function fillStyles(xml) {
  const p = S.settings.profile; if (!p.adresse && !p.tel && !p.fax && !p.mail) return xml;
  xml = xml.replace(/(<text:p text:style-name="[^"]+">),\s*(?:<text:s\/>)?\s*- tph : (?:<text:s\/>)?\s*- fax : <\/text:p>/, (m, a) => `${a}${xtext(p.adresse || '')} - tph : ${xtext(p.tel || '')} - fax : ${xtext(p.fax || '')}</text:p>`);
  return xml.replace(/(<text:p text:style-name="[^"]+">)mail : (<text:span[^>]*\/>)?<\/text:p>/, (m, a) => `${a}mail : ${xtext(p.mail || '')}</text:p>`);
}
function buildODT(k, text) {
  const d = docData(text);
  const files = odtFiles(k).map(([n, u]) => {
    if (n === 'content.xml') return [n, strU8(fillContent(k, u8str(u), d))];
    if (n === 'styles.xml') return [n, strU8(fillStyles(u8str(u)))];
    if (n === 'meta.xml') return [n, strU8(u8str(u).replace(/<dc:date>[^<]*<\/dc:date>/, '<dc:date>' + new Date().toISOString().slice(0, 19) + '</dc:date>').replace('<office:meta>', `<office:meta><dc:title>${xesc('PROJET — ' + (d.objet || LAYOUTS[k]))}</dc:title>`))];
    return [n, u];
  });
  return zipStore(files);
}

/* ---------- Archive ZIP (sans compression, conforme ODF : « mimetype » en premier) ---------- */
const CRC_T = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(u) { let c = 0xFFFFFFFF; for (let i = 0; i < u.length; i++) c = CRC_T[(c ^ u[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
function zipStore(files) {
  files = files.slice().sort((a, b) => (a[0] === 'mimetype' ? -1 : b[0] === 'mimetype' ? 1 : 0));
  const parts = [], central = []; let off = 0;
  const now = new Date(), dt = ((now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1)), dd = (((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate());
  for (const [name, data] of files) {
    const nm = strU8(name), crc = crc32(data), h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true); h.setUint16(10, dt, true); h.setUint16(12, dd, true);
    h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, nm.length, true); h.setUint16(28, 0, true);
    parts.push(new Uint8Array(h.buffer), nm, data);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true); c.setUint16(12, dt, true); c.setUint16(14, dd, true);
    c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, nm.length, true); c.setUint32(42, off, true);
    central.push(new Uint8Array(c.buffer), nm);
    off += 30 + nm.length + data.length;
  }
  const csize = central.reduce((s, u) => s + u.length, 0), e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, csize, true); e.setUint32(16, off, true);
  return new Blob(parts.concat(central, [new Uint8Array(e.buffer)]), { type: 'application/vnd.oasis.opendocument.text' });
}

/* ---------- Impression (A4 / PDF) reproduisant la mise en page du modèle ---------- */
function layoutHTML(k, text) {
  const d = docData(text); const p = S.settings.profile; const unit = odtAvailable(k) ? odtUnitLines(k) : [p.unite];
  const br = v => splitMulti(v).map(esc).join('<br>');
  const body = d.body.split('\n').map(l => l.trim() ? `<p>${esc(l)}</p>` : '<p>&nbsp;</p>').join('');
  const head = `<table class="odt-h"><tr><td>${odtAvailable(k) ? `<img src="${odtLogo(k)}" alt="" class="odt-logo">` : ''}<div class="odt-unit">${unit.map(esc).join('<br>')}</div></td><td class="odt-r">${esc(d.date)}<br>N° ${esc(d.num || 'xxxxx/' + today().slice(0, 4))}</td></tr></table>`;
  const foot = (p.adresse || p.tel || p.mail) ? `<div class="odt-foot">${esc(p.adresse || '')} - tph : ${esc(p.tel || '')} - fax : ${esc(p.fax || '')}<br>mail : ${esc(p.mail || '')}</div>` : '';
  if (k === 'cr') return `<div class="odt-doc odt-cr">${head}<div class="odt-exp">${br(d.exp)}<br><br>au<br>${br(d.dest) || '[destinataire]'}</div><p class="odt-obj"><u><b>OBJET</b></u> : ${esc(d.objet)}</p><div class="odt-body">${body}</div>${foot}</div>`;
  return `<div class="odt-doc odt-ns">${head}<h2 class="odt-title">NOTE DE SERVICE</h2><table class="odt-refs"><tr><td>OBJET</td><td>: ${esc(d.objet)}</td></tr><tr><td><u><b>RÉFÉRENCES</b></u></td><td>: ${br(d.refs)}</td></tr><tr><td><u><b>ANNEXE(S)</b></u></td><td>: ${esc(d.annexes)}</td></tr><tr><td><u><b>PIÈCE(S) JOINTE(S)</b></u></td><td>: ${esc(d.pj)}</td></tr></table><div class="odt-body">${body}</div><div class="odt-sign">${esc(d.sign)}<br>(${esc(d.fonction)})</div>${foot}</div>`;
}
function exportODT(k, text, title) {
  if (!odtAvailable(k)) { toast('Modèle ODT non intégré à cette version.', 'err'); return; }
  const { f } = parseDocText(text);
  download(`PROJET_${k === 'cr' ? 'Compte_rendu' : 'Note_de_service'}_${stampName()}.odt`, buildODT(k, text));
  toast(`Projet enregistré au format ODT${f.objet ? '' : ' (objet non renseigné)'} : à relire, compléter et soumettre à validation avant signature.`, 'ok', 5500);
}
