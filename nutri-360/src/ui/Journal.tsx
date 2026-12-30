import { useState } from 'react';
import { store, uid, useDonnees } from '../client/store';
import { jour, dateLongue, plus } from '../lib/dates';
import { somme } from '../lib/nutriments';
import { MOMENTS, NOM_MOMENT, type Entree, type Moment } from '../lib/types';
import { nb } from '../lib/quantites';
import { cible as cibleDe, typeJour } from '../lib/besoins';
import { actDuJour } from '../lib/etat';
import { ajouter, lireJour, majJour, useEtat } from './contexte';
import { Coche, Feuille, Ico, Jauge, Texte, dire } from './base';
import { Ajout, Modifier } from './Ajout';

export const JOURNAL = { date: jour() };
export function Journal() {
  useDonnees(); const e = useEtat(), [date, setD] = useState(JOURNAL.date), [aj, setAj] = useState<Moment | null>(null), [mod, setMod] = useState<Entree | null>(null), [cop, setCop] = useState<Moment | null>(null), [dest, setDest] = useState(jour()), [dm, setDm] = useState<Moment>('dej'), [nom, setNom] = useState('');
  const aller = (d: string) => { JOURNAL.date = d; setD(d); }, j = lireJour(date), t = somme(j.entrees), c = date === e.date ? e.cible : cibleDe(e.p, e.kg, e.base, e.cible.base, typeJour(actDuJour(e.toutes, date), j.seancePrevue)), hier = lireJour(plus(date, -1)), src = cop ? j.entrees.filter((x) => x.moment === cop) : [];
  const nu = (l: Entree[]) => l.map(({ id: _i, moment: _m, ...r }) => r);
  return <><header className="tete"><h1>Journal</h1></header>
    <nav className="date-nav" aria-label="Choix du jour"><button className="rond" aria-label="Jour précédent" onClick={() => aller(plus(date, -1))}><Ico n="gauche" /></button><label>{date === e.date ? 'Aujourd’hui' : date === plus(e.date, -1) ? 'Hier' : dateLongue(date)}<input type="date" value={date} max={plus(e.date, 14)} onChange={(x) => x.target.value && aller(x.target.value)} aria-label="Choisir une date" /></label><button className="rond" aria-label="Jour suivant" onClick={() => aller(plus(date, 1))}><Ico n="droite" /></button></nav>
    <section className="bloc"><p className="total"><strong>{nb(t.kcal)}</strong> sur {nb(c.kcal)} kcal</p><Jauge nom="Protéines" v={t.p} max={c.p} c="c-p" /><Jauge nom="Glucides" v={t.g} max={c.g} c="c-g" /><Jauge nom="Lipides" v={t.l} max={c.l} c="c-l" /><Jauge nom="Fibres" v={t.f} max={c.f} c="c-f" /></section>
    {MOMENTS.map((m) => { const l = j.entrees.filter((x) => x.moment === m.id), h = hier.entrees.filter((x) => x.moment === m.id); return <section key={m.id} className="repas"><header><h2>{m.nom}</h2><span>{l.length ? `${nb(l.reduce((a, x) => a + x.kcal, 0))} kcal` : `repère ${nb(Math.round((c.kcal * m.part) / 10) * 10)} kcal`}</span></header>
      {l.length > 0 && <ul className="liste">{l.map((x) => <li key={x.id}><button className="ligne" onClick={() => setMod(x)}><span><b>{x.nom}</b><small>{nb(x.qte)} g{x.estime ? ', estimé' : ''}, P {nb(x.p)} g</small></span><span className="val">{nb(x.kcal)}</span></button></li>)}</ul>}
      <div className="rang"><button className="btn" onClick={() => setAj(m.id)}><Ico n="plus" />Ajouter</button>{l.length > 0 ? <button className="btn discret" onClick={() => { setDest(plus(date, 1)); setDm(m.id); setNom(''); setCop(m.id); }}><Ico n="copier" />Dupliquer</button> : h.length > 0 && <button className="btn discret" onClick={() => { void ajouter(date, h.map((x) => ({ ...x, id: uid() }))); dire('Repas de la veille recopié'); }}><Ico n="copier" />Comme la veille</button>}</div></section>; })}
    <section className="bloc"><Coche v={!!j.complet} sur={(v) => void majJour(date, (x) => ({ ...x, complet: v || undefined }))} aide="Seules les journées complètes servent à affiner ta dépense.">Journée complète</Coche></section>
    {aj && <Ajout date={date} moment={aj} fermer={() => setAj(null)} />}{mod && <Modifier date={date} e={mod} fermer={() => setMod(null)} />}
    {cop && <Feuille titre={`Dupliquer : ${NOM_MOMENT[cop].toLowerCase()}`} fermer={() => setCop(null)}><p>{src.map((x) => x.nom).join(', ')}</p><Texte libelle="Vers le" type="date" v={dest} sur={setDest} /><div className="champ"><label htmlFor="dm">Repas</label><select id="dm" value={dm} onChange={(x) => setDm(x.target.value as Moment)}>{MOMENTS.map((m) => <option key={m.id} value={m.id}>{m.nom}</option>)}</select></div><button className="btn plein" disabled={!dest} onClick={() => { void ajouter(dest, src.map((x) => ({ ...x, id: uid(), moment: dm }))); dire('Repas dupliqué'); setCop(null); }}>Dupliquer le repas</button>
      <hr /><Texte libelle="Ou garde-le en favori" v={nom} sur={setNom} placeholder="Petit-déj. de semaine" /><button className="btn" disabled={!nom.trim()} onClick={() => { void store.mettre('repasFav', { id: uid(), nom: nom.trim(), entrees: nu(src) }); dire('Repas enregistré dans les favoris'); setCop(null); }}><Ico n="etoile" />Enregistrer le repas</button></Feuille>}
  </>;
}
