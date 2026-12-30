import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { ALIMENTS, CONVERSIONS, RECETTE, chercher } from '../lib/catalogue';
import { incoherence, kcalDe, pour } from '../lib/nutriments';
import { MOMENTS, NOM_MOMENT, type Aliment, type Entree, type Moment } from '../lib/types';
import { nb } from '../lib/quantites';
import { store, uid, useDonnees } from '../client/store';
import { codeValide, parCode, rechercher } from '../client/off';
import { lecteur, lireImage, nettoyer } from '../client/scan';
import { ajouter, ajuster, entreeDe, majJour } from './contexte';
import { Choix, Feuille, Ico, Nb, Texte, dire } from './base';
import { iaPrete, expliquer, analyserPhoto, type Plat } from '../client/ia';

export const LigneNut = ({ n }: { n: { kcal: number; p: number; g: number; l: number; f: number } }) => <p className="ligne-nut"><b>{nb(n.kcal)} kcal</b><span>P {nb(n.p)} g</span><span>G {nb(n.g)} g</span><span>L {nb(n.l)} g</span><span>Fibres {nb(n.f)} g</span></p>;
const garder = (a: Aliment, o: Partial<Aliment> = {}) => store.mettre('aliments', { ...a, ...o, maj: new Date().toISOString() });

export function Portion({ a: a0, date, moment, fermer, fini }: { a: Aliment; date: string; moment: Moment; fermer: () => void; fini: () => void }) {
  const [a, setA] = useState(a0), [q, setQ] = useState<number | undefined>(a0.portion || 100), [m, setM] = useState(moment), [cor, setCor] = useState(!!a0.incomplet?.length), [cuit, setCuit] = useState<'cru' | 'cuit'>('cru');
  useDonnees(); const cv = CONVERSIONS.find((c) => c.id === a.id), g = q ? (cv && cuit === 'cuit' ? q / cv.k : q) : 0, n = pour(a, g), alerte = incoherence(a), fav = store.lire('aliments', a.id)?.favori ?? false;
  const valider = () => { if (!q) return; if (a !== a0 || a.id.startsWith('off-') || a.id.startsWith('p-')) void garder(a, { favori: fav }); void ajouter(date, [entreeDe(a, Math.round(g * 10) / 10, m, { nom: `${a.nom}${a.marque ? ` (${a.marque})` : ''}${cv && cuit === 'cuit' ? `, ${Math.round(q)} g cuits` : ''}` })]); dire(`Ajouté à ${NOM_MOMENT[m].toLowerCase()}`); fini(); };
  return <Feuille titre={a.nom} fermer={fermer} pied={<button className="btn plein" disabled={!q} onClick={valider}>Ajouter {q ? `${nb(n.kcal)} kcal` : ''}</button>}>
    {a.marque && <p className="doux">{a.marque}</p>}
    <Choix libelle="Repas" v={m} sur={setM} options={MOMENTS.map((x) => [x.id, x.nom.replace('Petit-déjeuner', 'Petit-déj.')])} />
    {cv && <Choix libelle="Pesée" v={cuit} sur={setCuit} options={[['cru', 'Pesé cru'], ['cuit', 'Pesé cuit']]} />}
    <div className="gros-nb"><button className="rond" aria-label="Moins" onClick={() => setQ(Math.max(5, (q ?? 0) - 10))}><Ico n="moins" /></button><Nb libelle="Quantité" unite="g" v={q} sur={setQ} min={0.1} max={3000} /><button className="rond" aria-label="Plus" onClick={() => setQ((q ?? 0) + 10)}><Ico n="plus" /></button></div>
    <div className="puces">{[0.5, 1, 1.5, 2].map((k) => <button key={k} onClick={() => setQ(Math.round(a.portion * k))}>{k === 1 ? a.lp ?? '1 portion' : `× ${nb(k, 1)}`}</button>)}</div>
    {cv && cuit === 'cuit' && q && <p className="doux">Environ {Math.round(g)} g crus (coefficient {nb(cv.k, 1)}).</p>}{!cv && a.etat && <p className="doux">Valeurs pour l’aliment {a.etat}.</p>}
    <LigneNut n={n} />{a.ciqual && !a.corrige && <p className="doux">Source : table Ciqual, Anses, aliment {a.ciqual}.</p>}
    {!!a.incomplet?.length && <p className="alerte"><Ico n="alerte" />Fiche incomplète. À compléter avec l’étiquette : {a.incomplet.join(', ')}.</p>}{alerte && !a.incomplet?.length && <p className="alerte"><Ico n="alerte" />{alerte}</p>}
    <div className="rang"><button className="btn" onClick={() => void garder(store.lire('aliments', a.id) ?? a, { favori: !fav })} aria-pressed={fav}><Ico n="etoile" plein={fav} />{fav ? 'Favori' : 'Mettre en favori'}</button><button className="btn" onClick={() => setCor(!cor)}>Corriger les valeurs</button></div>
    {cor && <ValeursAliment a={a} sur={setA} />}
  </Feuille>;
}
export function ValeursAliment({ a, sur }: { a: Aliment; sur: (a: Aliment) => void }) {
  const m = (k: 'p' | 'g' | 'l' | 'f' | 'kcal') => (v: number | undefined) => { const n = { ...a, [k]: v ?? 0, corrige: true, incomplet: a.incomplet?.filter((x) => x !== { p: 'protéines', g: 'glucides', l: 'lipides', f: 'fibres', kcal: 'énergie' }[k]) }; if (k !== 'kcal') n.kcal = Math.round(kcalDe(n)); sur(n); };
  return <fieldset><legend>Pour 100 g</legend><div className="grille2"><Nb libelle="Protéines" unite="g" v={a.p} max={100} sur={m('p')} /><Nb libelle="Glucides" unite="g" v={a.g} max={100} sur={m('g')} /><Nb libelle="Lipides" unite="g" v={a.l} max={100} sur={m('l')} /><Nb libelle="Fibres" unite="g" v={a.f} max={100} sur={m('f')} /><Nb libelle="Énergie" unite="kcal" v={a.kcal} max={905} dec={0} sur={m('kcal')} aide="Recalculée, modifiable" /></div></fieldset>;
}
function Scan({ trouve }: { trouve: (code: string) => void }) {
  const v = useRef<HTMLVideoElement>(null), [e, setE] = useState(''), [code, setCode] = useState(''), f = useRef(trouve); f.current = trouve;
  useEffect(() => {
    let vivant = true, flux: MediaStream | null = null, t = 0;
    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) return setE('La caméra n’est pas accessible ici. Photographie le code ou tape ses chiffres.');
      try { flux = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } } }); } catch (x) { return setE((x as Error).name === 'NotAllowedError' ? 'Accès à la caméra refusé. Autorise-le dans Réglages > Apps > Safari > Appareil photo, ou tape le code.' : 'Caméra indisponible. Photographie le code ou tape ses chiffres.'); }
      if (!vivant || !v.current) return flux.getTracks().forEach((x) => x.stop()); v.current.srcObject = flux; await v.current.play().catch(() => undefined);
      let d; try { d = await lecteur(); } catch { return setE('Le lecteur n’a pas pu se charger. Tape le code.'); }
      const c = document.createElement('canvas'), lire = async () => { if (!vivant || !v.current) return; const x = v.current; if (x.videoWidth) { const w = x.videoWidth * 0.86, h = x.videoHeight * 0.5; c.width = w; c.height = h; c.getContext('2d', { willReadFrequently: true })!.drawImage(x, (x.videoWidth - w) / 2, (x.videoHeight - h) / 2, w, h, 0, 0, w, h); try { const r = (await d.detect(c)).map((y) => nettoyer(y.rawValue)).find(codeValide); if (r && vivant) { vivant = false; navigator.vibrate?.(40); return f.current(r); } } catch { /* image suivante */ } } t = window.setTimeout(lire, 140); }; void lire();
    })();
    return () => { vivant = false; clearTimeout(t); flux?.getTracks().forEach((x) => x.stop()); };
  }, []);
  const n = nettoyer(code);
  return <div className="scan">{!e ? <div className="viseur"><video ref={v} playsInline muted /><i /></div> : <p className="alerte"><Ico n="alerte" />{e}</p>}<p className="doux">Place le code-barres dans le cadre.</p>
    <div className="rang"><label className="btn"><Ico n="photo" />Photo du code<input type="file" accept="image/*" capture="environment" hidden onChange={async (x) => { const p = x.target.files?.[0]; if (!p) return; const c = await lireImage(p).catch(() => undefined); c && codeValide(nettoyer(c)) ? trouve(nettoyer(c)) : setE('Aucun code lisible sur cette photo.'); }} /></label></div>
    <form className="rang bas" onSubmit={(x) => { x.preventDefault(); if (codeValide(n)) trouve(n); }}><Texte libelle="Ou tape les chiffres" inputMode="numeric" v={code} sur={setCode} /><button className="btn" disabled={!codeValide(n)}>Chercher</button></form></div>;
}
function Photo({ date, moment, fini }: { date: string; moment: Moment; fini: () => void }) {
  const [f, setF] = useState<File | null>(null), [u, setU] = useState(''), [p, setP] = useState(''), [etat, setEtat] = useState(''), [r, setR] = useState<Plat[] | null>(null), [rem, setRem] = useState(''); useEffect(() => () => { if (u) URL.revokeObjectURL(u); }, [u]);
  if (!iaPrete()) return <div className="vide"><p><strong>L’analyse de photo demande une clé d’IA personnelle</strong></p><p>Sans elle, aucune photo n’est envoyée. Tu peux l’activer dans Réglages, Assistance par IA.</p><a className="btn" href="#/reglages/ia">Configurer</a></div>;
  const lancer = async () => { if (!f) return; setEtat('Analyse en cours…'); try { const x = await analyserPhoto(f, p); setR(x.plats); setRem(x.remarque); setEtat(''); } catch (e) { setEtat(await expliquer(e)); } };
  const tot = (r ?? []).reduce((t, x) => t + (x.kcal * x.g) / 100, 0);
  return <div className="pile"><label className="btn"><Ico n="photo" />{f ? 'Changer de photo' : 'Prendre ou choisir une photo'}<input type="file" accept="image/*" hidden onChange={(e) => { const x = e.target.files?.[0]; if (x) { setF(x); setU(URL.createObjectURL(x)); setR(null); setEtat(''); } }} /></label>
    {u && <img className="apercu" src={u} alt="Repas à analyser" />}{f && !r && <><Texte libelle="Précision (facultatif)" v={p} sur={setP} placeholder="cuit au beurre, assiette de 24 cm…" /><button className="btn plein" onClick={lancer} disabled={etat.startsWith('Analyse')}>Analyser la photo</button><p className="doux">La photo est réduite, débarrassée de sa position, puis envoyée à Anthropic avec ta clé.</p></>}{etat && <p role="status">{etat}</p>}
    {r && (r.length ? <><p>{rem}</p><ul className="liste">{r.map((x, i) => <li key={i}><div><b>{x.nom}</b><small>{nb((x.kcal * x.g) / 100)} kcal, confiance {x.confiance}</small></div><Nb libelle="Quantité" unite="g" v={x.g} max={3000} dec={0} sur={(v) => setR(r.map((y, j) => (j === i ? { ...y, g: v ?? 0 } : y)))} /><button className="rond" aria-label={`Retirer ${x.nom}`} onClick={() => setR(r.filter((_, j) => j !== i))}><Ico n="fermer" /></button></li>)}</ul><p className="doux">Estimation à corriger : une photo ne montre ni l’huile ni l’épaisseur.</p><button className="btn plein" onClick={() => { void ajouter(date, r.filter((x) => x.g).map((x) => entreeDe({ id: 'photo', nom: x.nom, portion: 100, kcal: x.kcal, p: x.p, g: x.gl, l: x.l, f: x.f }, x.g, moment, { estime: true }))); dire('Estimation ajoutée'); fini(); }}>Ajouter {nb(tot)} kcal</button></> : <p>{rem || 'Aucun aliment reconnu.'}</p>)}
  </div>;
}
type Onglet = 'recherche' | 'scan' | 'photo' | 'manuel' | 'favoris';
export function Ajout({ date, moment, fermer, debut = 'recherche' }: { date: string; moment: Moment; fermer: () => void; debut?: Onglet }) {
  const d = useDonnees(), [o, setO] = useState<Onglet>(debut), [q, setQ] = useState(''), qd = useDeferredValue(q), [ch, setCh] = useState<Aliment | null>(null), [web, setWeb] = useState<{ q: string; l: Aliment[]; e?: string } | null>(null), [att, setAtt] = useState(false), [neuf, setNeuf] = useState<Aliment>({ id: 'p-' + uid(), nom: '', portion: 100, kcal: 0, p: 0, g: 0, l: 0, f: 0, perso: true }), [info, setInfo] = useState('');
  const base = useMemo(() => { const m = new Map(ALIMENTS.map((a) => [a.id, a])); for (const a of d.aliments.values()) m.set(a.id, a); return [...m.values()]; }, [d.aliments]);
  const recents = useMemo(() => { const v = new Map<string, Entree>(); for (const j of [...d.jours.values()].sort((a, b) => b.id.localeCompare(a.id)).slice(0, 21)) for (const e of [...j.entrees].reverse()) if (e.ref && !v.has(e.nom)) v.set(e.nom, e); return [...v.values()].slice(0, 14); }, [d.jours]);
  const favs = base.filter((a) => a.favori), l = qd.trim() ? chercher(base, qd) : [], restes = [...d.stock.values()].filter((s) => s.reste && (s.g ?? 0) > 0);
  const chercherWeb = async () => { setAtt(true); try { const x = await rechercher(q); setWeb({ q, l: x }); } catch (e) { setWeb({ q, l: [], e: (e as Error).message }); } setAtt(false); };
  const code = async (c: string) => { setInfo('Recherche du produit…'); try { const a = await parCode(c); if (a) { setInfo(''); setCh(a); } else { setNeuf({ ...neuf, code: c }); setO('manuel'); setInfo(`Produit ${c} inconnu : recopie l’étiquette, il sera reconnu la prochaine fois.`); } } catch (e) { setInfo((e as Error).message); setO('recherche'); } };
  const Ligne = ({ a }: { a: Aliment }) => <li><button className="ligne" onClick={() => setCh(a)}><span><b>{a.nom}</b><small>{a.marque ? a.marque + ', ' : ''}{nb(a.kcal)} kcal pour 100 g{a.etat ? `, ${a.etat}` : ''}</small></span><Ico n="plus" /></button></li>;
  return <Feuille titre={NOM_MOMENT[moment]} fermer={fermer}>
    <div className="onglets" role="tablist">{([['recherche', 'recherche', 'Chercher'], ['scan', 'scan', 'Scanner'], ['photo', 'photo', 'Photo'], ['favoris', 'etoile', 'Favoris'], ['manuel', 'plus', 'Manuel']] as [Onglet, string, string][]).map(([k, i, n]) => <button key={k} role="tab" aria-selected={o === k} onClick={() => { setO(k); setInfo(''); }}><Ico n={i} />{n}</button>)}</div>
    {info && <p role="status" className="note">{info}</p>}
    {o === 'recherche' && <><form role="search" onSubmit={(e) => { e.preventDefault(); if (q.trim().length > 1) void chercherWeb(); }}><Texte libelle="Aliment ou marque" type="search" v={q} sur={(x) => { setQ(x); setWeb(null); }} placeholder="skyr, riz, poulet…" autoComplete="off" /></form>
      {!q.trim() && <>{restes.length > 0 && <><h3>Restes au frais</h3><ul className="liste">{restes.map((s) => { const r = RECETTE.get(s.reste!); return r && <li key={s.id}><button className="ligne" onClick={() => { const k = Math.min(1, s.g!); void store.modifier((t) => { const j = d.jours.get(date) ?? { id: date, entrees: [], eau: 0 }; t.mettre('jours', { ...j, entrees: [...j.entrees, { id: uid(), moment, nom: r.titre, qte: Math.round(r.masse * k), kcal: r.nut.kcal * k, p: r.nut.p * k, g: r.nut.g * k, l: r.nut.l * k, f: r.nut.f * k, ref: r.id }] }); if (s.g! - k < 0.1) t.retirer('stock', s.id); else t.mettre('stock', { ...s, g: s.g! - k }); }); dire('Reste ajouté'); fermer(); }}><span><b>{r.titre}</b><small>{nb(s.g!, 1)} portion{s.g! >= 2 ? 's' : ''} restante{s.g! >= 2 ? 's' : ''}</small></span><Ico n="plus" /></button></li>; })}</ul></>}
        <h3>{recents.length ? 'Récents' : 'Courants'}</h3><ul className="liste">{recents.length ? recents.map((e) => <li key={e.id}><button className="ligne" onClick={() => { void ajouter(date, [{ ...e, id: uid(), moment }]); dire(`${e.nom} ajouté`); }}><span><b>{e.nom}</b><small>{nb(e.qte)} g, {nb(e.kcal)} kcal</small></span><Ico n="plus" /></button></li>) : ['a-skyr', 'oeuf', 'a-pain-complet', 'banane', 'riz', 'pomme'].map((i) => base.find((a) => a.id === i)).filter((a) => a != null).map((a) => <Ligne key={a.id} a={a} />)}</ul></>}
      <ul className="liste">{l.map((a) => <Ligne key={a.id} a={a} />)}</ul>{q.trim().length > 1 && !web && <button className="btn" disabled={att} onClick={chercherWeb}>{att ? 'Recherche…' : `Chercher « ${q.trim()} » dans Open Food Facts`}</button>}
      {web && <><h3>Open Food Facts</h3>{web.e ? <p className="alerte"><Ico n="alerte" />{web.e}</p> : web.l.length ? <ul className="liste">{web.l.map((a) => <Ligne key={a.id} a={a} />)}</ul> : <p>Aucun produit trouvé.</p>}</>}</>}
    {o === 'scan' && !info && <Scan trouve={code} />}
    {o === 'photo' && <Photo date={date} moment={moment} fini={fermer} />}
    {o === 'favoris' && <>{[...d.repasFav.values()].length > 0 && <><h3>Repas</h3><ul className="liste">{[...d.repasFav.values()].map((r) => <li key={r.id}><button className="ligne" onClick={() => { void ajouter(date, r.entrees.map((e) => ({ ...e, id: uid(), moment }))); dire(`${r.nom} ajouté`); fermer(); }}><span><b>{r.nom}</b><small>{r.entrees.length} aliments, {nb(r.entrees.reduce((t, e) => t + e.kcal, 0))} kcal</small></span><Ico n="plus" /></button><button className="rond" aria-label={`Supprimer ${r.nom}`} onClick={() => { void store.retirer('repasFav', r.id); dire('Repas favori supprimé', () => void store.mettre('repasFav', r)); }}><Ico n="poubelle" /></button></li>)}</ul></>}<h3>Aliments</h3>{favs.length ? <ul className="liste">{favs.map((a) => <Ligne key={a.id} a={a} />)}</ul> : <p className="doux">Touche l’étoile sur la fiche d’un aliment pour le retrouver ici. Un repas entier s’enregistre depuis le journal.</p>}</>}
    {o === 'manuel' && <div className="pile"><Texte libelle="Nom" v={neuf.nom} sur={(nom) => setNeuf({ ...neuf, nom })} /><Nb libelle="Portion habituelle" unite="g" v={neuf.portion} min={1} max={2000} sur={(v) => setNeuf({ ...neuf, portion: v ?? 100 })} /><ValeursAliment a={neuf} sur={setNeuf} /><button className="btn plein" disabled={!neuf.nom.trim() || !(neuf.kcal || neuf.p + neuf.g + neuf.l === 0)} onClick={() => setCh({ ...neuf, nom: neuf.nom.trim() })}>Continuer</button></div>}
    {ch && <Portion a={ch} date={date} moment={moment} fermer={() => setCh(null)} fini={() => { setCh(null); if (o !== 'recherche') fermer(); else setQ(''); }} />}
  </Feuille>;
}
export function Modifier({ date, e: e0, fermer }: { date: string; e: Entree; fermer: () => void }) {
  const [e, setE] = useState(e0), [ok, setOk] = useState(true);
  const k = (c: 'kcal' | 'p' | 'g' | 'l' | 'f') => (v: number | undefined) => setE({ ...e, [c]: v ?? 0 });
  return <Feuille titre={e0.nom} fermer={fermer} pied={<><button className="btn danger" onClick={() => { void majJour(date, (j) => ({ ...j, entrees: j.entrees.filter((x) => x.id !== e0.id) })); dire('Ligne supprimée', () => void ajouter(date, [e0])); fermer(); }}>Supprimer</button><button className="btn plein" disabled={!ok} onClick={() => { void majJour(date, (j) => ({ ...j, entrees: j.entrees.map((x) => (x.id === e.id ? e : x)) })); fermer(); }}>Enregistrer</button></>}>
    <Choix libelle="Repas" v={e.moment} sur={(moment) => setE({ ...e, moment })} options={MOMENTS.map((x) => [x.id, x.nom.replace('Petit-déjeuner', 'Petit-déj.')])} /><Nb libelle="Quantité" unite="g" v={e.qte} min={0.1} max={5000} sur={(v) => { setOk(v != null); if (v) setE(ajuster(e, v)); }} /><LigneNut n={e} />{e.estime && <p className="doux">Estimation faite à partir d’une photo.</p>}
    <details><summary>Corriger les valeurs de cette ligne</summary><div className="grille2"><Nb libelle="Énergie" unite="kcal" v={e.kcal} max={9000} dec={0} sur={k('kcal')} /><Nb libelle="Protéines" unite="g" v={e.p} max={500} sur={k('p')} /><Nb libelle="Glucides" unite="g" v={e.g} max={900} sur={k('g')} /><Nb libelle="Lipides" unite="g" v={e.l} max={500} sur={k('l')} /><Nb libelle="Fibres" unite="g" v={e.f} max={200} sur={k('f')} /></div></details>
  </Feuille>;
}
