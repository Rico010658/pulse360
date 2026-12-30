import { useEffect, useMemo, useState } from 'react';
import type { Moment, Recette as R } from '../lib/types';
import { APPAREILS, MOMENTS } from '../lib/types';
import { ALIMENT, ingredientsG } from '../lib/catalogue';
import { echelleNut } from '../lib/nutriments';
import { minutes, nb, partage, poids, texteEtape } from '../lib/quantites';
import { idPrevu, kcalMoment } from '../lib/menus';
import { plus } from '../lib/dates';
import { detailReglage } from '../client/affichage';
import { store, uid, useDonnees } from '../client/store';
import { ajouter, majReglages, momentDe, reglages, useEtat } from './contexte';
import { Choix, Feuille, Ico, Nb, Texte, dire } from './base';
import { LigneNut } from './Ajout';

export const Vignette = ({ r, grand }: { r: Pick<R, 'photo' | 'titre' | 'categories'>; grand?: boolean }) => (r.photo ? <img className={grand ? 'photo grand' : 'photo'} src={r.photo.url} alt="" loading="lazy" decoding="async" /> : <span className={`photo sans ${grand ? 'grand' : ''} cat-${r.categories[0]}`} aria-hidden="true">{r.titre.replace(/^(Le|La|Les|Un|Une) /, '').slice(0, 1)}</span>);
export function CarteRecette({ r, kcal, raisons, ouvrir }: { r: R; kcal?: number; raisons?: string[]; ouvrir: () => void }) {
  return <button className="carte-recette" onClick={ouvrir}><Vignette r={r} /><span><b>{r.titre}</b><small>{minutes(r.prep + r.cuisson)}, {nb(kcal ?? r.nut.kcal)} kcal, P {nb(r.nut.p * (kcal ? kcal / r.nut.kcal : 1))} g</small>{raisons && raisons.length > 0 && <small className="raisons">{raisons.join(' · ')}</small>}</span></button>;
}
function Minuteur({ s }: { s: number }) {
  const [fin, setFin] = useState<number | null>(null), [t, setT] = useState(Date.now()); useEffect(() => { if (!fin) return; const i = setInterval(() => setT(Date.now()), 500); return () => clearInterval(i); }, [fin]);
  const r = fin ? Math.max(0, Math.ceil((fin - t) / 1000)) : s, fini = fin != null && r === 0; useEffect(() => { if (fini) { navigator.vibrate?.([200, 100, 200]); dire('Minuteur terminé'); } }, [fini]);
  return <button className="btn mini" onClick={() => { setT(Date.now()); setFin(fin ? null : Date.now() + s * 1000); }}><Ico n="minuteur" />{fini ? 'Terminé' : `${Math.floor(r / 60)}:${String(r % 60).padStart(2, '0')}`}{fin && !fini ? ', arrêter' : ''}</button>;
}
export function FicheRecette({ r, fermer, date, moment }: { r: R; fermer: () => void; date?: string; moment?: Moment }) {
  const d = useDonnees(), e = useEtat(), [m, setM] = useState<Moment>(moment ?? (momentDe() === 'pd' ? 'dej' : momentDe() === 'col' ? 'din' : momentDe())), [ad, setAd] = useState(e.p.adultes), [en, setEn] = useState(e.p.enfants), jo = date ?? e.date;
  // Pour le jour même, la portion vise ce qui reste vraiment ; sinon la part habituelle du repas.
  const vise = useMemo(() => { const h = kcalMoment(m, e.cible.kcal); if (jo !== e.date) return h; const rest = e.cible.kcal - e.mange.kcal - (m === 'dej' && e.heure < 15 ? kcalMoment('din', e.cible.kcal) + kcalMoment('col', e.cible.kcal) : m === 'col' ? kcalMoment('din', e.cible.kcal) : 0); return Math.min(h * 1.25, Math.max(h * 0.7, rest)); }, [m, e, jo]);
  const personnes = r.unitePortions === 'personnes', pa = partage(r, { ...e.p, adultes: ad, enfants: en }, vise), k = personnes ? pa.facteur : 1, ma = personnes ? pa.moi : 1, n = echelleNut(r.nut, ma), ing = ingredientsG(r), fav = reglages().favoris.includes(r.id), [plat, setPlat] = useState<number>(), [reel, setReel] = useState<number>(), [plan, setPlan] = useState(false), [pd, setPd] = useState(plus(e.date, 1)), fraction = personnes ? pa.fraction : 1 / r.portions;
  const g = reel ?? (plat ? plat * fraction : r.masse * ma), kn = reel && plat ? (reel / plat) * (personnes ? pa.total : r.portions) : reel ? reel / r.masse : ma, nn = echelleNut(r.nut, kn);
  const noter = () => { void ajouter(jo, [{ id: uid(), moment: m, nom: r.titre, qte: Math.round(g), ...nn, ref: r.id }]); dire(`${r.titre} ajouté au journal`); fermer(); };
  return <Feuille titre={r.titre} fermer={fermer} pied={<><button className="btn" onClick={() => setPlan(true)}><Ico n="calendrier" />Planifier</button><button className="btn plein" onClick={noter}>Noter ma part, {nb(nn.kcal)} kcal</button></>}>
    <Vignette r={r} grand />{r.photo && <small className="credit">Photo : {r.photo.auteur ?? 'auteur inconnu'}{r.photo.licence ? `, ${r.photo.licence}` : ''}</small>}
    <p className="faits"><span>Préparation <b>{minutes(r.prep)}</b></span><span>Cuisson <b>{r.cuisson ? minutes(r.cuisson) : 'aucune'}</b></span>{r.repos > 0 && <span>Repos <b>{minutes(r.repos)}</b></span>}<span>Coût <b>{nb(r.prix, 2)} €</b> par portion</span></p>
    <p className="faits">{r.appareils.map((a) => <span key={a} className="etiquette">{APPAREILS[a]}</span>)}</p>
    <div className="rang"><button className="btn" aria-pressed={fav} onClick={() => void majReglages({ favoris: fav ? reglages().favoris.filter((x) => x !== r.id) : [...reglages().favoris, r.id] })}><Ico n="etoile" plein={fav} />{fav ? 'Favorite' : 'Favori'}</button></div>
    <section className="ma-part"><h3>Ma portion</h3><Choix libelle="Repas" v={m} sur={setM} options={MOMENTS.map((x) => [x.id, x.nom.replace('Petit-déjeuner', 'Petit-déj.')])} />
      <p className="total"><strong>{nb(Math.round(g / 5) * 5)} g</strong>, soit {nb(fraction * 100)} % du plat</p><LigneNut n={nn} />
      {personnes && <><div className="grille2"><Nb libelle="Adultes" v={ad} min={1} max={10} dec={0} sur={(v) => v && setAd(Math.round(v))} /><Nb libelle="Enfants" v={en} min={0} max={10} dec={0} sur={(v) => v != null && setEn(Math.round(v))} /></div><p className="doux">Seule ta part suit ton objectif. {en > 0 ? 'Les enfants reçoivent une part selon leur appétit et se resservent s’ils ont faim : aucun objectif de poids pour eux.' : ''}</p></>}
      <details><summary>Peser le plat cuit pour être plus précis</summary><div className="grille2"><Nb libelle="Plat entier" unite="g" v={plat} min={50} max={12000} dec={0} sur={setPlat} aide="Sans le récipient" /><Nb libelle="Mon assiette" unite="g" v={reel} min={10} max={3000} dec={0} sur={setReel} aide={plat ? `Vise ${nb(Math.round((plat * fraction) / 5) * 5)} g` : 'Facultatif'} /></div><p className="doux">Le poids affiché sans pesée est celui des ingrédients crus : l’eau s’évapore ou s’ajoute à la cuisson.</p></details></section>
    <section><h3>Ingrédients{personnes ? `, ${ad + en} personne${ad + en > 1 ? 's' : ''}` : `, ${r.portions} ${r.unitePortions}`}</h3><ul className="ingredients">{ing.map((l, i) => { const st = d.stock.has(l.id); return <li key={i} className={st ? 'la' : ''}><span>{l.nom ?? l.a.nom}{l.a.sub && l.a.sub.length > 0 && <small>ou {l.a.sub.map((x) => ALIMENT.get(x)?.nom.toLowerCase()).filter(Boolean).join(', ')}</small>}</span><span>{l.q == null ? 'à ton goût' : <><b>{poids(l.g * k)}</b>{l.u === '' && l.a.piece ? <small>environ {nb(Math.max(0.5, Math.round(l.q * k * 2) / 2), 1)}</small> : l.u === 'cs' || l.u === 'cc' ? <small>{nb(Math.max(0.5, Math.round(l.q * k * 2) / 2), 1)} {l.u === 'cs' ? 'c. à soupe' : 'c. à café'}</small> : null}{personnes && l.g * k > 20 && <small>dont {poids(l.g * ma / r.portions * 1)} pour moi</small>}</>}</span></li>; })}</ul><p className="doux">Poids crus, avant cuisson. Un point vert signale ce que tu as à la maison.</p></section>
    <section><h3>Étapes</h3><ol className="etapes">{r.etapes.map((s, i) => <li key={i}><p>{texteEtape(s.texte, k)}</p>{s.reglages.map((q, j) => { const x = detailReglage(q, k); return <dl key={j}><dt>{x.titre}</dt>{x.lignes.map(([a, b]) => <dd key={a + b}><span>{a}</span> {b}</dd>)}</dl>; })}{s.minuteur && <Minuteur s={s.minuteur} />}</li>)}</ol>{k > 1.6 && <p className="alerte"><Ico n="info" />Quantités augmentées : respecte les niveaux maximum de tes appareils et cuis en deux fois si besoin.</p>}</section>
    {(r.conseils.length > 0 || r.variantes.length > 0) && <section><h3>Conseils et variantes</h3><ul className="puces-texte">{[...r.conseils, ...r.variantes].map((c, i) => <li key={i}>{c}</li>)}</ul></section>}
    <section><h3>Conservation</h3><p>{r.conservation}</p>{r.allergenes.length > 0 && <p><b>Allergènes :</b> {r.allergenes.join(', ')}. Vérifie toujours les étiquettes.</p>}<button className="btn" onClick={() => { void store.mettre('stock', { id: `reste|${r.id}`, g: 1 + (d.stock.get(`reste|${r.id}`)?.g ?? 0), reste: r.id, date: plus(e.date, 3) }); dire('Une portion gardée au frais'); }}><Ico n="frigo" />Garder une portion en reste</button></section>
    <p className="doux">Valeurs calculées à partir de moyennes par ingrédient : compte une marge de 10 à 20 %.</p>
    {plan && <Feuille titre="Planifier" fermer={() => setPlan(false)}><Texte libelle="Jour" type="date" v={pd} sur={setPd} /><Choix libelle="Repas" v={m} sur={setM} options={[['dej', 'Déjeuner'], ['din', 'Dîner']]} /><button className="btn plein" disabled={!pd} onClick={() => { void store.mettre('planning', { id: idPrevu(pd, m), date: pd, moment: m, ref: r.id }); dire('Ajouté au planning'); setPlan(false); }}>Ajouter au planning</button></Feuille>}
  </Feuille>;
}
