'use client';
import { maj } from '../lib/texte';
import { useMemo, useState } from 'react';
import { RAYONS, type Rayon } from '../lib/types';
import { aAcheter, fusionner, quantiteAchat, texteListe, type Course, type LigneAchat } from '../lib/courses';
import { lireLigneIng } from '../lib/analyse';
import { INDEX, nomIng } from '../lib/ingredients';
import { jour, type Stock } from '../lib/frigo';
import { formater } from '../lib/quantites';
import { ecrirePlusieurs, lire, supprimer, uid, useDocs } from '../client/store';
import { partagerTexte } from '../client/partage';
import { Bouton, BoutonRond, ChercherIng, Entete, Feuille, Icone, Puce, Quantite, Vide, dire } from './ui';
import { useStock } from './hooks';

const nom = (l: LigneAchat) => maj(nomIng({ id: l.ing, nom: l.nom, q: quantiteAchat(l), u: l.uAchat }));
function Modifier({ c, fermer }: { c: Course; fermer: () => void }) {
  const [x, set] = useState(c);
  return <Feuille titre={maj(nomIng({ id: c.ing, nom: c.nom }))} fermer={fermer} pied={<><Bouton s="danger" ic="poubelle" onClick={() => { void supprimer(c.id); fermer(); }}>Supprimer</Bouton><Bouton s="plein" className="flex-1" onClick={() => { void ecrirePlusieurs('course', [x]); fermer(); }}>Enregistrer</Bouton></>}><div className="space-y-5"><div><p className="mb-1 font-medium">Quantité nécessaire</p><Quantite q={x.q} u={x.u} set={(q, u) => set({ ...x, q, u })} /></div><div><p className="mb-2 font-medium">Rayon</p><div className="flex flex-wrap gap-2">{RAYONS.map((r) => <Puce key={r.id} actif={x.rayon === r.id} onClick={() => set({ ...x, rayon: r.id })}><span aria-hidden>{r.emoji}</span>{r.nom}</Puce>)}</div></div>{c.recettes.length > 0 && <p className="text-doux">Pour : {c.recettes.join(', ')}</p>}</div></Feuille>;
}
export default function Courses() {
  const liste = useDocs('course'), stock = useStock(), [ed, setEd] = useState<Course | null>(null), auj = jour(new Date());
  const l = useMemo(() => aAcheter(liste, stock, auj), [liste, stock, auj]), achat = l.filter((x) => !x.complet && !x.coche), faits = l.filter((x) => x.coche), maison = l.filter((x) => x.complet && !x.coche);
  const cocher = (x: LigneAchat) => { const { achat: _, uAchat: _u, enStock: _e, complet: _c, ...c } = x; void ecrirePlusieurs('course', [{ ...c, coche: !c.coche, ...(!c.coche ? { q: quantiteAchat(x), u: x.uAchat } : {}) }]); };
  const ajouter = (i: { id: string; nom?: string }, saisie: string) => { const x = i.id ? { ...(lireLigneIng(saisie) ?? { q: null, u: '' as const }), id: i.id, nom: undefined } : lireLigneIng(saisie) ?? { id: 'x:' + i.nom, nom: i.nom, q: null, u: '' as const }; if (!x.nom) delete x.nom; void ecrirePlusieurs('course', fusionner(liste, [x], '', true)); };
  const ranger = async () => { const s: Stock[] = faits.map((c) => { const i = INDEX.get(c.ing), r: Rayon = c.rayon; return { id: 's-' + uid(), ing: c.ing, ...(c.nom ? { nom: c.nom } : {}), q: c.q, u: c.u, etat: r === 'su' ? 'surgele' : i?.cuit ? 'cuit' : ['bo', 'po', 'fl', 'fr'].includes(r) ? 'cru' : 'autre', lieu: r === 'su' ? 'congel' : r === 'ep' ? 'placard' : 'frigo', typeDate: r === 'ep' ? 'DDM' : 'DLC' }; }); await ecrirePlusieurs('stock', s); await supprimer(...faits.map((c) => c.id)); dire(`${s.length} achats rangés. Pense aux dates limites.`); };
  const Item = ({ x }: { x: LigneAchat }) => <li className="flex items-center border-b border-trait last:border-0"><label className="flex min-h-14 flex-1 cursor-pointer items-center gap-3 py-2 pl-4"><input type="checkbox" className="size-7 shrink-0 accent-vert" checked={x.coche} onChange={() => cocher(x)} /><span className={`flex-1 text-[1.08rem] ${x.coche ? 'text-doux line-through' : ''}`}>{nom(x)}{x.enStock && !x.complet && x.achat !== x.q && <span className="block text-sm text-doux">Stock déduit, besoin total : {formater(x.q, x.u)}</span>}</span><strong className="tabular-nums">{formater(quantiteAchat(x), x.uAchat)}</strong></label><BoutonRond n="crayon" nom={`Modifier ${nom(x)}`} className="text-doux" onClick={() => { const c = lire('course').find((c) => c.id === x.id); if (c) setEd(c); }} /></li>;
  return <><Entete t="Courses" sous={liste.length ? `${achat.length} article${achat.length > 1 ? 's' : ''} à prendre` : undefined} droite={<><a href="#/planning" aria-label="Planning des repas" className="grid size-12 place-items-center"><Icone n="calendrier" /></a>{achat.length > 0 && <BoutonRond n="partage" nom="Partager la liste" onClick={async () => { const t = RAYONS.map((r) => ({ r, t: texteListe(achat.filter((x) => x.rayon === r.id), formater) })).filter((x) => x.t).map((x) => `${x.r.nom}\n${x.t}`).join('\n\n'); if ((await partagerTexte('Liste de courses', t)) === 'copie') dire('Liste copiée'); }} />}</>} />
    <div className="px-4"><ChercherIng libre placeholder="Ajouter : 6 œufs, 1 kg de carottes…" choisir={ajouter} /></div>
    {!liste.length && <Vide e="🛒" t="Ta liste est vide"><p>Ajoute un article, envoie les ingrédients d’une recette ou prépare les menus de la semaine.</p><Bouton href="#/planning" ic="calendrier">Ouvrir le planning</Bouton></Vide>}
    {RAYONS.map((r) => { const x = achat.filter((c) => c.rayon === r.id).sort((a, b) => nom(a).localeCompare(nom(b), 'fr')); return x.length ? <section key={r.id} className="mt-6 px-4"><h2 className="mb-2 text-lg"><span aria-hidden>{r.emoji}</span> {r.nom}</h2><ul className="overflow-hidden rounded-3xl bg-carte">{x.map((c) => <Item key={c.id} x={c} />)}</ul></section> : null; })}
    {faits.length > 0 && <section className="mt-6 px-4"><h2 className="mb-2 text-lg">Dans le caddie</h2><ul className="overflow-hidden rounded-3xl bg-carte">{faits.map((c) => <Item key={c.id} x={c} />)}</ul><div className="mt-3 grid grid-cols-2 gap-2"><Bouton ic="frigo" onClick={ranger}>Ranger au frigo</Bouton><Bouton s="neutre" onClick={() => { const s = lire('course').filter((c) => c.coche); void supprimer(...s.map((c) => c.id)); dire('Articles cochés retirés', { nom: 'Annuler', f: () => void ecrirePlusieurs('course', s) }); }}>Retirer</Bouton></div></section>}
    {maison.length > 0 && <section className="mt-6 px-4"><h2 className="text-lg">Déjà à la maison</h2><p className="mb-2 text-doux">Trouvés dans ton frigo ou tes placards.</p><ul className="flex flex-wrap gap-2">{maison.map((x) => <li key={x.id} className="rounded-full bg-creux px-3.5 py-2">{maj(nomIng({ id: x.ing, nom: x.nom }))} {formater(x.q, x.u)}</li>)}</ul></section>}
    {liste.length > 0 && <div className="mt-6 px-4"><Bouton s="nu" className="w-full" onClick={() => { const s = lire('course'); if (!confirm('Vider toute la liste ?')) return; void supprimer(...s.map((c) => c.id)); dire('Liste vidée', { nom: 'Annuler', f: () => void ecrirePlusieurs('course', s) }); }}>Vider la liste</Bouton></div>}
    {ed && <Modifier c={ed} fermer={() => setEd(null)} />}</>;
}
