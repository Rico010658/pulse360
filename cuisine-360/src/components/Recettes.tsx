'use client';
import { maj as majuscule } from '../lib/texte';
import { useEffect, useMemo, useRef, useState } from 'react';
import { DIFFICULTES, ORIGINES, REPAS, SAISONS, type Recette } from '../lib/types';
import { filtrer, actif, type Filtres } from '../lib/recherche';
import { INDEX, INGREDIENTS } from '../lib/ingredients';
import { minutes } from '../client/affichage';
import { remplacer, useRoute } from '../client/router';
import { tousAppareils, useEtat, usePrefs, useRecettes } from '../client/store';
import { Bascule, Bouton, Carte, ChercherIng, Compteur, Feuille, Grille, Icone, Puce, Vide, Entete } from './ui';

interface F extends Filtres { actifMax?: number; tri?: 'pertinence' | 'recent' | 'rapide' | 'budget'; mesAppareils?: boolean }
const L = (v: string | null) => (v ? v.split(',') : []);
const lire = (q: URLSearchParams): F => ({ texte: q.get('q') ?? '', appareils: L(q.get('app')), tousAppareils: q.has('ens'), categories: L(q.get('cat')), avec: L(q.get('avec')), sans: L(q.get('sans')), prepMax: +(q.get('prep') ?? 0), cuissonMax: +(q.get('cuis') ?? 0), actifMax: +(q.get('act') ?? 0), portionsMin: +(q.get('pers') ?? 0), difficulte: L(q.get('dif')).map(Number), budget: L(q.get('bud')).map(Number), repas: L(q.get('rep')), saison: q.get('sai') ?? '', origine: L(q.get('ori')), tri: (q.get('tri') as F['tri']) ?? 'pertinence', mesAppareils: !q.has('tous') });
const ecrire = (f: F) => { const p = new URLSearchParams(), s = (k: string, v: unknown) => { const x = Array.isArray(v) ? v.join(',') : v; if (x) p.set(k, String(x)); };
  s('q', f.texte); s('app', f.appareils); if (f.tousAppareils) p.set('ens', '1'); s('cat', f.categories); s('avec', f.avec); s('sans', f.sans); s('prep', f.prepMax); s('cuis', f.cuissonMax); s('act', f.actifMax); s('pers', f.portionsMin); s('dif', f.difficulte); s('bud', f.budget); s('rep', f.repas); s('sai', f.saison); s('ori', f.origine); if (f.tri !== 'pertinence') s('tri', f.tri); if (!f.mesAppareils) p.set('tous', '1');
  const t = p.toString(); return '/recettes' + (t ? '?' + t : ''); };
const bascule = <T,>(l: T[] | undefined, v: T) => (l?.includes(v) ? l.filter((x) => x !== v) : [...(l ?? []), v]);
const compter = (f: F) => (f.avec!.length + f.sans!.length + +!!f.prepMax! + +!!f.cuissonMax! + +!!f.actifMax! + +!!f.portionsMin! + f.difficulte!.length + f.budget!.length + f.repas!.length + +!!f.saison + f.origine!.length + +!f.mesAppareils! + +!!f.tousAppareils);
const Bloc = ({ t, children }: { t: string; children: React.ReactNode }) => <fieldset className="mt-5"><legend className="mb-2 font-titre text-lg font-bold">{t}</legend><div className="flex flex-wrap gap-2">{children}</div></fieldset>;

export default function Recettes() {
  const { q, cle } = useRoute(), f = useMemo(() => lire(q), [cle]), l = useRecettes(), e = useEtat(), p = usePrefs(), [ouvert, setO] = useState(false), [texte, setT] = useState(f.texte!), [n, setN] = useState(24), fin = useRef<HTMLDivElement>(null);
  const maj = (x: Partial<F>) => { setN(24); remplacer(ecrire({ ...f, ...x })); };
  useEffect(() => { setT(f.texte!); }, [f.texte]);
  useEffect(() => { if (texte === f.texte) return; const t = setTimeout(() => maj({ texte }), 180); return () => clearTimeout(t); }, [texte]);
  const res = useMemo(() => {
    const base = f.mesAppareils ? l.filter((r) => r.appareils.every((a) => p.appareils.includes(a) || !['tm', 'ck', 'nj', 'yt', 'pp'].includes(a))) : l;
    const x = filtrer(base, { ...f, sans: [...f.sans!, ...p.sans], sansAllergenes: p.sansAllergenes }).filter((r) => !f.actifMax || (actif(r) <= f.actifMax && r.repos <= 30));
    const tri: Record<string, (a: Recette, b: Recette) => number> = { recent: (a, b) => (a.ajoutLe < b.ajoutLe ? 1 : a.ajoutLe > b.ajoutLe ? -1 : 0), rapide: (a, b) => actif(a) + a.repos - actif(b) - b.repos, budget: (a, b) => a.budget - b.budget };
    return tri[f.tri!] ? [...x].sort(tri[f.tri!]) : x;
  }, [l, f, p]);
  useEffect(() => { const o = new IntersectionObserver((x) => { if (x[0].isIntersecting) setN((v) => v + 24); }, { rootMargin: '600px' }); if (fin.current) o.observe(fin.current); return () => o.disconnect(); }, [res.length, n]);
  const nb = compter(f), rien = () => maj({ ...lire(new URLSearchParams()) }), exclus = p.sans.length + p.sansAllergenes.length;
  const chrono = (nom: string, k: 'prepMax' | 'cuissonMax' | 'actifMax', v: number[]) => <Bloc t={nom}>{v.map((m) => <Puce key={m} actif={f[k] === m} onClick={() => maj({ [k]: f[k] === m ? 0 : m })}>≤ {minutes(m)}</Puce>)}</Bloc>;
  return <>
    <Entete t="Recettes" />
    <div className="sticky top-0 z-10 bg-fond pb-2 pt-[env(safe-area-inset-top)]"><div className="flex gap-2 px-4"><label className="flex min-h-13 min-w-0 flex-1 items-center gap-2.5 rounded-2xl bg-carte px-3.5"><Icone n="recherche" /><input type="search" value={texte} onChange={(x) => setT(x.target.value)} placeholder="Nom ou ingrédient" aria-label="Rechercher" enterKeyHint="search" onKeyDown={(x) => x.key === 'Enter' && x.currentTarget.blur()} className="w-full min-w-0 bg-transparent text-lg outline-none placeholder:text-doux" /></label><Bouton s={nb ? 'plein' : 'neutre'} ic="filtre" onClick={() => setO(true)}>Filtres{nb ? ` (${nb})` : ''}</Bouton></div>
      <div className="defile mt-2.5 !gap-2">{tousAppareils().map((a) => <Puce key={a.id} actif={f.appareils!.includes(a.id)} onClick={() => maj({ appareils: bascule(f.appareils, a.id) })}><Icone n={['tm', 'ck', 'nj', 'yt', 'pp'].includes(a.id) ? a.id : 'autre'} t={19} />{a.court}</Puce>)}</div></div>
    <div className="defile !gap-2 pt-1">{e.categories.map((c) => <Puce key={c.id} actif={f.categories!.includes(c.id)} onClick={() => maj({ categories: bascule(f.categories, c.id) })}><span aria-hidden>{c.emoji}</span>{c.nom}</Puce>)}</div>
    <div className="flex items-center justify-between gap-3 px-4 py-3"><p role="status" className="text-doux"><strong className="text-texte">{res.length}</strong> recette{res.length > 1 ? 's' : ''}{exclus > 0 && <span> · exclusions du foyer appliquées</span>}</p><select aria-label="Trier" value={f.tri} onChange={(x) => maj({ tri: x.target.value as F['tri'] })} className="min-h-11 rounded-xl bg-creux px-3 font-medium"><option value="pertinence">Pertinence</option><option value="recent">Plus récentes</option><option value="rapide">Plus rapides</option><option value="budget">Moins chères</option></select></div>
    {res.length ? <Grille>{res.slice(0, n).map((r) => <Carte key={r.id} r={r} />)}</Grille> : <Vide e="🔎" t="Aucune recette ne correspond"><p>Retire un filtre, ou cherche un seul ingrédient.</p><Bouton onClick={rien}>Effacer les filtres</Bouton></Vide>}
    {n < res.length && <div ref={fin} className="h-20" />}
    {ouvert && <Feuille titre="Filtres" fermer={() => setO(false)} pied={<><Bouton s="neutre" onClick={rien}>Effacer</Bouton><Bouton s="plein" className="flex-1" onClick={() => setO(false)}>Voir {res.length} recette{res.length > 1 ? 's' : ''}</Bouton></>}>
      <Bloc t="Avec ces ingrédients">{f.avec!.map((i) => <Puce key={i} actif onClick={() => maj({ avec: bascule(f.avec, i) })}>{majuscule(INDEX.get(i)?.nom ?? i)}<Icone n="croix" t={16} /></Puce>)}<div className="w-full"><ChercherIng placeholder="Ingrédient disponible" exclus={f.avec} choisir={(i) => maj({ avec: [...f.avec!, i.id] })} /></div></Bloc>
      <Bloc t="Sans ces ingrédients">{f.sans!.map((i) => <Puce key={i} actif onClick={() => maj({ sans: bascule(f.sans, i) })}>{majuscule(INDEX.get(i)?.nom ?? i)}<Icone n="croix" t={16} /></Puce>)}<div className="w-full"><ChercherIng placeholder="Ingrédient à exclure" exclus={f.sans} choisir={(i) => maj({ sans: [...f.sans!, i.id] })} /></div></Bloc>
      {chrono('Temps actif total', 'actifMax', [15, 25, 40, 60])}{chrono('Préparation', 'prepMax', [10, 20, 30])}{chrono('Cuisson', 'cuissonMax', [15, 30, 60])}
      <Bloc t="Pour au moins"><Compteur nom="personnes" v={f.portionsMin || 0} min={0} max={12} set={(v) => maj({ portionsMin: v })} /><p className="self-center text-sm text-doux">{f.portionsMin ? 'Portions de la recette d’origine' : 'Indifférent : les portions s’ajustent dans la fiche'}</p></Bloc>
      <Bloc t="Difficulté">{[1, 2, 3].map((d) => <Puce key={d} actif={f.difficulte!.includes(d)} onClick={() => maj({ difficulte: bascule(f.difficulte, d) })}>{DIFFICULTES[d]}</Puce>)}</Bloc>
      <Bloc t="Budget">{[[1, '€ Économique'], [2, '€€ Moyen'], [3, '€€€ Plus cher']].map(([d, t]) => <Puce key={d} actif={f.budget!.includes(+d)} onClick={() => maj({ budget: bascule(f.budget, +d) })}>{t}</Puce>)}</Bloc>
      <Bloc t="Repas">{REPAS.map((d) => <Puce key={d} actif={f.repas!.includes(d)} onClick={() => maj({ repas: bascule(f.repas, d) })}>{d}</Puce>)}</Bloc>
      <Bloc t="Saison">{SAISONS.map((d) => <Puce key={d} actif={f.saison === d} onClick={() => maj({ saison: f.saison === d ? '' : d })}>{d}</Puce>)}</Bloc>
      <Bloc t="Provenance">{Object.entries(ORIGINES).map(([k, o]) => <Puce key={k} actif={f.origine!.includes(k)} onClick={() => maj({ origine: bascule(f.origine, k) })}>{o.nom}</Puce>)}</Bloc>
      <div className="mt-6 space-y-2 border-t border-trait pt-4"><Bascule v={!!f.tousAppareils} set={(v) => maj({ tousAppareils: v })} nom="Recettes combinées" detail="Utilise tous les appareils sélectionnés, pas seulement l’un d’eux" /><Bascule v={!!f.mesAppareils} set={(v) => maj({ mesAppareils: v })} nom="Seulement avec mes appareils" /></div>
      <p className="mt-4 text-sm text-doux">{INGREDIENTS.length} ingrédients reconnus. Budget estimé d’après des prix moyens indicatifs.</p>
    </Feuille>}</>;
}
